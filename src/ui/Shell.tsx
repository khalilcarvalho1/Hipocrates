import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Icon } from './Icon'
import { Dropdown, SELO, useIndex } from './kit'
import { useAuthContext } from '@/contexts/AuthContext'
import { errosParaRevisar, hoje, useStore } from '@/lib/store'
import { FILTRO_VAZIO } from '@/lib/qindex'
import { useBaseFlashcards } from '@/lib/flashcards'

// ── Título da página na barra superior ──────────────────────────────────────
type T = { title: string; sub?: string }
const TitleCtx = createContext<(t: T) => void>(() => {})
export function usePageTitle(title: string, sub?: string) {
  const set = useContext(TitleCtx)
  useEffect(() => { set({ title, sub }); document.title = `${title} · Hipócrates` }, [title, sub, set])
}

export function useTema() {
  const [tema, setTema] = useState<'escuro' | 'claro'>(() => (document.documentElement.getAttribute('data-theme') as any) || 'escuro')
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', tema)
    try { localStorage.setItem('hipocrates:tema', tema) } catch { /* */ }
  }, [tema])
  return { tema, alternar: () => setTema(t => (t === 'escuro' ? 'claro' : 'escuro')) }
}

const NAV = [
  { to: '/', icon: 'home', label: 'Início', end: true },
  { to: '/questoes', icon: 'questoes', label: 'Banco de questões' },
  { to: '/listas', icon: 'listas', label: 'Listas e simulados' },
  { to: '/caderno-de-erros', icon: 'caderno', label: 'Caderno de erros', badge: 'erros' },
  { to: '/flashcards', icon: 'flashcards', label: 'Flashcards', badge: 'fc' },
  { to: '/desempenho', icon: 'desempenho', label: 'Meu desempenho' },
] as const

export function Shell() {
  const [t, setT] = useState<T>({ title: 'Início' })
  const { tema, alternar } = useTema()
  const { user, profile, signOut } = useAuthContext()
  const { data } = useStore()
  const base = useBaseFlashcards()
  const navigate = useNavigate()

  const badges = useMemo(() => {
    const h = hoje()
    const fcIds = [...data.flashcards.map(f => f.id), ...base.map(f => f.id)]
    const fc = fcIds.filter(id => !data.srs[id] || data.srs[id].due_date <= h).length
    return { erros: errosParaRevisar(data).length, fc }
  }, [data, base])

  const nome = profile?.display_name || (user?.user_metadata as any)?.display_name || user?.email?.split('@')[0] || ''

  return (
    <TitleCtx.Provider value={setT}>
      <div className="app">
        <nav className="sidebar" aria-label="Navegação principal">
          <NavLink to="/" className="sidebar-logo" aria-label="Hipócrates — início"><img src={SELO} alt="Hipócrates" /></NavLink>
          {NAV.map(n => {
            const b = 'badge' in n ? badges[n.badge as 'erros' | 'fc'] : 0
            return (
              <NavLink key={n.to} to={n.to} end={'end' in n} className={({ isActive }) => `side-link${isActive ? ' active' : ''}`} aria-label={n.label}>
                <Icon name={n.icon} size={22} />
                {b > 0 && <span className="side-badge">{b > 99 ? '99+' : b}</span>}
                <span className="tip">{n.label}</span>
              </NavLink>
            )
          })}
          <div className="sidebar-spacer" />
        </nav>

        <div className="main">
          <header className="topbar">
            <div className="topbar-title">{t.title}{t.sub && <small>{t.sub}</small>}</div>
            <div className="topbar-spacer" />
            <BuscaGlobal />
            <button className="icon-btn" onClick={alternar} title={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'} aria-label="Trocar tema">
              <Icon name={tema === 'escuro' ? 'sun' : 'moon'} size={18} />
            </button>
            {user ? (
              <Dropdown trigger={open => <button className="avatar" onClick={open} aria-label="Conta">{(nome[0] || 'H').toUpperCase()}</button>}>
                {close => (
                  <>
                    <div className="label">{nome}</div>
                    <button onClick={() => { close(); navigate('/desempenho') }}><Icon name="desempenho" size={16} />Meu desempenho</button>
                    <div className="sep" />
                    <button className="danger" onClick={() => { close(); signOut() }}><Icon name="logout" size={16} />Sair</button>
                  </>
                )}
              </Dropdown>
            ) : (
              <button className="btn btn-primary btn-sm" onClick={() => navigate('/login')}>Entrar</button>
            )}
          </header>
          <main><Outlet /></main>
        </div>
      </div>
    </TitleCtx.Provider>
  )
}

function BuscaGlobal() {
  const { idx } = useIndex()
  const { data, setFiltro } = useStore()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()

  const res = useMemo(() => {
    const termo = q.trim().toLowerCase()
    if (termo.length < 2 || !idx) return null
    const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    const t = norm(termo)
    const assuntos = idx.subjects.filter(s => norm(s.label).includes(t)).slice(0, 8)
    const listas = data.listas.filter(l => norm(l.nome).includes(t)).slice(0, 5)
    const questao = idx.byId.get(q.trim()) || idx.rows.find(r => r.id.toLowerCase() === termo)
    return { assuntos, listas, questao }
  }, [q, idx, data.listas])

  const ir = (fn: () => void) => { fn(); setQ(''); setOpen(false) }

  return (
    <div className="search">
      <span className="ico"><Icon name="search" size={17} /></span>
      <input
        value={q} placeholder="Buscar assunto, lista ou ID da questão"
        onChange={e => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && res && (
        <div className="search-results">
          {res.questao && (<>
            <div className="grp">Questão</div>
            <button onMouseDown={() => ir(() => navigate(`/questoes/resolver?ids=${encodeURIComponent(res.questao!.id)}`))}>Abrir {res.questao.id}</button>
          </>)}
          {res.assuntos.length > 0 && (<>
            <div className="grp">Assuntos</div>
            {res.assuntos.map(s => (
              <button key={s.i} onMouseDown={() => ir(() => { setFiltro({ ...FILTRO_VAZIO, assuntos: [s.i] }); navigate('/questoes') })}>
                {s.label} <span>· {s.path.slice(0, -1).join(' › ') || 'grande área'}</span>
              </button>
            ))}
          </>)}
          {res.listas.length > 0 && (<>
            <div className="grp">Minhas listas</div>
            {res.listas.map(l => <button key={l.id} onMouseDown={() => ir(() => navigate(l.tipo === 'simulado' ? `/simulados/${l.id}` : `/listas/${l.id}`))}>{l.nome} <span>· {l.questoes.length} questões</span></button>)}
          </>)}
          {!res.questao && !res.assuntos.length && !res.listas.length && <div className="grp" style={{ textTransform: 'none', letterSpacing: 0 }}>Nada encontrado para “{q}”.</div>}
        </div>
      )}
    </div>
  )
}
