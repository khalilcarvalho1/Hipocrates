// Partes puras da sincronização (sem React nem Supabase), para dar para testar.
import type { Tentativa, UserData } from './store'

type Arr = 'listas' | 'pastas' | 'flashcards' | 'motivosProprios'
type Mapa = 'caderno' | 'srs' | 'riscadas' | 'simulados' | 'favoritas' | 'anotacoes'
const ARR: [Arr, string][] = [['listas', 'L'], ['pastas', 'P'], ['flashcards', 'F'], ['motivosProprios', 'M']]
const MAPA: [Mapa, string][] = [['caderno', 'C'], ['srs', 'S'], ['riscadas', 'R'], ['simulados', 'X'], ['favoritas', 'V'], ['anotacoes', 'A']]

/** Marca a hora de cada item que mudou entre prev e next (compara referências, como o React). */
export function marcar(prev: UserData, next: UserData): UserData {
  if (prev === next) return next
  const agora = new Date().toISOString()
  let marcas: Record<string, string> | null = null
  const m = (k: string) => { if (!marcas) marcas = { ...(next.marcas || {}) }; marcas[k] = agora }
  for (const [c, p] of ARR) {
    const a = (prev[c] || []) as { id: string }[]
    const b = (next[c] || []) as { id: string }[]
    if (a === b) continue
    const pa = new Map(a.map(x => [x.id, x]))
    const pb = new Map(b.map(x => [x.id, x]))
    for (const [id, x] of pb) if (pa.get(id) !== x) m(`${p}:${id}`)
    for (const id of pa.keys()) if (!pb.has(id)) m(`${p}:${id}`)
  }
  for (const [c, p] of MAPA) {
    const a = (prev[c] || {}) as Record<string, unknown>
    const b = (next[c] || {}) as Record<string, unknown>
    if (a === b) continue
    for (const k of Object.keys(b)) if (a[k] !== b[k]) m(`${p}:${k}`)
    for (const k of Object.keys(a)) if (!(k in b)) m(`${p}:${k}`)
  }
  if (prev.prefs !== next.prefs) m('prefs')
  if (prev.filtro !== next.filtro) m('filtro')
  if (prev.tentativas.length && !next.tentativas.length) m('historico')
  return marcas ? { ...next, marcas } : next
}

const chaveT = (t: Tentativa) => `${t.q}|${t.em}`

/** Junta o que está no aparelho com o que veio da conta. */
export function mesclar(local: UserData, remoto: Partial<UserData>, tentativasRemotas: Tentativa[] = []): UserData {
  const ml = local.marcas || {}
  const mr = remoto.marcas || {}
  const vence = (k: string) => ((mr[k] || '') > (ml[k] || '') ? 'r' : 'l')
  const out: any = { ...local }
  for (const [c, p] of ARR) {
    const a = (local[c] || []) as { id: string }[]
    const b = ((remoto as any)[c] || []) as { id: string }[]
    const pa = new Map(a.map(x => [x.id, x]))
    const pb = new Map(b.map(x => [x.id, x]))
    const ids = [...new Set([...pa.keys(), ...pb.keys()])]
    const res: { id: string }[] = []
    for (const id of ids) {
      const k = `${p}:${id}`
      const lado = vence(k)
      const v = lado === 'r' ? (pb.get(id) ?? (mr[k] ? undefined : pa.get(id))) : (pa.get(id) ?? (ml[k] ? undefined : pb.get(id)))
      if (v) res.push(v)
    }
    out[c] = res
  }
  for (const [c, p] of MAPA) {
    const a = (local[c] || {}) as Record<string, unknown>
    const b = ((remoto as any)[c] || {}) as Record<string, unknown>
    const res: Record<string, unknown> = {}
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const k = `${p}:${key}`
      const lado = vence(k)
      const v = lado === 'r' ? (key in b ? b[key] : mr[k] ? undefined : a[key]) : (key in a ? a[key] : ml[k] ? undefined : b[key])
      if (v !== undefined) res[key] = v
    }
    out[c] = res
  }
  if (remoto.prefs && vence('prefs') === 'r') out.prefs = { ...local.prefs, ...remoto.prefs }
  if (remoto.filtro && vence('filtro') === 'r' && remoto.arvoreFiltro === local.arvoreFiltro) out.filtro = { ...local.filtro, ...remoto.filtro }
  // respostas: soma as duas, sem repetir, e respeita quem apagou o histórico
  const apagouEm = [ml.historico || '', mr.historico || ''].sort().pop() || ''
  const vistas = new Map<string, Tentativa>()
  for (const t of [...((remoto.tentativas || []) as Tentativa[]), ...tentativasRemotas, ...local.tentativas]) {
    if (apagouEm && t.em <= apagouEm) continue
    const k = chaveT(t)
    const ja = vistas.get(k)
    vistas.set(k, ja && ja.ref ? ja : t)
  }
  out.tentativas = [...vistas.values()].sort((x, y) => x.em.localeCompare(y.em))
  out.revisoesFc = [...new Set([...(local.revisoesFc || []), ...((remoto.revisoesFc || []) as string[])])].sort()
  // marcas: fica a mais nova de cada item
  const marcas: Record<string, string> = { ...ml }
  for (const [k, v] of Object.entries(mr)) if (v > (marcas[k] || '')) marcas[k] = v
  out.marcas = marcas
  return out as UserData
}

