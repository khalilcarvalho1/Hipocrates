import { useMemo, useState } from 'react'
import { Icon } from '@/ui/Icon'
import { Check, fmt } from '@/ui/kit'
import { Tela } from '@/ui/Tela'

export type Estado = 'on' | 'off' | 'part'
export interface No { k: string; label: string; sub?: string; filhos: string[]; n: number }

/**
 * Seletor em níveis: cada item tem a caixa de marcar à esquerda e, quando tem
 * subitens, a seta à direita para descer um nível. O caminho percorrido aparece
 * em pílulas no topo e cada pílula volta direto àquele nível.
 */
export function Seletor({ titulo, raiz, no, estado, alternar, buscar, total, onClose, onLimpar, temSelecao, vazio, placeholder }: {
  titulo: string
  raiz: string[]
  no: (k: string) => No
  estado: (k: string) => Estado
  alternar: (k: string) => void
  /** busca em todos os níveis; devolve as chaves encontradas */
  buscar?: (termo: string) => string[]
  total: number
  onClose: () => void
  onLimpar: () => void
  temSelecao: boolean
  vazio?: React.ReactNode
  placeholder?: string
}) {
  const [pilha, setPilha] = useState<string[]>([])
  const [dir, setDir] = useState<'ir' | 'voltar'>('ir')
  const [termo, setTermo] = useState('')

  const atual = pilha.length ? no(pilha[pilha.length - 1]) : null
  const itens = atual ? atual.filhos : raiz
  const resultados = useMemo(() => (termo.trim().length >= 2 && buscar ? buscar(termo) : null), [termo, buscar])

  const descer = (k: string) => { setDir('ir'); setPilha(p => [...p, k]); setTermo('') }
  const irPara = (nivel: number) => { setDir('voltar'); setPilha(p => p.slice(0, nivel)) }
  const voltar = () => (pilha.length ? irPara(pilha.length - 1) : onClose())

  const linha = (k: string, comCaminho = false) => {
    const x = no(k)
    const st = estado(k)
    const temFilhos = x.filhos.length > 0
    return (
      <div key={k} className={`pick${!x.n && st === 'off' ? ' zero' : ''}`}>
        <button className="pick-check" onClick={() => alternar(k)} role="checkbox" aria-checked={st === 'on' ? true : st === 'part' ? 'mixed' : false} aria-label={`Marcar ${x.label}`}>
          <Check state={st} />
        </button>
        <button className="pick-label" onClick={() => (temFilhos ? descer(k) : alternar(k))}>
          <span className="pick-title">{x.label}</span>
          {(comCaminho || x.sub) && <span className="pick-sub">{x.sub}</span>}
        </button>
        <span className="pick-n">{fmt(x.n)}</span>
        {temFilhos ? (
          <button className="pick-go" onClick={() => descer(k)} aria-label={`Abrir ${x.label}`}><Icon name="chevronR" size={18} /></button>
        ) : <span className="pick-go-sp" />}
      </div>
    )
  }

  return (
    <Tela
      title={titulo}
      onBack={voltar}
      onClose={pilha.length ? onClose : undefined}
      voltarLabel={pilha.length ? 'Voltar um nível' : 'Voltar aos filtros'}
      actions={temSelecao ? <button className="btn btn-ghost btn-sm" onClick={onLimpar}>Limpar</button> : undefined}
      sub={(buscar || (pilha.length > 0 && !resultados)) ? (<>
        {buscar && (
          <div className="tela-search seletor-busca">
            <Icon name="search" size={17} />
            <input type="search" enterKeyHint="search" value={termo} onChange={e => setTermo(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} placeholder={placeholder || 'Buscar'} aria-label="Buscar" />
            {termo && <button onClick={() => setTermo('')} aria-label="Apagar busca"><Icon name="x" size={15} /></button>}
          </div>
        )}
        {pilha.length > 0 && !resultados && (
        <nav className="crumbs" aria-label="Caminho">
          <button onClick={() => irPara(0)}>Início</button>
          {pilha.map((k, i) => (
            <span key={k} className="crumb-wrap">
              <Icon name="chevronR" size={13} />
              <button className={i === pilha.length - 1 ? 'on' : ''} onClick={() => irPara(i + 1)}>{no(k).label}</button>
            </span>
          ))}
        </nav>
        )}
      </>) : undefined}
      footer={<>
        <button className="btn btn-primary btn-lg btn-block" onClick={onClose}>Confirmar · {fmt(total)} questões</button>
      </>}
    >
      {resultados ? (
        <div className="pick-list">
          {!resultados.length && <p className="muted small" style={{ padding: 16 }}>Nada encontrado para “{termo}”.</p>}
          {resultados.slice(0, 80).map(k => linha(k, true))}
        </div>
      ) : !itens.length && vazio ? vazio : (
        <div key={pilha.join('/')} className={`pick-list slide-${dir}`}>
          {atual && (
            <div className="pick pick-all">
              <button className="pick-check" onClick={() => alternar(atual.k)} role="checkbox" aria-checked={estado(atual.k) === 'on'} aria-label={`Marcar tudo de ${atual.label}`}>
                <Check state={estado(atual.k)} />
              </button>
              <button className="pick-label" onClick={() => alternar(atual.k)}>
                <span className="pick-title">Tudo de {atual.label}</span>
              </button>
              <span className="pick-n">{fmt(atual.n)}</span>
              <span className="pick-go-sp" />
            </div>
          )}
          {itens.map(k => linha(k))}
        </div>
      )}
    </Tela>
  )
}
