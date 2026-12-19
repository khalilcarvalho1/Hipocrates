import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from './Icon'
import { Dropdown, SELO, nomeDoAluno, useIndex } from './kit'
import { LinhaNav, Sheet } from './Tela'
import { useAuthContext } from '@/contexts/AuthContext'
import { errosParaRevisar, hoje, useStore } from '@/lib/store'
import { FILTRO_VAZIO } from '@/lib/qindex'
import { useBaseFlashcards } from '@/lib/flashcards'
import { useViewportVisivel } from './Foco'
import { useEnviarRespostas } from '@/lib/ranking'
import { useEstadoSync, useSincronizar } from '@/lib/sync'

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
  { to: '/ranking', icon: 'star', label: 'Ranking' },
] as const

export function Shell() {
  const [t, setT] = useState<T>({ title: 'Início' })
  const { tema, alternar } = useTema()
  useViewportVisivel()
  useEnviarRespostas()
  useSincronizar()
  const sync = useEstadoSync()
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

  const nome = nomeDoAluno(user, profile)
  const loc = useLocation()
  // cada tela nova começa do topo (no celular quem rola é o miolo, não a página)
  useEffect(() => { document.querySelector('.main')?.scrollTo(0, 0); window.scrollTo(0, 0) }, [loc.pathname])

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
                    <div className="label sync-pill"><Icon name="cloud" size={13} />{sync.estado === 'ok' ? 'Dados salvos na conta' : sync.estado === 'sincronizando' ? 'Sincronizando…' : sync.estado === 'sem-tabela' ? 'Sincronização ainda desligada' : sync.estado === 'erro' ? 'Não consegui sincronizar' : 'Só neste aparelho'}</div>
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
        <TabBar badges={badges} tema={tema} alternarTema={alternar} nome={nome} logado={!!user} sair={signOut} />
      </div>
    </TitleCtx.Provider>
  )
}

// ── Barra de abas do celular: cinco destinos com nome, como nos apps ─────────
const ABAS = [
  { to: '/', icon: 'home', label: 'Início', end: true },
  { to: '/questoes', icon: 'questoes', label: 'Questões' },
  { to: '/listas', icon: 'listas', label: 'Listas' },
  { to: '/desempenho', icon: 'desempenho', label: 'Evolução' },
] as const

function TabBar({ badges, tema, alternarTema, nome, logado, sair }: {
  badges: { erros: number; fc: number }; tema: string; alternarTema: () => void; nome: string; logado: boolean; sair: () => void
}) {
  const [mais, setMais] = useState(false)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const ir = (to: string) => { setMais(false); navigate(to) }
  const maisAtivo = ['/caderno-de-erros', '/flashcards', '/ranking'].some(p => pathname.startsWith(p))
  const pendentes = badges.erros + badges.fc
  return (
    <>
      <nav className="tabbar" aria-label="Navegação">
        {ABAS.map(a => (
          <NavLink key={a.to} to={a.to} end={'end' in a} className={({ isActive }) => `tab-item${isActive ? ' active' : ''}`}>
            <span className="tab-ico"><Icon name={a.icon} size={21} /></span>{a.label}
          </NavLink>
        ))}
        <button className={`tab-item${maisAtivo || mais ? ' active' : ''}`} onClick={() => setMais(true)}>
          <span className="tab-ico"><Icon name="dots" size={21} /></span>Mais
          {pendentes > 0 && <span className="side-badge">{pendentes > 99 ? '99+' : pendentes}</span>}
        </button>
      </nav>
      {mais && (
        <Sheet title="Mais" onClose={() => setMais(false)}>
          <div className="navlist">
            <LinhaNav icon="caderno" title="Caderno de erros" sub={badges.erros ? `${badges.erros} para revisar hoje` : 'Questões que você errou, com revisão espaçada'} onClick={() => ir('/caderno-de-erros')} />
            <LinhaNav icon="flashcards" title="Flashcards" sub={badges.fc ? `${badges.fc} cartões para hoje` : 'Cartões com repetição espaçada'} onClick={() => ir('/flashcards')} />
            <LinhaNav icon="star" title="Ranking" sub="Semana, mês, ano e sempre" onClick={() => ir('/ranking')} />
            <LinhaNav icon={tema === 'escuro' ? 'sun' : 'moon'} title={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'} onClick={() => { alternarTema(); setMais(false) }} />
            {logado
              ? <LinhaNav icon="logout" title="Sair" sub={nome} onClick={() => { setMais(false); sair() }} />
              : <LinhaNav icon="user" title="Entrar" sub="Para salvar seu progresso na conta" onClick={() => ir('/login')} />}
          </div>
        </Sheet>
      )}
    </>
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

  const [aberta, setAberta] = useState(false)
  const fechar = () => { setQ(''); setOpen(false); setAberta(false) }
  const ir = (fn: () => void) => { fn(); fechar() }

  // no celular a busca cobre a barra: o botão de voltar do aparelho e o Esc também fecham
  useEffect(() => {
    if (!aberta) return
    history.pushState({ buscaAberta: true }, '')
    const onPop = () => { setAberta(false); setQ(''); setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }
    window.addEventListener('popstate', onPop)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('keydown', onKey)
      if (history.state?.buscaAberta) history.back()
    }
  }, [aberta])

  return (<>
    <button className="icon-btn search-toggle" onClick={() => setAberta(true)} aria-label="Buscar"><Icon name="search" size={18} /></button>
    {aberta && <div className="search-fundo" onClick={fechar} />}
    <div className={`search${aberta ? ' aberta' : ''}`}>
      <button type="button" className="search-voltar" onClick={fechar} aria-label="Fechar busca"><Icon name="chevronL" size={20} /></button>
      <span className="ico"><Icon name="search" size={17} /></span>
      <input
        type="search" enterKeyHint="search"
        value={q} placeholder="Buscar palavra, assunto, lista ou ID"
        onChange={e => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)}
        onKeyDown={e => { if (e.key === 'Enter' && q.trim().length >= 3 && !res?.questao) { const t = q.trim(); fechar(); navigate(`/questoes/resolver?busca=${encodeURIComponent(t)}`) } }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        autoFocus={aberta}
      />
      {aberta && q && <button type="button" className="search-limpar" onMouseDown={e => { e.preventDefault(); setQ('') }} aria-label="Limpar"><Icon name="x" size={16} /></button>}
      {open && res && (
        <div className="search-results">
          {q.trim().length >= 3 && (<>
            <div className="grp">Nos enunciados</div>
            <button onMouseDown={() => ir(() => navigate(`/questoes/resolver?busca=${encodeURIComponent(q.trim())}`))}>Buscar “{q.trim()}” dentro das questões</button>
          </>)}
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
          {q.trim().length < 3 && !res.questao && !res.assuntos.length && !res.listas.length && <div className="grp" style={{ textTransform: 'none', letterSpacing: 0 }}>Nada encontrado para “{q}”.</div>}
        </div>
      )}
    </div>
  </>)
}
