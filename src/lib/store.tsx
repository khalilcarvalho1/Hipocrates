// Dados do aluno (tentativas, listas, pastas, simulados, caderno de erros,
// flashcards e preferências).
//
// Nesta primeira versão tudo fica no localStorage, separado por usuário
// (ou "convidado" sem login). A migração em supabase/migrations/ descreve as
// tabelas equivalentes para sincronizar com o Supabase numa próxima etapa.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react'
import { FILTRO_VAZIO, Filtro, Situacao, StatusFn } from './qindex'
import { SRSCard, SRSQuality, calculateSM2, initSRSCard } from '@/hooks/useSRS'
import { marcar, mesclar } from './syncCore'

export type Origem = 'banco' | 'lista' | 'simulado' | 'caderno'
export interface Tentativa { q: string; alt: string; ok: boolean; em: string; origem: Origem; ref?: string }
export interface Pasta { id: string; nome: string; pai: string | null; criadaEm: string }
export interface Lista {
  id: string
  nome: string
  pasta: string | null
  questoes: string[]
  criadaEm: string
  tipo: 'lista' | 'simulado'
  tempoMin?: number
  ultimaPos?: number
}
export interface ExecSimulado {
  iniciadoEm: string
  finalizadoEm?: string
  respostas: Record<string, string>
  atual: number
  segundosRestantes: number
}
/** Tipo de erro: um dos prontos abaixo ou um criado pelo aluno ("p_" + id). */
export type Motivo = string
export const MOTIVOS: Record<string, string> = {
  nao_sabia: 'Não sabia o conteúdo', confundi: 'Confundi conceitos', atencao: 'Falta de atenção', leitura: 'Li o enunciado errado',
  esqueci: 'Esqueci na hora', chute: 'Chutei',
}
export interface MotivoProprio { id: string; nome: string }
/** Tipos de erro na ordem em que aparecem: os prontos e depois os do aluno. */
export function listaMotivos(d: UserData): { id: string; nome: string; proprio: boolean }[] {
  return [
    ...Object.entries(MOTIVOS).map(([id, nome]) => ({ id, nome, proprio: false })),
    ...(d.motivosProprios || []).map(m => ({ id: m.id, nome: m.nome, proprio: true })),
  ]
}
export function nomeMotivo(d: UserData, id?: string) {
  if (!id) return undefined
  return MOTIVOS[id] || d.motivosProprios?.find(m => m.id === id)?.nome
}
export interface ItemErro {
  q: string
  motivo?: Motivo
  nota?: string
  nivel: number
  proxima: string // AAAA-MM-DD
  acertosSeguidos: number
  vezesErrada: number
  entrouEm: string
  dominadaEm?: string
}
export interface Flashcard {
  id: string
  frente: string
  verso: string
  deck: string
  origemQ?: string
  criadoEm: string
}
export interface Prefs {
  porPagina: number; fonte: number; metaDiaria: number; ordem: 'padrao' | 'recentes' | 'antigas' | 'aleatoria'
  /** instituições das provas que o aluno vai fazer (pelo nome, que não muda de posição) */
  provasAlvo: string[]
}
export interface Anotacao { texto: string; em: string }

export interface UserData {
  versao: 1
  tentativas: Tentativa[]
  pastas: Pasta[]
  listas: Lista[]
  simulados: Record<string, ExecSimulado>
  caderno: Record<string, ItemErro>
  flashcards: Flashcard[]
  srs: Record<string, SRSCard> // por id de flashcard (próprios e da base)
  revisoesFc: string[] // datas ISO de cada revisão de flashcard
  riscadas: Record<string, string[]>
  /** tipos de erro criados pelo aluno */
  motivosProprios: MotivoProprio[]
  /** questões marcadas com estrela: id -> quando */
  favoritas: Record<string, string>
  /** anotação do aluno em qualquer questão */
  anotacoes: Record<string, Anotacao>
  prefs: Prefs
  filtro: Filtro
  /** horário da última resposta já enviada ao Supabase (ranking) */
  enviadoAte?: string
  /** versão da árvore de assuntos em que o filtro foi salvo (os assuntos são guardados por posição) */
  arvoreFiltro?: string
  /** hora da última mudança de cada item, para juntar os dados de aparelhos diferentes (lib/sync.ts) */
  marcas?: Record<string, string>
}

// troque quando a árvore de assuntos mudar, para não reaproveitar posições antigas no filtro salvo
export const ARVORE_ASSUNTOS = 'taxonomia-570'

const VAZIO: UserData = {
  versao: 1, tentativas: [], pastas: [], listas: [], simulados: {}, caderno: {}, flashcards: [], srs: {}, revisoesFc: [],
  riscadas: {}, motivosProprios: [], favoritas: {}, anotacoes: {}, prefs: { porPagina: 5, fonte: 1, metaDiaria: 30, ordem: 'padrao', provasAlvo: [] }, filtro: FILTRO_VAZIO, arvoreFiltro: ARVORE_ASSUNTOS,
}

// Revisão do caderno de erros: volta em 1, 3, 7 e 15 dias; sai depois de 2 acertos seguidos.
export const INTERVALOS = [1, 3, 7, 15]
export const ACERTOS_PARA_SAIR = 2

export const hoje = () => dataLocal(new Date())
export function dataLocal(d: Date) {
  const z = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}
export function somarDias(n: number, base = new Date()) { const d = new Date(base); d.setDate(d.getDate() + n); return dataLocal(d) }
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

function chave(userId: string | null) { return `hipocrates:v1:${userId || 'convidado'}` }
function carregar(userId: string | null): UserData {
  try {
    const raw = localStorage.getItem(chave(userId))
    if (!raw) return structuredClone(VAZIO)
    const d = JSON.parse(raw)
    const filtro = { ...FILTRO_VAZIO, ...(d.filtro || {}) }
    if (d.arvoreFiltro !== ARVORE_ASSUNTOS) filtro.assuntos = []
    return { ...structuredClone(VAZIO), ...d, prefs: { ...VAZIO.prefs, ...(d.prefs || {}) }, filtro, arvoreFiltro: ARVORE_ASSUNTOS }
  } catch { return structuredClone(VAZIO) }
}

interface Ctx {
  data: UserData
  /** última tentativa de cada questão */
  ultima: Map<string, Tentativa>
  status: StatusFn
  responder: (q: string, alt: string, ok: boolean, origem: Origem, ref?: string) => void
  setFiltro: (f: Filtro | ((f: Filtro) => Filtro)) => void
  setPrefs: (p: Partial<Prefs>) => void
  riscar: (q: string, alt: string) => void
  alternarFavorita: (q: string) => void
  anotar: (q: string, texto: string) => void
  criarLista: (l: Omit<Lista, 'id' | 'criadaEm'>) => Lista
  editarLista: (id: string, p: Partial<Lista>) => void
  excluirLista: (id: string) => void
  criarPasta: (nome: string, pai: string | null) => Pasta
  editarPasta: (id: string, p: Partial<Pasta>) => void
  excluirPasta: (id: string) => void
  iniciarSimulado: (id: string) => void
  salvarSimulado: (id: string, p: Partial<ExecSimulado>) => void
  finalizarSimulado: (id: string, gabarito: Record<string, string>) => void
  reiniciarSimulado: (id: string) => void
  marcarMotivo: (q: string, motivo?: Motivo, nota?: string) => void
  adicionarAoCaderno: (q: string, motivo?: Motivo, nota?: string) => void
  criarMotivo: (nome: string) => MotivoProprio
  excluirMotivo: (id: string) => void
  removerDoCaderno: (q: string) => void
  criarFlashcard: (f: Omit<Flashcard, 'id' | 'criadoEm'>) => Flashcard
  editarFlashcard: (id: string, p: Partial<Flashcard>) => void
  excluirFlashcard: (id: string) => void
  avaliarFlashcard: (id: string, q: SRSQuality) => void
  apagarHistorico: () => void
  marcarEnviado: (ate: string) => void
  /** troca ids antigos de questão pelos atuais em tudo que o aluno guardou */
  trocarIds: (aliases: Map<string, string>) => void
  /** junta os dados que vieram da conta (sem marcar como mudança deste aparelho) */
  mesclarRemoto: (remoto: Partial<UserData>, tentativas: Tentativa[]) => void
}

/** Troca ids antigos (ex.: "of-..." das provas oficiais em arquivo) pelos ids do banco. Devolve o mesmo objeto se nada mudou. */
export function trocarIdsDados(d: UserData, aliases: Map<string, string>): UserData {
  if (!aliases.size) return d
  const n = (id: string) => aliases.get(id) ?? id
  const tem = (id: string) => aliases.has(id)
  const usa = d.tentativas.some(t => tem(t.q)) || Object.keys(d.caderno).some(tem) || Object.keys(d.riscadas).some(tem) ||
    d.listas.some(l => l.questoes.some(tem)) || Object.values(d.simulados).some(s => Object.keys(s.respostas).some(tem)) ||
    d.flashcards.some(f => f.origemQ && tem(f.origemQ)) || Object.keys(d.favoritas || {}).some(tem) || Object.keys(d.anotacoes || {}).some(tem)
  if (!usa) return d
  const chaves = <T,>(o: Record<string, T>, f?: (v: T) => T) => Object.fromEntries(Object.entries(o).map(([k, v]) => [n(k), f ? f(v) : v]))
  return {
    ...d,
    tentativas: d.tentativas.map(t => (tem(t.q) ? { ...t, q: n(t.q) } : t)),
    caderno: chaves(d.caderno, it => (tem(it.q) ? { ...it, q: n(it.q) } : it)),
    riscadas: chaves(d.riscadas),
    favoritas: chaves(d.favoritas || {}),
    anotacoes: chaves(d.anotacoes || {}),
    listas: d.listas.map(l => (l.questoes.some(tem) ? { ...l, questoes: l.questoes.map(n) } : l)),
    simulados: Object.fromEntries(Object.entries(d.simulados).map(([k, s]) => [k, { ...s, respostas: chaves(s.respostas) }])),
    flashcards: d.flashcards.map(f => (f.origemQ && tem(f.origemQ) ? { ...f, origemQ: n(f.origemQ) } : f)),
  }
}

const StoreCtx = createContext<Ctx | null>(null)

export function StoreProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const [data, setData] = useState<UserData>(() => carregar(userId))
  const userRef = useRef(userId)

  useEffect(() => {
    if (userRef.current !== userId) { userRef.current = userId; setData(carregar(userId)) }
  }, [userId])

  useEffect(() => {
    const t = setTimeout(() => {
      try { localStorage.setItem(chave(userRef.current), JSON.stringify(data)) } catch { /* cota cheia */ }
    }, 250)
    return () => clearTimeout(t)
  }, [data])

  const ultima = useMemo(() => {
    const m = new Map<string, Tentativa>()
    for (const t of data.tentativas) m.set(t.q, t)
    return m
  }, [data.tentativas])

  const status = useMemo<StatusFn>(() => {
    const fn = ((id: string): Situacao => {
      const t = ultima.get(id)
      return !t ? 'nao_resolvi' : t.ok ? 'acertei' : 'errei'
    }) as StatusFn
    fn.fav = (id: string) => !!data.favoritas[id]
    fn.anotada = (id: string) => !!data.anotacoes[id]
    return fn
  }, [ultima, data.favoritas, data.anotacoes])

  const up = useCallback((fn: (d: UserData) => UserData) => setData(d => marcar(d, fn(d))), [])

  const responder: Ctx['responder'] = useCallback((q, alt, ok, origem, ref) => up(d => {
    const agora = new Date().toISOString()
    const tentativas = [...d.tentativas, { q, alt, ok, em: agora, origem, ref }]
    const caderno = { ...d.caderno }
    const it = caderno[q]
    // A questão só entra no caderno quando o aluno escolhe; aqui só atualiza a revisão de quem já está lá.
    if (it && !it.dominadaEm) {
      if (!ok) {
        caderno[q] = { ...it, nivel: 0, proxima: somarDias(INTERVALOS[0]), acertosSeguidos: 0, vezesErrada: it.vezesErrada + 1 }
      } else {
        const acertosSeguidos = it.acertosSeguidos + 1
        const nivel = Math.min(it.nivel + 1, INTERVALOS.length - 1)
        caderno[q] = {
          ...it, acertosSeguidos, nivel, proxima: somarDias(INTERVALOS[nivel]),
          dominadaEm: acertosSeguidos >= ACERTOS_PARA_SAIR ? agora : undefined,
        }
      }
    }
    return { ...d, tentativas, caderno }
  }), [up])

  const value: Ctx = {
    data, ultima, status, responder,
    setFiltro: f => up(d => ({ ...d, filtro: typeof f === 'function' ? f(d.filtro) : f })),
    setPrefs: p => up(d => ({ ...d, prefs: { ...d.prefs, ...p } })),
    riscar: (q, alt) => up(d => {
      const cur = d.riscadas[q] || []
      const nxt = cur.includes(alt) ? cur.filter(a => a !== alt) : [...cur, alt]
      return { ...d, riscadas: { ...d.riscadas, [q]: nxt } }
    }),
    alternarFavorita: q => up(d => {
      const f = { ...d.favoritas }
      if (f[q]) delete f[q]; else f[q] = new Date().toISOString()
      return { ...d, favoritas: f }
    }),
    anotar: (q, texto) => up(d => {
      const a = { ...d.anotacoes }
      const t = texto.trim().slice(0, 4000)
      if (t) a[q] = { texto: t, em: new Date().toISOString() }; else delete a[q]
      return { ...d, anotacoes: a }
    }),
    criarLista: l => {
      const nova: Lista = { ...l, id: uid(), criadaEm: new Date().toISOString() }
      up(d => ({ ...d, listas: [nova, ...d.listas] }))
      return nova
    },
    editarLista: (id, p) => up(d => ({ ...d, listas: d.listas.map(l => (l.id === id ? { ...l, ...p } : l)) })),
    excluirLista: id => up(d => {
      const simulados = { ...d.simulados }; delete simulados[id]
      return { ...d, listas: d.listas.filter(l => l.id !== id), simulados }
    }),
    criarPasta: (nome, pai) => {
      const p: Pasta = { id: uid(), nome, pai, criadaEm: new Date().toISOString() }
      up(d => ({ ...d, pastas: [...d.pastas, p] }))
      return p
    },
    editarPasta: (id, p) => up(d => ({ ...d, pastas: d.pastas.map(x => (x.id === id ? { ...x, ...p } : x)) })),
    excluirPasta: id => up(d => {
      // o conteúdo sobe para a pasta de cima
      const pasta = d.pastas.find(p => p.id === id)
      const pai = pasta?.pai ?? null
      return {
        ...d,
        pastas: d.pastas.filter(p => p.id !== id).map(p => (p.pai === id ? { ...p, pai } : p)),
        listas: d.listas.map(l => (l.pasta === id ? { ...l, pasta: pai } : l)),
      }
    }),
    iniciarSimulado: id => up(d => {
      const l = d.listas.find(x => x.id === id)
      return { ...d, simulados: { ...d.simulados, [id]: { iniciadoEm: new Date().toISOString(), respostas: {}, atual: 0, segundosRestantes: (l?.tempoMin || 60) * 60 } } }
    }),
    salvarSimulado: (id, p) => up(d => d.simulados[id] ? { ...d, simulados: { ...d.simulados, [id]: { ...d.simulados[id], ...p } } } : d),
    finalizarSimulado: (id, gabarito) => {
      const ex = data.simulados[id]
      if (!ex || ex.finalizadoEm) return
      for (const [q, alt] of Object.entries(ex.respostas)) if (gabarito[q]) responder(q, alt, gabarito[q] === alt, 'simulado', id)
      up(d => ({ ...d, simulados: { ...d.simulados, [id]: { ...d.simulados[id], finalizadoEm: new Date().toISOString() } } }))
    },
    reiniciarSimulado: id => up(d => { const s = { ...d.simulados }; delete s[id]; return { ...d, simulados: s } }),
    adicionarAoCaderno: (q, motivo, nota) => up(d => {
      const agora = new Date().toISOString()
      const it = d.caderno[q]
      const erros = d.tentativas.filter(t => t.q === q && !t.ok).length
      return { ...d, caderno: { ...d.caderno, [q]: {
        q, motivo: motivo ?? it?.motivo, nota: nota ?? it?.nota, nivel: 0, proxima: somarDias(INTERVALOS[0]), acertosSeguidos: 0,
        vezesErrada: Math.max(erros, it?.vezesErrada || 0), entrouEm: it && !it.dominadaEm ? it.entrouEm : agora, dominadaEm: undefined,
      } } }
    }),
    criarMotivo: nome => {
      const m: MotivoProprio = { id: 'p_' + uid(), nome: nome.trim().slice(0, 40) }
      up(d => ({ ...d, motivosProprios: [...(d.motivosProprios || []), m] }))
      return m
    },
    excluirMotivo: id => up(d => ({
      ...d,
      motivosProprios: (d.motivosProprios || []).filter(m => m.id !== id),
      caderno: Object.fromEntries(Object.entries(d.caderno).map(([k, v]) => [k, v.motivo === id ? { ...v, motivo: undefined } : v])),
    })),
    marcarMotivo: (q, motivo, nota) => up(d => d.caderno[q] ? { ...d, caderno: { ...d.caderno, [q]: { ...d.caderno[q], motivo, nota: nota ?? d.caderno[q].nota } } } : d),
    removerDoCaderno: q => up(d => { const c = { ...d.caderno }; delete c[q]; return { ...d, caderno: c } }),
    criarFlashcard: f => {
      const novo: Flashcard = { ...f, id: 'meu_' + uid(), criadoEm: new Date().toISOString() }
      up(d => ({ ...d, flashcards: [novo, ...d.flashcards], srs: { ...d.srs, [novo.id]: { ...initSRSCard(), due_date: hoje() } } }))
      return novo
    },
    editarFlashcard: (id, p) => up(d => ({ ...d, flashcards: d.flashcards.map(f => (f.id === id ? { ...f, ...p } : f)) })),
    excluirFlashcard: id => up(d => { const s = { ...d.srs }; delete s[id]; return { ...d, flashcards: d.flashcards.filter(f => f.id !== id), srs: s } }),
    avaliarFlashcard: (id, q) => up(d => {
      const atual = d.srs[id] || { ...initSRSCard(), due_date: hoje() }
      return { ...d, srs: { ...d.srs, [id]: calculateSM2(atual, q) }, revisoesFc: [...d.revisoesFc, new Date().toISOString()] }
    }),
    apagarHistorico: () => up(d => ({ ...d, tentativas: [], caderno: {}, simulados: {}, riscadas: {} })),
    marcarEnviado: ate => up(d => (d.enviadoAte && d.enviadoAte >= ate ? d : { ...d, enviadoAte: ate })),
    trocarIds: aliases => setData(d => trocarIdsDados(d, aliases)),
    mesclarRemoto: (remoto, tentativas) => setData(d => mesclar(d, remoto, tentativas)),
  }

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}

export function useStore() {
  const c = useContext(StoreCtx)
  if (!c) throw new Error('useStore fora do StoreProvider')
  return c
}

// ── Utilidades derivadas ─────────────────────────────────────────────────────
export function diasDeEstudo(d: UserData): Map<string, number> {
  const m = new Map<string, number>()
  for (const t of d.tentativas) { const k = dataLocal(new Date(t.em)); m.set(k, (m.get(k) || 0) + 1) }
  for (const r of d.revisoesFc) { const k = dataLocal(new Date(r)); m.set(k, (m.get(k) || 0) + 1) }
  return m
}

export function sequencia(d: UserData): number {
  const dias = diasDeEstudo(d)
  let n = 0
  const cur = new Date()
  if (!dias.has(dataLocal(cur))) cur.setDate(cur.getDate() - 1) // hoje ainda pode entrar
  while (dias.has(dataLocal(cur))) { n++; cur.setDate(cur.getDate() - 1) }
  return n
}

export function questoesHoje(d: UserData) {
  const h = hoje()
  return d.tentativas.filter(t => dataLocal(new Date(t.em)) === h).length
}

export function errosParaRevisar(d: UserData) {
  const h = hoje()
  return Object.values(d.caderno).filter(i => !i.dominadaEm && i.proxima <= h)
}
