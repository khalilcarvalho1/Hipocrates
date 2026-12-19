// Índice compacto de todas as questões (public/data/index.json, gerado por
// scripts/build-index.mjs com os arquivos e completado no build por
// scripts/build-index-db.mjs com as tabelas questoes e provas do Supabase).
// Permite filtrar e contar ao vivo no navegador sem baixar os enunciados; o texto
// completo é buscado só na hora de resolver: por arquivo para as questões da LAMMI
// e no Supabase, só as da página aberta, para as do banco.
import { supabase } from '@/services/supabaseClient'

export interface QRow {
  id: string
  /** arquivo em public/data/questions (-1 quando a questão vem do Supabase) */
  file: number
  /** prova do Supabase (-1 quando vem de arquivo) */
  prova: number
  subj: number
  inst: number
  ano: number
  fin: number
  uf: number
  banca: number
  dif: number // 0 sem, 1 fácil, 2 média, 3 difícil
  img: boolean
  anulada: boolean
  /** questão de prova de título de especialista (não de residência) */
  titulo: boolean
  /** número da questão na prova (0 nas questões de arquivo) */
  num: number
  /** repetida de outra prova: aparece só na prova inteira, não conta no banco */
  soProva: boolean
}

export interface Subject {
  i: number
  label: string
  parent: number
  depth: number
  children: number[]
  ancestors: number[] // do mais alto ao pai
  path: string[] // rótulos da raiz até ele
}

export interface QIndex {
  /** questões do banco (sem as que aparecem só na prova inteira) */
  rows: QRow[]
  /** todas, inclusive as que aparecem só na prova inteira */
  todas: QRow[]
  byId: Map<string, QRow>
  subjects: Subject[]
  roots: number[]
  instituicoes: string[]
  /** posições de nomes repetidos depois da limpeza (as questões usam a primeira) */
  instRepetida: boolean[]
  finalidades: string[]
  ufs: string[]
  bancas: string[]
  arquivos: string[]
  /** ids das provas do Supabase */
  provas: string[]
  /** id antigo -> id atual (questões oficiais que saíram dos arquivos e vieram do banco) */
  aliases: Map<string, string>
  flashcardFiles: { f: string; n: number; esp: string }[]
  /** quantas questões do banco têm dificuldade (o filtro só aparece quando a maioria tem) */
  comDificuldade: number
  /** rótulo das grandes áreas e especialidades de uma questão */
  areaOf: (r: QRow) => { ga: string; esp: string; gaI: number; espI: number }
}

let indexPromise: Promise<QIndex> | null = null

export function loadIndex(): Promise<QIndex> {
  if (!indexPromise) {
    indexPromise = fetch('/data/index.json')
      .then(r => {
        if (!r.ok) throw new Error(`Não foi possível carregar o índice de questões (HTTP ${r.status}).`)
        return r.json()
      })
      .then(build)
      .catch(e => { indexPromise = null; throw e })
  }
  return indexPromise
}

function build(raw: any): QIndex {
  const subjects: Subject[] = raw.assuntos.map((s: any, i: number) => ({
    i, label: s.l, parent: s.p, depth: 0, children: [], ancestors: [], path: [],
  }))
  for (const s of subjects) if (s.parent >= 0) subjects[s.parent].children.push(s.i)
  for (const s of subjects) {
    const anc: number[] = []
    let p = s.parent
    while (p >= 0) { anc.unshift(p); p = subjects[p].parent }
    s.ancestors = anc
    s.depth = anc.length
    s.path = [...anc.map(a => subjects[a].label), s.label]
  }
  // Nomes de instituição chegam com marcas como "[PÚBLICA] USP": tira a marca e junta as repetidas.
  const nomesInst: string[] = (raw.instituicoes as string[]).map(n => n.replace(/^\s*\[[^\]]*\]\s*/, '').trim() || 'Sem instituição')
  const chaveInst = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
  const primeiraInst = new Map<string, number>()
  nomesInst.forEach((n, i) => { const k = chaveInst(n); if (!primeiraInst.has(k)) primeiraInst.set(k, i) })
  const instCanon = nomesInst.map(n => primeiraInst.get(chaveInst(n))!)
  const rows: QRow[] = raw.questoes.map((q: any[]) => ({
    id: q[0], file: q[1], prova: -1, subj: q[2], inst: instCanon[q[3]] ?? q[3], ano: q[4], fin: q[5], uf: q[6], banca: q[7], dif: q[8], img: !!q[9], anulada: !!q[10], titulo: false, num: 0, soProva: false,
  }))
  // questões do Supabase: [prova, número, assunto, marcas (1 imagem, 2 anulada, 4 prova de título, 8 só na prova inteira), id quando foge do padrão]
  const provasRaw: any[][] = raw.provas || []
  const provas = provasRaw.map(p => p[0] as string)
  const posDb: (QRow | undefined)[] = []
  for (const q of (raw.qdb || []) as any[][]) {
    const p = provasRaw[q[0]]
    if (!p) { posDb.push(undefined); continue }
    posDb.push(undefined)
    rows.push({
      id: q[4] || `${p[0]}-q${String(q[1]).padStart(3, '0')}`, file: -1, prova: q[0], subj: q[2],
      inst: instCanon[p[1]] ?? p[1], ano: p[2], fin: p[3], uf: p[4], banca: p[5], dif: 0, img: !!(q[3] & 1), anulada: !!(q[3] & 2), titulo: !!(q[3] & 4), num: q[1] || 0, soProva: !!(q[3] & 8),
    })
    posDb[posDb.length - 1] = rows[rows.length - 1]
  }
  // dificuldade pelo acerto real dos alunos: [posição em qdb, 1 fácil | 2 média | 3 difícil]
  for (const [i, dif] of (raw.qdif || []) as [number, number][]) { const r = posDb[i]; if (r) r.dif = dif }
  const todas = rows
  const byId = new Map(todas.map(r => [r.id, r]))
  const banco = todas.filter(r => !r.soProva)
  const aliases = new Map<string, string>((raw.aliases || []) as [string, string][])
  for (const [velho, novo] of aliases) { const r = byId.get(novo); if (r && !byId.has(velho)) byId.set(velho, r) }
  const roots = subjects.filter(s => s.parent < 0).map(s => s.i)
  const areaOf = (r: QRow) => {
    const s = subjects[r.subj]
    const chain = [...s.ancestors, s.i]
    const gaI = chain[0]
    const espI = chain[1] ?? chain[0]
    return { ga: subjects[gaI].label, esp: subjects[espI].label, gaI, espI }
  }
  return {
    rows: banco, todas, byId, subjects, roots, comDificuldade: banco.filter(r => r.dif > 0).length,
    instituicoes: nomesInst, instRepetida: instCanon.map((c, i) => c !== i), finalidades: raw.finalidades, ufs: raw.ufs, bancas: raw.bancas,
    arquivos: raw.arquivos, provas, aliases, flashcardFiles: raw.flashcards || [], areaOf,
  }
}

// ── Questão completa ────────────────────────────────────────────────────────
export interface Alternative { key: string; text: string }
export interface Question {
  id: string
  statement: string
  alternatives: Alternative[]
  correct_key: string
  explanation?: string
  theme?: string
  difficulty?: string
  source?: string
  image_url?: string
  /** todas as imagens da questão (questões do banco podem ter mais de uma) */
  images?: string[]
  anulada?: boolean
}

const fileCache = new Map<string, Promise<Map<string, Question>>>()
function loadFile(path: string) {
  let p = fileCache.get(path)
  if (!p) {
    p = fetch(`/data/questions/${path}.json`)
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
      .then(j => new Map<string, Question>((j.questions || []).map((q: Question) => [q.id, q])))
      .catch(e => { fileCache.delete(path); throw e })
    fileCache.set(path, p)
  }
  return p
}

// Questões do Supabase: texto buscado só para os ids pedidos, em lotes, e guardado na memória.
const dbCache = new Map<string, Promise<Question | undefined>>()
const LOTE = 50
function deBanco(q: any): Question {
  const imgs: string[] = (q.imagens || []).filter(Boolean)
  return {
    id: q.id,
    statement: q.enunciado || '',
    alternatives: ((q.alternativas || []) as any[]).map(a => ({ key: String(a.letra || '').toLowerCase(), text: a.texto || '' })),
    correct_key: (q.gabarito || '').trim().toLowerCase(),
    image_url: imgs[0],
    images: imgs,
    anulada: !!q.anulada,
  }
}
function buscarNoBanco(ids: string[]) {
  const faltam = ids.filter(id => !dbCache.has(id))
  for (let i = 0; i < faltam.length; i += LOTE) {
    const lote = faltam.slice(i, i + LOTE)
    const pedido = Promise.resolve(supabase.from('questoes').select('id,enunciado,alternativas,gabarito,anulada,imagens').in('id', lote)
      .then(({ data, error }) => {
        if (error) throw new Error(error.message)
        return new Map<string, Question>(((data || []) as any[]).map(q => [q.id, deBanco(q)]))
      }))
    for (const id of lote) {
      const p = pedido.then(m => m.get(id))
      p.catch(() => dbCache.delete(id))
      dbCache.set(id, p)
    }
  }
  return Promise.all(ids.map(id => dbCache.get(id)!))
}

export async function getQuestions(idx: QIndex, ids: string[]): Promise<Map<string, Question>> {
  const files = new Set<string>()
  const doBanco: string[] = []
  for (const id of ids) {
    const r = idx.byId.get(id)
    if (!r) continue
    if (r.file >= 0) files.add(idx.arquivos[r.file])
    else doBanco.push(r.id)
  }
  const [maps, doBancoQs] = await Promise.all([Promise.all([...files].map(loadFile)), buscarNoBanco([...new Set(doBanco)])])
  const banco = new Map<string, Question>()
  for (const q of doBancoQs) if (q) banco.set(q.id, q)
  const out = new Map<string, Question>()
  for (const id of ids) {
    const atual = idx.byId.get(id)?.id ?? id
    for (const m of maps) { const q = m.get(id); if (q) out.set(id, q) }
    const q = banco.get(atual)
    if (q) out.set(id, id === atual ? q : { ...q, id })
  }
  return out
}

// ── Filtro ──────────────────────────────────────────────────────────────────
export type Situacao = 'nao_resolvi' | 'acertei' | 'errei'

export interface Filtro {
  assuntos: number[]
  instituicoes: number[]
  anos: number[]
  ufs: number[]
  finalidades: number[]
  bancas: number[]
  dificuldades: number[]
  situacao: Situacao[]
  somenteComImagem: boolean
  incluirAnuladas: boolean
  /** esconde as questões de provas de título de especialista */
  esconderTitulo: boolean
  /** só as questões marcadas com estrela */
  somenteFavoritas: boolean
  /** só as questões em que o aluno escreveu uma anotação */
  somenteAnotadas: boolean
}

export const FILTRO_VAZIO: Filtro = {
  assuntos: [], instituicoes: [], anos: [], ufs: [], finalidades: [], bancas: [], dificuldades: [],
  situacao: ['nao_resolvi', 'acertei', 'errei'], somenteComImagem: false, incluirAnuladas: false, esconderTitulo: false,
  somenteFavoritas: false, somenteAnotadas: false,
}

export type Dim = 'assuntos' | 'instituicoes' | 'anos' | 'ufs' | 'finalidades' | 'bancas' | 'dificuldades' | 'avancados'

export type StatusFn = ((id: string) => Situacao) & { fav?: (id: string) => boolean; anotada?: (id: string) => boolean }

function matches(idx: QIndex, r: QRow, f: Filtro, status: StatusFn, skip: Dim | null, assuntoSet: Set<number> | null) {
  if (skip !== 'assuntos' && assuntoSet && assuntoSet.size) {
    const s = idx.subjects[r.subj]
    if (!assuntoSet.has(s.i) && !s.ancestors.some(a => assuntoSet.has(a))) return false
  }
  if (skip !== 'instituicoes' && f.instituicoes.length && !f.instituicoes.includes(r.inst)) return false
  if (skip !== 'anos' && f.anos.length && !f.anos.includes(r.ano)) return false
  if (skip !== 'ufs' && f.ufs.length && !f.ufs.includes(r.uf)) return false
  if (skip !== 'finalidades' && f.finalidades.length && !f.finalidades.includes(r.fin)) return false
  if (skip !== 'bancas' && f.bancas.length && !f.bancas.includes(r.banca)) return false
  if (skip !== 'dificuldades' && f.dificuldades.length && !f.dificuldades.includes(r.dif)) return false
  if (skip !== 'avancados') {
    if (f.somenteComImagem && !r.img) return false
    if (!f.incluirAnuladas && r.anulada) return false
    if (f.esconderTitulo && r.titulo) return false
    if (f.somenteFavoritas && !status.fav?.(r.id)) return false
    if (f.somenteAnotadas && !status.anotada?.(r.id)) return false
    if (f.situacao.length < 3 && !f.situacao.includes(status(r.id))) return false
  }
  return true
}

export function aplicarFiltro(idx: QIndex, f: Filtro, status: StatusFn, skip: Dim | null = null): QRow[] {
  const set = f.assuntos.length ? new Set(f.assuntos) : null
  return idx.rows.filter(r => matches(idx, r, f, status, skip, set))
}

/** Contagens de cada opção de uma aba, aplicando todas as outras abas. */
export function contarAba(idx: QIndex, f: Filtro, status: StatusFn, dim: Exclude<Dim, 'avancados'>): Map<number, number> {
  const rows = aplicarFiltro(idx, f, status, dim)
  const m = new Map<number, number>()
  const add = (k: number) => m.set(k, (m.get(k) || 0) + 1)
  for (const r of rows) {
    if (dim === 'assuntos') {
      const s = idx.subjects[r.subj]
      add(s.i)
      for (const a of s.ancestors) add(a)
    } else if (dim === 'instituicoes') add(r.inst)
    else if (dim === 'anos') add(r.ano)
    else if (dim === 'ufs') add(r.uf)
    else if (dim === 'finalidades') add(r.fin)
    else if (dim === 'bancas') add(r.banca)
    else if (dim === 'dificuldades') add(r.dif)
  }
  return m
}

export const DIFICULDADES: Record<number, string> = { 0: 'Sem classificação', 1: 'Fácil', 2: 'Média', 3: 'Difícil' }

export function filtroVazio(f: Filtro) {
  return !f.assuntos.length && !f.instituicoes.length && !f.anos.length && !f.ufs.length && !f.finalidades.length &&
    !f.bancas.length && !f.dificuldades.length && f.situacao.length === 3 && !f.somenteComImagem && !f.incluirAnuladas && !f.esconderTitulo &&
    !f.somenteFavoritas && !f.somenteAnotadas
}

/** Embaralha de forma determinística quando há semente (para listas reprodutíveis). */
export function embaralhar<T>(arr: T[], seed = Math.random() * 1e9): T[] {
  const a = arr.slice()
  let s = Math.floor(seed) || 1
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 }
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

export function rotuloProva(idx: QIndex, r: QRow) {
  const inst = idx.instituicoes[r.inst]
  const fin = idx.finalidades[r.fin]
  return { inst: inst === 'Sem instituição' ? null : inst, ano: r.ano || null, fin: fin === 'Sem finalidade' ? null : fin }
}
