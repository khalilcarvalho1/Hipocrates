// Treino do dia e simulado no formato de uma prova-alvo.
// Tudo é montado no navegador a partir do índice e das respostas do aluno.
import { QIndex, QRow, embaralhar } from './qindex'
import { UserData, errosParaRevisar } from './store'

/** Posições das instituições escolhidas como prova-alvo (pelo nome guardado). */
export function instsAlvo(idx: QIndex, nomes: string[]): number[] {
  const out: number[] = []
  for (const n of nomes) {
    const i = idx.instituicoes.findIndex((x, k) => x === n && !idx.instRepetida[k])
    if (i >= 0) out.push(i)
  }
  return out
}

/** Questões de residência: sem prova de título e sem anuladas. */
const deResidencia = (r: QRow) => !r.titulo && !r.anulada

function respondidas(d: UserData) {
  const s = new Set<string>()
  for (const t of d.tentativas) s.add(t.q)
  return s
}

/** Acerto por tema (posição na árvore) a partir da última tentativa em cada questão. */
export function acertoPorTema(idx: QIndex, d: UserData) {
  const ult = new Map<string, boolean>()
  for (const t of d.tentativas) ult.set(t.q, t.ok)
  const m = new Map<number, { c: number; n: number }>()
  for (const [q, ok] of ult) {
    const r = idx.byId.get(q)
    if (!r) continue
    const x = m.get(r.subj) || { c: 0, n: 0 }
    x.n++; if (ok) x.c++
    m.set(r.subj, x)
  }
  return m
}

export interface Treino { ids: string[]; erros: number; fracos: number; frequentes: number; temasFracos: string[] }

/**
 * Treino do dia no tamanho da meta: primeiro os erros que voltaram hoje,
 * depois questões novas dos temas com o acerto mais baixo e, no resto, questões
 * novas do que mais cai (nas provas-alvo, quando o aluno escolheu alguma).
 */
export function montarTreino(idx: QIndex, d: UserData, seed = Date.now()): Treino {
  const meta = Math.max(5, d.prefs.metaDiaria || 30)
  const feitas = respondidas(d)
  const usados = new Set<string>()
  const ids: string[] = []
  const add = (id: string) => { if (!usados.has(id) && ids.length < meta) { usados.add(id); ids.push(id) } }

  // 1. erros do caderno que voltaram para revisão hoje (até 30% da meta)
  const erros = errosParaRevisar(d).map(i => i.q).filter(q => idx.byId.has(q))
  for (const q of embaralhar(erros, seed).slice(0, Math.ceil(meta * 0.3))) add(q)
  const nErros = ids.length

  // 2. temas fracos: acerto abaixo de 70% com pelo menos 3 respostas (até 40% da meta)
  const porTema = acertoPorTema(idx, d)
  const fracos = [...porTema.entries()].filter(([, v]) => v.n >= 3 && v.c / v.n < 0.7)
    .sort((a, b) => a[1].c / a[1].n - b[1].c / b[1].n).slice(0, 6).map(([s]) => s)
  const alvo = new Set(instsAlvo(idx, d.prefs.provasAlvo || []))
  const novas = idx.rows.filter(r => deResidencia(r) && !feitas.has(r.id))
  if (fracos.length) {
    const limite = nErros + Math.ceil(meta * 0.4)
    const porFraco = new Map<number, QRow[]>()
    for (const r of novas) if (fracos.includes(r.subj)) { const l = porFraco.get(r.subj) || []; l.push(r); porFraco.set(r.subj, l) }
    // prioriza as provas-alvo e as mais recentes dentro de cada tema
    const filas = fracos.map(s => embaralhar(porFraco.get(s) || [], seed + s).sort((a, b) => Number(alvo.has(b.inst)) - Number(alvo.has(a.inst)) || b.ano - a.ano))
    let rodada = 0
    while (ids.length < limite && filas.some(f => f.length > rodada)) {
      for (const f of filas) if (f[rodada] && ids.length < limite) add(f[rodada].id)
      rodada++
    }
  }
  const nFracos = ids.length - nErros

  // 3. o que mais cai: sorteio proporcional ao peso de cada tema, nas provas-alvo quando houver
  const base = alvo.size ? novas.filter(r => alvo.has(r.inst)) : novas
  const anoMax = Math.max(...base.map(r => r.ano || 0), 0)
  const recentes = base.filter(r => !anoMax || r.ano >= anoMax - 5)
  for (const r of embaralhar(recentes.length >= meta ? recentes : base, seed + 7)) { if (ids.length >= meta) break; add(r.id) }
  if (ids.length < meta) for (const r of embaralhar(novas, seed + 11)) { if (ids.length >= meta) break; add(r.id) }

  return {
    ids: embaralhar(ids, seed + 3), erros: nErros, fracos: nFracos, frequentes: ids.length - nErros - nFracos,
    temasFracos: fracos.map(s => idx.subjects[s].label),
  }
}

export interface FormatoProva { prova: number; nome: string; total: number; porArea: { ga: string; n: number }[]; minutos: number }

const ehAcessoDireto = (fin: string) => /R1|acesso direto/i.test(fin)

/** A prova mais recente da instituição (de preferência de acesso direto) serve de modelo. */
export function formatoDaProva(idx: QIndex, inst: number): FormatoProva | null {
  const porProva = new Map<number, QRow[]>()
  for (const r of idx.todas) if (r.inst === inst && r.prova >= 0 && !r.titulo) { const l = porProva.get(r.prova) || []; l.push(r); porProva.set(r.prova, l) }
  const provas = [...porProva.entries()].filter(([, l]) => l.length >= 20)
  if (!provas.length) return null
  provas.sort((a, b) => {
    const fa = ehAcessoDireto(idx.finalidades[a[1][0].fin]), fb = ehAcessoDireto(idx.finalidades[b[1][0].fin])
    return Number(fb) - Number(fa) || b[1][0].ano - a[1][0].ano || b[1].length - a[1].length
  })
  const [p, qs] = provas[0]
  const m = new Map<string, number>()
  for (const r of qs) { const ga = idx.areaOf(r).ga; m.set(ga, (m.get(ga) || 0) + 1) }
  const total = qs.length
  return {
    prova: p, total,
    nome: `${idx.instituicoes[inst]} ${qs[0].ano || ''} · ${idx.finalidades[qs[0].fin]}`.trim(),
    porArea: [...m.entries()].map(([ga, n]) => ({ ga, n })).sort((a, b) => b.n - a.n),
    // cerca de 2,5 minutos por questão, arredondado para cima de 5 em 5
    minutos: Math.min(600, Math.max(10, Math.ceil((total * 2.5) / 5) * 5)),
  }
}

/** Simulado com o mesmo número de questões e a mesma divisão por grande área da prova modelo. */
export function montarSimuladoFormato(idx: QIndex, d: UserData, inst: number, f: FormatoProva, seed = Date.now()): string[] {
  const feitas = respondidas(d)
  const usados = new Set<string>()
  const ids: string[] = []
  for (const { ga, n } of f.porArea) {
    const daArea = idx.rows.filter(r => deResidencia(r) && idx.areaOf(r).ga === ga)
    // ordem de preferência: da própria instituição sem responder, de outras sem responder, já respondidas
    const filas = [
      daArea.filter(r => r.inst === inst && !feitas.has(r.id)),
      daArea.filter(r => r.inst !== inst && !feitas.has(r.id) && r.ano >= 2019),
      daArea.filter(r => !feitas.has(r.id)),
      daArea,
    ]
    let k = 0
    for (const fila of filas) {
      for (const r of embaralhar(fila, seed + k++)) {
        if (ids.filter(id => idx.areaOf(idx.byId.get(id)!).ga === ga).length >= n) break
        if (!usados.has(r.id)) { usados.add(r.id); ids.push(r.id) }
      }
    }
  }
  return embaralhar(ids, seed + 99)
}

/** Peso de cada especialidade nas provas escolhidas (ou no banco todo). */
export function incidenciaPorEspecialidade(idx: QIndex, insts: number[]) {
  const alvo = new Set(insts)
  const rows = idx.rows.filter(r => deResidencia(r) && (!alvo.size || alvo.has(r.inst)))
  const m = new Map<string, { esp: string; ga: string; n: number }>()
  for (const r of rows) {
    const a = idx.areaOf(r)
    const x = m.get(a.esp) || { esp: a.esp, ga: a.ga, n: 0 }
    x.n++
    m.set(a.esp, x)
  }
  return { total: rows.length, lista: [...m.values()].sort((a, b) => b.n - a.n) }
}
