import { FormEvent, ReactNode, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuthContext } from '@/contexts/AuthContext'
import { SELO } from '@/ui/kit'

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
  if (/fetch|network/i.test(m)) return 'Não consegui falar com o servidor de login.'
  return m
}

export function LoginPage() {
  const { signInWithEmail, signInWithGoogle } = useAuthContext()
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const e = useEnvio()
  const enviar = (ev: FormEvent) => { ev.preventDefault(); e.rodar(() => signInWithEmail(email, senha), undefined, () => nav('/')) }
  return (
    <Layout titulo="Entrar" sub="Bom te ver de volta.">
      <form onSubmit={enviar}>
        <label className="field"><span>E-mail</span><input className="input" type="email" required value={email} onChange={x => setEmail(x.target.value)} autoComplete="email" /></label>
        <label className="field"><span>Senha</span><input className="input" type="password" required value={senha} onChange={x => setSenha(x.target.value)} autoComplete="current-password" /></label>
        {e.erro && <div className="alert alert-err mb-16">{e.erro}</div>}
        <button className="btn btn-primary btn-block btn-lg" disabled={e.carregando || !configurado}>{e.carregando ? 'Entrando…' : 'Entrar'}</button>
        <button type="button" className="btn btn-outline btn-block mt-12" disabled={!configurado} onClick={() => signInWithGoogle()}>Entrar com Google</button>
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
  const { signUpWithEmail } = useAuthContext()
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const e = useEnvio()
  const enviar = (ev: FormEvent) => { ev.preventDefault(); e.rodar(() => signUpWithEmail(email, senha, nome), 'Conta criada. Confira seu e-mail para confirmar o cadastro.') }
  return (
    <Layout titulo="Criar conta" sub="Leva menos de um minuto.">
      <form onSubmit={enviar}>
        <label className="field"><span>Nome</span><input className="input" required value={nome} onChange={x => setNome(x.target.value)} autoComplete="name" /></label>
        <label className="field"><span>E-mail</span><input className="input" type="email" required value={email} onChange={x => setEmail(x.target.value)} autoComplete="email" /></label>
        <label className="field"><span>Senha</span><input className="input" type="password" required minLength={8} value={senha} onChange={x => setSenha(x.target.value)} autoComplete="new-password" /><small className="muted">Pelo menos 8 caracteres.</small></label>
        {e.erro && <div className="alert alert-err mb-16">{e.erro}</div>}
        {e.ok && <div className="alert alert-ok mb-16">{e.ok}</div>}
        <button className="btn btn-primary btn-block btn-lg" disabled={e.carregando || !configurado}>Criar conta</button>
        <div className="mt-16 small" style={{ textAlign: 'center' }}>Já tem conta? <Link className="link" to="/login">Entrar</Link></div>
      </form>
    </Layout>
  )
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
