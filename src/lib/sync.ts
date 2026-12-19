// Sincronização dos dados do aluno entre aparelhos.
//
// Cada mudança marca a hora em que aquele item mudou (marcas: "L:<id da lista>",
// "C:<id da questão>" etc.). Ao juntar o que está no aparelho com o que está na
// conta, cada item fica com a versão que mudou por último, inclusive quando a
// mudança foi apagar. As respostas vêm de hip_tentativas (as mesmas do ranking);
// o resto vai em hip_dados_aluno, uma linha por aluno.
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/services/supabaseClient'
import { useAuthContext } from '@/contexts/AuthContext'
import { Tentativa, UserData, useStore } from './store'
import { mesclar } from './syncCore'
export { marcar, mesclar } from './syncCore'

/** O que vai para hip_dados_aluno: tudo menos as respostas, que já estão em hip_tentativas. */
function paraConta(d: UserData) {
  const { tentativas, enviadoAte, ...resto } = d
  void tentativas; void enviadoAte
  return resto
}

async function lerTentativas(userId: string): Promise<Tentativa[]> {
  const out: Tentativa[] = []
  let comRef = true
  for (let de = 0; de < 200_000; de += 1000) {
    const COLS: string = comRef ? 'questao_id, alternativa, correta, origem, respondida_em, ref' : 'questao_id, alternativa, correta, origem, respondida_em'
    let q: { data: any[] | null; error: any } = await supabase.from('hip_tentativas').select(COLS)
      .eq('user_id', userId).order('respondida_em', { ascending: true }).range(de, de + 999)
    if (q.error && comRef) { comRef = false; q = await supabase.from('hip_tentativas').select('questao_id, alternativa, correta, origem, respondida_em').eq('user_id', userId).order('respondida_em', { ascending: true }).range(de, de + 999) }
    if (q.error) throw q.error
    const rows = (q.data || []) as any[]
    for (const r of rows) out.push({ q: r.questao_id, alt: r.alternativa, ok: !!r.correta, em: new Date(r.respondida_em).toISOString(), origem: r.origem, ref: r.ref || undefined })
    if (rows.length < 1000) break
  }
  return out
}

export type EstadoSync = 'desligado' | 'sincronizando' | 'ok' | 'sem-tabela' | 'erro'
let ultimoEstado: { estado: EstadoSync; em?: string } = { estado: 'desligado' }
const ouvintes = new Set<() => void>()
function avisar(estado: EstadoSync) { ultimoEstado = { estado, em: new Date().toISOString() }; ouvintes.forEach(f => f()) }
export function useEstadoSync() {
  const [, set] = useState(0)
  useEffect(() => { const f = () => set(x => x + 1); ouvintes.add(f); return () => { ouvintes.delete(f) } }, [])
  return ultimoEstado
}

/** Liga a sincronização enquanto o aluno está logado. Fica no Shell. */
export function useSincronizar() {
  const { user } = useAuthContext()
  const { data, mesclarRemoto } = useStore()
  const parado = useRef(false)
  const pronto = useRef(false) // só envia depois de ter puxado uma vez
  const enviando = useRef(false)
  const dataRef = useRef(data)
  dataRef.current = data

  const puxar = async (comTentativas: boolean) => {
    if (!user || parado.current) return
    avisar('sincronizando')
    const { data: linha, error } = await supabase.from('hip_dados_aluno').select('dados').eq('user_id', user.id).maybeSingle()
    if (error) { parado.current = true; avisar(error.code === '42P01' || error.code === 'PGRST205' ? 'sem-tabela' : 'erro'); return }
    let ts: Tentativa[] = []
    if (comTentativas) { try { ts = await lerTentativas(user.id) } catch { /* fica com as do aparelho */ } }
    mesclarRemoto((linha?.dados || {}) as Partial<UserData>, ts)
    pronto.current = true
    avisar('ok')
  }

  const enviar = async () => {
    if (!user || parado.current || !pronto.current || enviando.current) return
    enviando.current = true
    try {
      // junta com o que outro aparelho mandou antes de gravar por cima
      const { data: linha, error } = await supabase.from('hip_dados_aluno').select('dados').eq('user_id', user.id).maybeSingle()
      if (error) { parado.current = true; avisar('erro'); return }
      const junto = linha?.dados ? mesclar(dataRef.current, linha.dados as Partial<UserData>) : dataRef.current
      if (linha?.dados) mesclarRemoto(linha.dados as Partial<UserData>, [])
      const r = await supabase.from('hip_dados_aluno').upsert({ user_id: user.id, dados: paraConta(junto), atualizado_em: new Date().toISOString() })
      avisar(r.error ? 'erro' : 'ok')
    } finally { enviando.current = false }
  }

  // ao entrar e ao voltar para a aba
  useEffect(() => {
    parado.current = false; pronto.current = false
    if (!user) { avisar('desligado'); return }
    puxar(true)
    const vis = () => { if (document.visibilityState === 'visible') puxar(false) }
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // depois de cada mudança (marcas novas), envia em alguns segundos
  const marcasN = Object.keys(data.marcas || {}).length + Object.values(data.marcas || {}).sort().pop()!
  useEffect(() => {
    if (!user || !pronto.current) return
    const t = setTimeout(enviar, 4000)
    return () => clearTimeout(t)
  }, [marcasN, user?.id]) // eslint-disable-line react-hooks/exhaustive-deps
}
