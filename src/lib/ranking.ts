// Ranking: as respostas do aluno logado vão para o Supabase (hip_tentativas),
// e a função hip_ranking() devolve só apelido, posição, questões e acerto.
import { useEffect, useRef } from 'react'
import { supabase } from '@/services/supabaseClient'
import { useAuthContext } from '@/contexts/AuthContext'
import { useStore } from './store'
import { useIndex } from '@/ui/kit'

export type Periodo = 'semana' | 'mes' | 'ano' | 'sempre'
export type Criterio = 'questoes' | 'acerto'
export interface LinhaRanking { posicao: number; apelido: string; questoes: number; acerto: number; sou_eu: boolean }
export interface PerfilRanking { apelido: string; participa: boolean }

export const MIN_ACERTO = 50

/** Envia, em segundo plano, as respostas que ainda não foram para o Supabase. */
export function useEnviarRespostas() {
  const { user } = useAuthContext()
  const { data, marcarEnviado, trocarIds } = useStore()
  const { idx } = useIndex()

  // respostas e listas antigas guardadas com o id da prova oficial em arquivo passam para o id do banco
  useEffect(() => { if (idx?.aliases.size) trocarIds(idx.aliases) }, [idx, data.tentativas, data.listas, data.caderno]) // eslint-disable-line react-hooks/exhaustive-deps
  const parado = useRef(false) // se o banco ainda não tem a tabela, para de tentar nesta sessão
  const comRef = useRef<boolean | null>(null) // hip_tentativas já tem a coluna ref (lista ou simulado de origem)?
  const enviando = useRef(false)

  useEffect(() => {
    if (!user || !idx || parado.current) return
    const pendentes = data.tentativas.filter(t => !data.enviadoAte || t.em > data.enviadoAte)
    if (!pendentes.length) return
    const t = setTimeout(async () => {
      if (enviando.current) return
      enviando.current = true
      try {
        if (comRef.current === null) { const t = await supabase.from('hip_tentativas').select('ref').limit(1); comRef.current = !t.error }
        for (let i = 0; i < pendentes.length; i += 500) {
          const lote = pendentes.slice(i, i + 500)
          const linhas = lote.map(x => {
            const r = idx.byId.get(x.q)
            return {
              user_id: user.id, questao_id: idx.aliases.get(x.q) ?? x.q, alternativa: x.alt, correta: x.ok, origem: x.origem,
              respondida_em: x.em, grande_area: r ? idx.areaOf(r).ga : null,
              ...(comRef.current ? { ref: x.ref ?? null } : {}),
            }
          })
          const { error } = await supabase.from('hip_tentativas').upsert(linhas, { onConflict: 'user_id,questao_id,respondida_em', ignoreDuplicates: true })
          if (error) { parado.current = true; return }
          marcarEnviado(lote[lote.length - 1].em)
        }
      } finally { enviando.current = false }
    }, 2500)
    return () => clearTimeout(t)
  }, [user, idx, data.tentativas, data.enviadoAte, marcarEnviado])
}

export async function lerPerfil(userId: string): Promise<PerfilRanking | null> {
  const { data, error } = await supabase.from('hip_ranking_perfil').select('apelido, participa').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data as PerfilRanking | null
}

export async function salvarPerfil(userId: string, p: PerfilRanking): Promise<string | null> {
  const { error } = await supabase.from('hip_ranking_perfil').upsert({ user_id: userId, apelido: p.apelido.trim(), participa: p.participa, atualizado_em: new Date().toISOString() })
  if (!error) return null
  if (error.code === '23505') return 'Esse apelido já está em uso. Escolha outro.'
  if (error.code === '23514') return 'O apelido precisa ter de 3 a 24 letras.'
  return 'Não consegui salvar agora. Tente de novo.'
}

export async function lerRanking(periodo: Periodo, criterio: Criterio, area: string | null): Promise<LinhaRanking[]> {
  const { data, error } = await supabase.rpc('hip_ranking', { p_periodo: periodo, p_criterio: criterio, p_area: area, p_limite: 50 })
  if (error) throw error
  return ((data || []) as any[]).map(r => ({ ...r, acerto: Number(r.acerto) }))
}
