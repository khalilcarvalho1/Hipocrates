import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'
import { loadIndex, QIndex } from '@/lib/qindex'

export const SELO = '/brand/hipocrates-selo-redondo.png'

/**
 * Painéis, janelas e folhas vão direto para o body. Assim nenhum elemento da
 * página (animação, desfoque, transform) muda o tamanho ou a posição deles.
 */
export function NaFrente({ children }: { children: ReactNode }) {
  return typeof document === 'undefined' ? <>{children}</> : createPortal(children, document.body)
}

export function Drawer({ title, onClose, children, footer, width }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number }) {
  useEsc(onClose)
  return (
    <NaFrente>
      <div className="overlay" onClick={onClose} />
      <aside className="drawer" style={width ? { width: `min(${width}px, 100%)` } : undefined} role="dialog" aria-modal="true">
        <div className="drawer-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar"><Icon name="x" /></button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-foot">{footer}</div>}
      </aside>
    </NaFrente>
  )
}

export function Modal({ title, onClose, children, footer }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEsc(onClose)
  return (
    <NaFrente>
      <div className="overlay" onClick={onClose} />
      <div className="modal" role="dialog" aria-modal="true">
        <div className="drawer-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar"><Icon name="x" /></button>
        </div>
        <div className="drawer-body" style={{ overflow: 'auto' }}>{children}</div>
        {footer && <div className="drawer-foot">{footer}</div>}
      </div>
    </NaFrente>
  )
}

export function useEsc(fn: () => void) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') ref.current() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button type="button" className={`toggle${on ? ' on' : ''}`} onClick={() => onChange(!on)} aria-pressed={on} aria-label={label} />
}

export function Check({ state }: { state: 'on' | 'off' | 'part' }) {
  return (
    <span className={`check ${state === 'off' ? '' : state}`}>
      {state === 'on' && <Icon name="check" size={13} stroke={3} />}
      {state === 'part' && <Icon name="minus" size={13} stroke={3} />}
    </span>
  )
}

export function Stepper({ value, onChange, min = 0, max = 9999, step = 1 }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number }) {
  const clamp = (n: number) => Math.max(min, Math.min(max, n))
  return (
    <span className="stepper">
      <button type="button" onClick={() => onChange(clamp(value - step))} aria-label="Diminuir">−</button>
      <input value={value} inputMode="numeric" onChange={e => { const n = parseInt(e.target.value.replace(/\D/g, '') || '0', 10); onChange(clamp(n)) }} />
      <button type="button" onClick={() => onChange(clamp(value + step))} aria-label="Aumentar">+</button>
    </span>
  )
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <img src={SELO} alt="" />
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  )
}

export function Loading({ text = 'Carregando…' }: { text?: string }) {
  return <div className="loading"><div className="spinner" />{text}</div>
}

export function Dropdown({ trigger, children, align = 'right' }: { trigger: (open: () => void) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      {trigger(() => setOpen(o => !o))}
      {open && <div className="menu" style={align === 'left' ? { left: 0, right: 'auto' } : undefined}>{children(() => setOpen(false))}</div>}
    </div>
  )
}

// ── Aviso rápido no topo ─────────────────────────────────────────────────────
const ToastCtx = createContext<(msg: string) => void>(() => {})
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null)
  const timer = useRef<number>()
  const show = useCallback((m: string) => {
    setMsg(m)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMsg(null), 2600)
  }, [])
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && <div className="toast" role="status">{msg}</div>}
    </ToastCtx.Provider>
  )
}
export const useToast = () => useContext(ToastCtx)

// ── Índice de questões ──────────────────────────────────────────────────────
export function useIndex() {
  const [idx, setIdx] = useState<QIndex | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    loadIndex().then(i => vivo && setIdx(i)).catch(e => vivo && setErro(String(e.message || e)))
    return () => { vivo = false }
  }, [])
  return { idx, erro }
}

export function fmt(n: number) { return n.toLocaleString('pt-BR') }
export function pct(a: number, b: number) { return b ? Math.round((a / b) * 100) : 0 }
export function dataCurta(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
}
export function dataHora(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/**
 * Nome para mostrar ao aluno. O nome da conta Google vem primeiro; o perfil
 * às vezes guarda só o começo do e-mail, que não serve de nome.
 */
export function nomeDoAluno(user: any, profile: any): string {
  const m = (user?.user_metadata || {}) as Record<string, any>
  const prefixo = String(user?.email || '').split('@')[0].toLowerCase()
  const cands = [profile?.display_name, m.full_name, m.name, m.display_name]
    .map(v => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean)
  const bom = cands.find(v => v.toLowerCase() !== prefixo)
  return (bom || cands[0] || prefixo || '').split(/\s+/).slice(0, 2).join(' ')
}
