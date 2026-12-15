import { FormEvent, ReactNode, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuthContext } from '@/contexts/AuthContext'
import { Loading, SELO, useToast } from '@/ui/kit'

const configurado = !!(import.meta as any).env?.VITE_SUPABASE_URL

function Layout({ titulo, sub, children }: { titulo: string; sub?: string; children: ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-art">
        <img src="/brand/hipocrates-selo.jpg" alt="Hipócrates" />
        <h2>HIPÓCRATES</h2>
        <p style={{ color: '#b8c0d4', marginTop: 8, maxWidth: 360, textAlign: 'center' }}>Banco de questões, simulados, caderno de erros e flashcards para a residência médica.</p>
      </div>
      <div className="auth-form">
        <div className="box">
          <img src={SELO} alt="" style={{ width: 56, marginBottom: 18 }} />
          <h1 className="h1">{titulo}</h1>
          {sub && <p className="muted mt-8 mb-24">{sub}</p>}
          {!configurado && <div className="alert alert-gold mb-16">O login ainda não está ligado neste ambiente. Você pode usar o Hipócrates como convidado: seu progresso fica salvo neste navegador.</div>}
          {children}
        </div>
      </div>
    </div>
  )
}

function useEnvio() {
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)
  const rodar = async (fn: () => Promise<{ error: any }>, sucesso?: string, depois?: () => void) => {
    setErro(null); setOk(null); setCarregando(true)
    try {
      const { error } = await fn()
      if (error) setErro(traduzir(error.message))
      else { if (sucesso) setOk(sucesso); depois?.() }
    } catch (e: any) { setErro(traduzir(e?.message || 'Falha de conexão')) }
    setCarregando(false)
  }
  return { erro, ok, carregando, rodar }
}

function traduzir(m: string) {
  if (/invalid login/i.test(m)) return 'E-mail ou senha incorretos.'
  if (/already registered/i.test(m)) return 'Esse e-mail já tem conta. Tente entrar.'
  if (/not confirmed/i.test(m)) return NAO_CONFIRMADO
  if (/rate limit|only request this after|too many/i.test(m)) return 'Muitos envios seguidos. Espere um minuto e tente de novo.'
  if (/fetch|network/i.test(m)) return 'Não consegui falar com o servidor de login.'
  return m
}

const NAO_CONFIRMADO = 'Esse e-mail ainda não foi confirmado. Abra o link que mandamos ou peça outro abaixo.'

/** App instalado na tela inicial do iPhone ou iPad: ali o login do Google abre fora do app. */
function appNaTelaInicialDoIphone() {
  if (typeof window === 'undefined') return false
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const instalado = (navigator as any).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches
  return ios && instalado
}

function useEspera(segundos: number) {
  const [ate, setAte] = useState(0)
  const [, tick] = useState(0)
  useEffect(() => {
    if (!ate) return
    const t = window.setInterval(() => { tick(n => n + 1); if (Date.now() >= ate) setAte(0) }, 1000)
    return () => window.clearInterval(t)
  }, [ate])
  const falta = ate ? Math.max(0, Math.ceil((ate - Date.now()) / 1000)) : 0
  return { falta, comecar: () => setAte(Date.now() + segundos * 1000) }
}

function BotaoGoogle() {
  const { signInWithGoogle } = useAuthContext()
  const [erro, setErro] = useState<string | null>(null)
  const noApp = appNaTelaInicialDoIphone()
  const entrar = async () => {
    setErro(null)
    const { error } = await signInWithGoogle()
    if (error) setErro(traduzir(error.message))
  }
  return (<>
    <button type="button" className="btn btn-outline btn-block mt-12" disabled={!configurado} onClick={entrar}>Entrar com Google</button>
    {erro && <div className="alert alert-err mt-12">{erro}</div>}
    {noApp && (
      <div className="alert alert-gold mt-12 small">
        No app da tela inicial do iPhone, o Google abre fora do app e o login não volta para cá. Aqui, entre com e-mail e senha.
        Se sua conta é só do Google, toque em "Esqueci a senha" para criar uma senha. Pelo Safari, o Google funciona normalmente.
      </div>
    )}
  </>)
}

export function LoginPage() {
  const { signInWithEmail, resendConfirmation, user } = useAuthContext()
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const e = useEnvio()
  const reenvio = useEnvio()
  const espera = useEspera(60)
  // quem já está logado não precisa ver o formulário
  useEffect(() => { if (user) nav('/', { replace: true }) }, [user, nav])
  const enviar = (ev: FormEvent) => { ev.preventDefault(); e.rodar(() => signInWithEmail(email, senha), undefined, () => nav('/')) }
  const reenviar = () => { reenvio.rodar(() => resendConfirmation(email), `Mandamos outro link para ${email}.`); espera.comecar() }
  return (
    <Layout titulo="Entrar" sub="Bom te ver de volta.">
      <form onSubmit={enviar}>
        <label className="field"><span>E-mail</span><input className="input" type="email" required value={email} onChange={x => setEmail(x.target.value)} autoComplete="email" /></label>
        <label className="field"><span>Senha</span><input className="input" type="password" required value={senha} onChange={x => setSenha(x.target.value)} autoComplete="current-password" /></label>
        {e.erro && <div className="alert alert-err mb-16">{e.erro}</div>}
        {e.erro === NAO_CONFIRMADO && (
          <div className="mb-16">
            <button type="button" className="btn btn-outline btn-block" disabled={!email || espera.falta > 0 || reenvio.carregando} onClick={reenviar}>
              {espera.falta > 0 ? `Reenviar em ${espera.falta}s` : 'Reenviar e-mail de confirmação'}
            </button>
            {reenvio.ok && <div className="alert alert-ok mt-12">{reenvio.ok}</div>}
            {reenvio.erro && <div className="alert alert-err mt-12">{reenvio.erro}</div>}
          </div>
        )}
        <button className="btn btn-primary btn-block btn-lg" disabled={e.carregando || !configurado}>{e.carregando ? 'Entrando…' : 'Entrar'}</button>
        <BotaoGoogle />
        <div className="row between mt-16 small">
          <Link className="link" to="/esqueci-a-senha">Esqueci a senha</Link>
          <Link className="link" to="/cadastro">Criar conta</Link>
        </div>
        <div className="mt-24" style={{ textAlign: 'center' }}><Link className="link small" to="/">Continuar como convidado</Link></div>
      </form>
    </Layout>
  )
}

export function CadastroPage() {
  const { signUpWithEmail, resendConfirmation } = useAuthContext()
  const nav = useNavigate()
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [aguardando, setAguardando] = useState<string | null>(null)
  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    setErro(null); setCarregando(true)
    try {
      const { data, error } = await signUpWithEmail(email.trim(), senha, nome.trim())
      if (error) setErro(traduzir(error.message))
      // e-mail que já tem conta: o servidor responde "ok" mas não manda nada
      else if (data.user && (data.user.identities?.length ?? 0) === 0) setErro('Esse e-mail já tem conta, talvez pelo Google. Entre com o Google ou use "Esqueci a senha" para criar uma senha.')
      else if (data.session) nav('/', { replace: true })
      else setAguardando(email.trim())
    } catch (e: any) { setErro(traduzir(e?.message || 'Falha de conexão')) }
    setCarregando(false)
  }

  if (aguardando) return <AguardandoConfirmacao email={aguardando} reenviar={() => resendConfirmation(aguardando)} trocar={() => { setAguardando(null); setSenha('') }} />

  return (
    <Layout titulo="Criar conta" sub="Leva menos de um minuto.">
      <form onSubmit={enviar}>
        <label className="field"><span>Nome</span><input className="input" required value={nome} onChange={x => setNome(x.target.value)} autoComplete="name" /></label>
        <label className="field"><span>E-mail</span><input className="input" type="email" required value={email} onChange={x => setEmail(x.target.value)} autoComplete="email" /></label>
        <label className="field"><span>Senha</span><input className="input" type="password" required minLength={8} value={senha} onChange={x => setSenha(x.target.value)} autoComplete="new-password" /><small className="muted">Pelo menos 8 caracteres.</small></label>
        {erro && <div className="alert alert-err mb-16">{erro}</div>}
        <button className="btn btn-primary btn-block btn-lg" disabled={carregando || !configurado}>{carregando ? 'Criando…' : 'Criar conta'}</button>
        <BotaoGoogle />
        <div className="mt-16 small" style={{ textAlign: 'center' }}>Já tem conta? <Link className="link" to="/login">Entrar</Link></div>
      </form>
    </Layout>
  )
}

function AguardandoConfirmacao({ email, reenviar, trocar }: { email: string; reenviar: () => Promise<{ error: any }>; trocar: () => void }) {
  const e = useEnvio()
  const espera = useEspera(60)
  useEffect(() => { espera.comecar() }, []) // o primeiro e-mail acabou de sair
  return (
    <Layout titulo="Confirme seu e-mail" sub="Falta só um passo para usar sua conta.">
      <div className="alert alert-gold mb-16">
        Mandamos um link para <b>{email}</b>. Abra o e-mail e toque em confirmar. Ele pode levar alguns minutos e às vezes cai no spam ou em promoções.
      </div>
      {e.ok && <div className="alert alert-ok mb-16">{e.ok}</div>}
      {e.erro && <div className="alert alert-err mb-16">{e.erro}</div>}
      <button className="btn btn-outline btn-block" disabled={espera.falta > 0 || e.carregando} onClick={() => { e.rodar(reenviar, 'Mandamos outro link.'); espera.comecar() }}>
        {espera.falta > 0 ? `Reenviar em ${espera.falta}s` : 'Reenviar e-mail'}
      </button>
      <Link className="btn btn-primary btn-block btn-lg mt-12" to="/login">Já confirmei, entrar</Link>
      <div className="mt-16 small" style={{ textAlign: 'center' }}><button type="button" className="link" onClick={trocar}>Usar outro e-mail</button></div>
    </Layout>
  )
}

/** Volta do Google e do link de confirmação: espera a sessão e leva para o início. */
export function AuthCallbackPage() {
  const { user, loading } = useAuthContext()
  const nav = useNavigate()
  const toast = useToast()
  const [erro] = useState(() => {
    const p = new URLSearchParams(window.location.hash.slice(1) || window.location.search)
    const q = new URLSearchParams(window.location.search)
    const d = p.get('error_description') || q.get('error_description')
    return d ? d.replace(/\+/g, ' ') : null
  })
  const [demorou, setDemorou] = useState(false)
  useEffect(() => {
    if (user) { toast('Você entrou na sua conta.'); nav('/', { replace: true }) }
  }, [user, nav, toast])
  useEffect(() => { const t = window.setTimeout(() => setDemorou(true), 8000); return () => window.clearTimeout(t) }, [])

  if (erro || (demorou && !user && !loading)) {
    return (
      <Layout titulo="Não deu para entrar" sub="O login não terminou.">
        <div className="alert alert-err mb-16">{erro && /expired|invalid/i.test(erro) ? 'Esse link já foi usado ou venceu. Peça um novo.' : erro || 'Não recebi a sessão de volta. Tente de novo.'}</div>
        <Link className="btn btn-primary btn-block btn-lg" to="/login">Voltar para o login</Link>
      </Layout>
    )
  }
  return <Layout titulo="Entrando…"><Loading text="Concluindo o login…" /></Layout>
}

export function EsqueciSenhaPage() {
  const { sendPasswordReset } = useAuthContext()
  const [email, setEmail] = useState('')
  const e = useEnvio()
  return (
    <Layout titulo="Recuperar senha" sub="Enviamos um link para você criar uma senha nova.">
      <form onSubmit={ev => { ev.preventDefault(); e.rodar(() => sendPasswordReset(email), 'Se o e-mail tiver conta, o link chega em alguns minutos.') }}>
        <label className="field"><span>E-mail</span><input className="input" type="email" required value={email} onChange={x => setEmail(x.target.value)} /></label>
        {e.erro && <div className="alert alert-err mb-16">{e.erro}</div>}
        {e.ok && <div className="alert alert-ok mb-16">{e.ok}</div>}
        <button className="btn btn-primary btn-block btn-lg" disabled={e.carregando || !configurado}>Enviar link</button>
        <div className="mt-16 small" style={{ textAlign: 'center' }}><Link className="link" to="/login">Voltar para o login</Link></div>
      </form>
    </Layout>
  )
}

export function NovaSenhaPage() {
  const { updatePassword } = useAuthContext()
  const nav = useNavigate()
  const [senha, setSenha] = useState('')
  const e = useEnvio()
  return (
    <Layout titulo="Nova senha">
      <form onSubmit={ev => { ev.preventDefault(); e.rodar(() => updatePassword(senha), 'Senha alterada.', () => setTimeout(() => nav('/'), 1200)) }}>
        <label className="field"><span>Nova senha</span><input className="input" type="password" required minLength={8} value={senha} onChange={x => setSenha(x.target.value)} autoComplete="new-password" /></label>
        {e.erro && <div className="alert alert-err mb-16">{e.erro}</div>}
        {e.ok && <div className="alert alert-ok mb-16">{e.ok}</div>}
        <button className="btn btn-primary btn-block btn-lg" disabled={e.carregando || !configurado}>Salvar senha</button>
      </form>
    </Layout>
  )
}
