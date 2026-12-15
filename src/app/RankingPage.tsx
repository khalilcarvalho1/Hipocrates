import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePageTitle } from '@/ui/Shell'
import { Sheet } from '@/ui/Tela'
import { Empty, Loading, Toggle, fmt, useIndex, useToast } from '@/ui/kit'
import { Icon } from '@/ui/Icon'
import { useAuthContext } from '@/contexts/AuthContext'
import { Criterio, LinhaRanking, MIN_ACERTO, PerfilRanking, Periodo, lerPerfil, lerRanking, salvarPerfil } from '@/lib/ranking'

const PERIODOS: { v: Periodo; l: string }[] = [
  { v: 'semana', l: 'Semana' }, { v: 'mes', l: 'Mês' }, { v: 'ano', l: 'Ano' }, { v: 'sempre', l: 'Sempre' },
]

export default function RankingPage() {
  usePageTitle('Ranking', 'Quem mais resolve e quem mais acerta')
  const { user } = useAuthContext()
  const { idx } = useIndex()
  const navigate = useNavigate()
  const toast = useToast()
  const [perfil, setPerfil] = useState<PerfilRanking | null | undefined>(undefined)
  const [semBanco, setSemBanco] = useState(false)
  const [editar, setEditar] = useState(false)
  const [periodo, setPeriodo] = useState<Periodo>('semana')
  const [criterio, setCriterio] = useState<Criterio>('questoes')
  const [area, setArea] = useState<string>('')
  const [linhas, setLinhas] = useState<LinhaRanking[] | null>(null)

  useEffect(() => {
    if (!user) return
    lerPerfil(user.id).then(p => setPerfil(p)).catch(() => { setSemBanco(true); setPerfil(null) })
  }, [user])

  useEffect(() => {
    if (!user || semBanco) return
    let vivo = true
    setLinhas(null)
    lerRanking(periodo, criterio, area || null).then(l => vivo && setLinhas(l)).catch(() => vivo && setSemBanco(true))
    return () => { vivo = false }
  }, [user, semBanco, periodo, criterio, area, perfil])

  if (!user) return <div className="page"><Empty title="Entre para ver o ranking" text="O ranking compara quem tem conta. Suas respostas entram com o apelido que você escolher." action={<button className="btn btn-primary" onClick={() => navigate('/login')}>Entrar</button>} /></div>
  if (perfil === undefined) return <div className="page"><Loading /></div>
  if (semBanco) return <div className="page"><Empty title="O ranking ainda não está ligado" text="Tente de novo daqui a pouco." /></div>

  const areas = idx ? idx.roots.map(i => idx.subjects[i].label) : []
  const minha = linhas?.find(l => l.sou_eu)

  return (
    <div className="page ranking">
      {!perfil ? (
        <div className="card card-pad mb-16">
          <h3 className="h2 mb-8" style={{ fontSize: 17 }}>Escolha um apelido</h3>
          <p className="muted mb-12">É assim que os outros vão ver você no ranking. Seu nome e seu e-mail não aparecem.</p>
          <FormApelido inicial={{ apelido: '', participa: true }} onSalvo={p => { setPerfil(p); toast('Pronto, você está no ranking') }} userId={user.id} />
        </div>
      ) : (
        <button className="card card-pad mb-16 rk-eu" onClick={() => setEditar(true)}>
          <span>
            <small>{perfil.participa ? 'Você aparece como' : 'Você está fora do ranking'}</small>
            <b>{perfil.apelido}</b>
          </span>
          <Icon name="edit" size={18} />
        </button>
      )}

      <div className="rk-filtros mb-12">
        <div className="seg seg-sm" role="tablist" aria-label="Período">
          {PERIODOS.map(p => <button key={p.v} className={periodo === p.v ? 'on' : ''} onClick={() => setPeriodo(p.v)}>{p.l}</button>)}
        </div>
        <div className="rk-linha">
          <div className="seg seg-sm" role="tablist" aria-label="Critério">
            <button className={criterio === 'questoes' ? 'on' : ''} onClick={() => setCriterio('questoes')}>Questões</button>
            <button className={criterio === 'acerto' ? 'on' : ''} onClick={() => setCriterio('acerto')}>Acerto</button>
          </div>
          <select className="select rk-area" value={area} onChange={e => setArea(e.target.value)} aria-label="Grande área">
            <option value="">Geral</option>
            {areas.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
      </div>

      {criterio === 'acerto' && <p className="muted mb-12 rk-nota">No acerto, só entra quem fez pelo menos {MIN_ACERTO} questões no período.</p>}

      {linhas === null ? <Loading /> : linhas.length === 0 ? (
        <Empty title="Ninguém por aqui ainda" text="Resolva questões com a conta e o seu nome aparece aqui." />
      ) : (
        <div className="card rk-lista">
          {linhas.map(l => (
            <div key={`${l.posicao}-${l.apelido}`} className={`rk-row${l.sou_eu ? ' eu' : ''}${l.posicao <= 3 ? ' top' : ''}`}>
              <span className="rk-pos">{l.posicao}º</span>
              <span className="rk-nome">{l.apelido}{l.sou_eu && <small> · você</small>}</span>
              <span className="rk-val">
                {criterio === 'questoes'
                  ? <><b>{fmt(l.questoes)}</b><small>{Math.round(l.acerto)}% de acerto</small></>
                  : <><b>{Math.round(l.acerto)}%</b><small>{fmt(l.questoes)} questões</small></>}
              </span>
            </div>
          ))}
        </div>
      )}
      {perfil && !perfil.participa && <p className="muted mt-12 rk-nota">Enquanto estiver fora, você vê o ranking mas não aparece nele.</p>}
      {perfil?.participa && linhas && !minha && criterio === 'acerto' && <p className="muted mt-12 rk-nota">Você aparece no acerto quando chegar a {MIN_ACERTO} questões no período.</p>}

      {editar && perfil && (
        <Sheet title="Seu perfil no ranking" onClose={() => setEditar(false)}>
          <FormApelido inicial={perfil} userId={user.id} onSalvo={p => { setPerfil(p); setEditar(false); toast('Salvo') }} />
        </Sheet>
      )}
    </div>
  )
}

function FormApelido({ inicial, userId, onSalvo }: { inicial: PerfilRanking; userId: string; onSalvo: (p: PerfilRanking) => void }) {
  const [apelido, setApelido] = useState(inicial.apelido)
  const [participa, setParticipa] = useState(inicial.participa)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const valido = apelido.trim().length >= 3 && apelido.trim().length <= 24
  const salvar = async () => {
    if (!valido) { setErro('O apelido precisa ter de 3 a 24 letras.'); return }
    setSalvando(true); setErro(null)
    const p = { apelido: apelido.trim(), participa }
    const e = await salvarPerfil(userId, p)
    setSalvando(false)
    if (e) setErro(e); else onSalvo(p)
  }
  return (
    <div>
      <div className="field">
        <label htmlFor="rk-apelido">Apelido</label>
        <input id="rk-apelido" className="input" value={apelido} maxLength={24} onChange={e => setApelido(e.target.value)} placeholder="Ex.: Doutora R1" enterKeyHint="done" />
        {erro && <span className="hint" style={{ color: 'var(--danger, #e5484d)' }}>{erro}</span>}
      </div>
      <div className="rk-toggle mb-16">
        <span><b>Aparecer no ranking</b><small>Se desligar, você continua vendo, mas some da lista.</small></span>
        <Toggle on={participa} onChange={setParticipa} label="Aparecer no ranking" />
      </div>
      <button className="btn btn-primary" style={{ width: '100%' }} disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar'}</button>
    </div>
  )
}
