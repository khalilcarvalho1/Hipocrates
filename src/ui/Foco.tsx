import { ReactNode, useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'

/** true quando a tela é de celular (mesma quebra do CSS) */
export function useCelular() {
  const q = '(max-width: 760px)'
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const h = () => setM(mq.matches)
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [])
  return m
}

/**
 * Modo questão no celular: some o cabeçalho do app e a barra de abas, e a
 * tela fica com três partes paradas (barra de cima, ferramentas, barra de
 * baixo). Só o enunciado e as alternativas rolam no meio.
 */
export function useModoQuestao(ativo: boolean) {
  useEffect(() => {
    if (!ativo) return
    document.body.classList.add('modo-questao')
    return () => document.body.classList.remove('modo-questao')
  }, [ativo])
}

export const ID_FERRAMENTAS = 'qfoco-ferramentas'

export function BarraQuestao({ titulo, sub, onVoltar, onMapa, children, direita }: {
  titulo: ReactNode; sub?: ReactNode; onVoltar: () => void; onMapa?: () => void; children?: ReactNode; direita?: ReactNode
}) {
  return (
    <div className="qfoco-top">
      <header className="qfoco-head">
        <button className="tela-back" onClick={onVoltar} aria-label="Voltar"><Icon name="chevronL" size={22} /></button>
        <button className="qfoco-titulo" onClick={onMapa} disabled={!onMapa}>
          <b>{titulo}</b>{sub && <small>{sub}</small>}
        </button>
        {direita}
        {onMapa && <button className="tela-back" onClick={onMapa} aria-label="Ver todas as questões"><Icon name="listas" size={20} /></button>}
      </header>
      <div className="qfoco-tools" id={ID_FERRAMENTAS}>{children}</div>
    </div>
  )
}

/** Leva os botões da questão para a barra fixa de ferramentas, quando ela existe. */
export function NaBarraDeFerramentas({ ativo, children }: { ativo?: boolean; children: ReactNode }) {
  const [alvo, setAlvo] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => { setAlvo(ativo ? document.getElementById(ID_FERRAMENTAS) : null) }, [ativo])
  if (ativo && alvo) return createPortal(children, alvo)
  return <>{children}</>
}

/**
 * Altura real da tela com o teclado aberto. O teclado do celular encolhe só a
 * parte visível; sem isso, telas cheias ficam com a busca subindo e um vazio
 * no meio. Grava --vv-h e --vv-top no <html>.
 */
export function useViewportVisivel() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    const h = () => {
      root.style.setProperty('--vv-h', `${vv.height}px`)
      root.style.setProperty('--vv-top', `${vv.offsetTop}px`)
      root.classList.toggle('teclado-aberto', window.innerHeight - vv.height > 120)
    }
    h()
    vv.addEventListener('resize', h)
    vv.addEventListener('scroll', h)
    return () => { vv.removeEventListener('resize', h); vv.removeEventListener('scroll', h) }
  }, [])
}
