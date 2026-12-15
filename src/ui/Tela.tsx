import { ReactNode } from 'react'
import { Icon } from './Icon'
import { NaFrente, useEsc } from './kit'

/**
 * Tela de navegação em camadas: no celular ocupa a tela toda e entra deslizando
 * da direita; no computador abre como painel lateral largo. O cabeçalho tem
 * a seta de voltar, o título e ações à direita; o rodapé fica fixo.
 */
export function Tela({ title, onBack, onClose, actions, children, footer, sub, voltarLabel = 'Voltar' }: {
  title: ReactNode
  onBack: () => void
  /** quando existe, aparece um X além da seta (fecha tudo) */
  onClose?: () => void
  actions?: ReactNode
  children: ReactNode
  footer?: ReactNode
  sub?: ReactNode
  voltarLabel?: string
}) {
  useEsc(onClose || onBack)
  return (
    <NaFrente>
      <div className="overlay tela-overlay" onClick={onClose || onBack} />
      <section className="tela" role="dialog" aria-modal="true">
        <header className="tela-head">
          <button className="tela-back" onClick={onBack} aria-label={voltarLabel}><Icon name="chevronL" size={22} /></button>
          <div className="tela-title">{title}</div>
          <div className="tela-actions">
            {actions}
            {onClose && <button className="tela-back" onClick={onClose} aria-label="Fechar"><Icon name="x" size={20} /></button>}
          </div>
        </header>
        {sub && <div className="tela-sub">{sub}</div>}
        <div className="tela-body">{children}</div>
        {footer && <footer className="tela-foot">{footer}</footer>}
      </section>
    </NaFrente>
  )
}

/** Folha que sobe de baixo no celular e aparece como janela pequena no computador. */
export function Sheet({ title, onClose, children, footer }: { title?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEsc(onClose)
  return (
    <NaFrente>
      <div className="overlay sheet-overlay" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true">
        <div className="sheet-grip" aria-hidden="true" />
        {title && (
          <div className="sheet-head">
            <h3>{title}</h3>
            <button className="tela-back" onClick={onClose} aria-label="Fechar"><Icon name="x" size={20} /></button>
          </div>
        )}
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </NaFrente>
  )
}

/** Linha grande e tocável: ícone, título, descrição e seta. */
export function LinhaNav({ icon, title, sub, onClick, right, destaque, disabled }: {
  icon?: string; title: ReactNode; sub?: ReactNode; onClick?: () => void; right?: ReactNode; destaque?: boolean; disabled?: boolean
}) {
  return (
    <button type="button" className={`navrow${destaque ? ' destaque' : ''}`} onClick={onClick} disabled={disabled}>
      {icon && <span className="navrow-ico"><Icon name={icon} size={20} /></span>}
      <span className="navrow-txt">
        <span className="navrow-title">{title}</span>
        {sub && <span className="navrow-sub">{sub}</span>}
      </span>
      {right}
      <Icon name="chevronR" size={18} style={{ color: 'var(--muted)', flexShrink: 0 }} />
    </button>
  )
}

/** Linhas cinzentas que pulsam enquanto algo carrega. */
export function Esqueleto({ linhas = 6, altura = 52 }: { linhas?: number; altura?: number }) {
  return (
    <div className="skel-wrap" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: linhas }, (_, i) => <div key={i} className="skel" style={{ height: altura, opacity: 1 - i * 0.1 }} />)}
    </div>
  )
}
