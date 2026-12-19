// Recursos que dependem de dados além do índice: comentários próprios,
// estatística de cada questão (respostas de todos os alunos) e avisos de erro.
// Tudo falha em silêncio quando a tabela ou a função ainda não existe no
// Supabase: a questão continua funcionando sem o recurso.
import { supabase } from '@/services/supabaseClient'

// ── Comentários próprios ────────────────────────────────────────────────────
// Ficam em public/data/comentarios/<prova>.json, um arquivo por prova:
// { "comentarios": { "<id da questão>": { "texto": "...", "referencias": ["..."] } } }
// A lista de provas com comentário está em public/data/comentarios/indice.json.
export interface Comentario { texto: string; referencias?: string[] }

let indiceCom: Promise<Set<string>> | null = null
function provasComComentario() {
  if (!indiceCom) {
    indiceCom = fetch('/data/comentarios/indice.json')
      .then(r => (r.ok ? r.json() : { provas: [] }))
      .then(j => new Set<string>(j.provas || []))
      .catch(() => new Set<string>())
  }
  return indiceCom
}

const cacheProva = new Map<string, Promise<Record<string, Comentario>>>()
export async function comentarioDe(provaId: string | undefined, qid: string): Promise<Comentario | undefined> {
  if (!provaId) return undefined
  const tem = await provasComComentario()
  if (!tem.has(provaId)) return undefined
  let p = cacheProva.get(provaId)
  if (!p) {
    p = fetch(`/data/comentarios/${encodeURIComponent(provaId)}.json`)
      .then(r => (r.ok ? r.json() : { comentarios: {} }))
      .then(j => j.comentarios || {})
      .catch(() => ({}))
    cacheProva.set(provaId, p)
  }
  return (await p)[qid]
}

// ── Estatística da questão ──────────────────────────────────────────────────
export interface Estatistica { total: number; porLetra: Record<string, number> }
const cacheEst = new Map<string, Promise<Estatistica | null>>()
let semEstatistica = false

export function estatisticaDe(qid: string, recarregar = false): Promise<Estatistica | null> {
  if (semEstatistica) return Promise.resolve(null)
  if (!recarregar && cacheEst.has(qid)) return cacheEst.get(qid)!
  const p = Promise.resolve(supabase.rpc('hip_estatistica', { p_ids: [qid] }))
    .then(({ data, error }) => {
      if (error) { if (error.code === 'PGRST202' || error.code === '42883') semEstatistica = true; return null }
      const porLetra: Record<string, number> = {}
      let total = 0
      for (const r of (data || []) as any[]) {
        const k = String(r.alternativa || '').toLowerCase()
        porLetra[k] = (porLetra[k] || 0) + Number(r.n || 0)
        total += Number(r.n || 0)
      }
      return { total, porLetra }
    })
    .catch(() => null)
  cacheEst.set(qid, p)
  return p
}

// ── Avisos de erro na questão ───────────────────────────────────────────────
export const TIPOS_AVISO: { id: string; label: string }[] = [
  { id: 'gabarito', label: 'Gabarito parece errado' },
  { id: 'enunciado', label: 'Enunciado cortado ou incompleto' },
  { id: 'alternativas', label: 'Alternativa faltando ou misturada' },
  { id: 'imagem', label: 'Imagem faltando ou errada' },
  { id: 'tema', label: 'Assunto (tema) errado' },
  { id: 'prova', label: 'Instituição, ano ou finalidade errados' },
  { id: 'outro', label: 'Outro problema' },
]

export async function enviarAviso(userId: string, questaoId: string, tipo: string, texto: string): Promise<string | null> {
  const { error } = await supabase.from('hip_avisos_erro').insert({ user_id: userId, questao_id: questaoId, tipo, texto: texto.trim().slice(0, 1000) || null })
  if (!error) return null
  if (error.code === '42P01' || error.code === 'PGRST205') return 'O envio de avisos ainda não está ligado no banco.'
  return 'Não consegui enviar agora. Tente de novo em instantes.'
}

export interface Aviso { id: number; questao_id: string; tipo: string; texto: string | null; criado_em: string; situacao: string }

/** Avisos de todos os alunos: só volta alguma coisa para quem está em hip_admins. */
export async function lerAvisos(situacao: string): Promise<Aviso[] | null> {
  const { data, error } = await supabase.from('hip_avisos_erro').select('id, questao_id, tipo, texto, criado_em, situacao').eq('situacao', situacao).order('criado_em', { ascending: false }).limit(500)
  if (error) return null
  return (data || []) as Aviso[]
}

export async function marcarAviso(id: number, situacao: string) {
  const { error } = await supabase.from('hip_avisos_erro').update({ situacao }).eq('id', id)
  return !error
}

export async function souAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc('hip_sou_admin')
  return !error && data === true
}

// ── Busca por palavra nos enunciados ────────────────────────────────────────
export async function buscarNosEnunciados(termo: string): Promise<{ ids: string[]; erro?: string }> {
  const t = termo.trim()
  if (t.length < 3) return { ids: [], erro: 'Digite pelo menos 3 letras.' }
  const { data, error } = await supabase.rpc('hip_buscar', { p_termo: t, p_limite: 1000 })
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') return { ids: [], erro: 'A busca nos enunciados ainda não está ligada no banco.' }
    return { ids: [], erro: 'A busca demorou demais ou falhou. Tente uma palavra mais específica.' }
  }
  return { ids: ((data || []) as any[]).map(r => String(r.id)) }
}
