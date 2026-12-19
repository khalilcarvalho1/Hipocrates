import { Link, useNavigate } from 'react-router-dom'
import { useToast } from '@/ui/kit'
import { montarTreino } from '@/lib/treino'
import { useMemo } from 'react'
import { Icon } from '@/ui/Icon'
import { SELO, Stepper, fmt, nomeDoAluno, pct, useIndex } from '@/ui/kit'
import { usePageTitle } from '@/ui/Shell'
import { errosParaRevisar, hoje, questoesHoje, sequencia, useStore } from '@/lib/store'
import { useAuthContext } from '@/contexts/AuthContext'
import { useBaseFlashcards } from '@/lib/flashcards'
import { statsLista } from './ListasPage'

export function InicioPage() {
  usePageTitle('Início')
  const { data, setPrefs, criarLista } = useStore()
  const toast = useToast()
  const { idx } = useIndex()
  const { user, profile } = useAuthContext()
  const base = useBaseFlashcards()
  const navigate = useNavigate()
  const nome = user ? nomeDoAluno(user, profile) : ''

  const feitas = questoesHoje(data)
  const meta = data.prefs.metaDiaria
  const seq = sequencia(data)
  const erros = errosParaRevisar(data).length
  const h = hoje()
  const fcHoje = [...data.flashcards.map(f => f.id), ...base.map(b => b.id)].filter(id => !data.srs[id] || data.srs[id].due_date <= h).length
  const recentes = data.listas.slice(0, 4)
  const certasTotal = data.tentativas.filter(t => t.ok).length

  // treino do dia: reabre o de hoje se já existe, senão monta um novo
  const nomeTreino = `Treino do dia · ${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
  const treinoHoje = data.listas.find(l => l.nome === nomeTreino)
  const abrirTreino = () => {
    if (treinoHoje) { navigate(`/listas/${treinoHoje.id}`); return }
    if (!idx) return
    const t = montarTreino(idx, data)
    if (!t.ids.length) { toast('Não achei questões novas para o treino'); return }
    const l = criarLista({ nome: nomeTreino, pasta: null, questoes: t.ids, tipo: 'lista' })
    navigate(`/listas/${l.id}`)
  }

  const emAndamento = useMemo(() => data.listas.find(l => {
    const s = statsLista(data, l)
    return s.status.startsWith('Em')
  }), [data])

  return (
    <div className="page">
      <section className="hero mb-24">
        <div>
          <div className="eyebrow" style={{ color: '#e6c57d' }}>{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          <h1 className="mt-8">{nome ? `Olá, ${nome}` : 'Bem-vindo ao Hipócrates'}</h1>
          <p>{idx ? `${fmt(idx.todas.length)} questões para você treinar para a residência.` : 'Seu banco de questões para a residência.'}</p>
          <div className="row wrap mt-16">
            <button className="btn btn-primary btn-lg" onClick={() => navigate('/questoes')}><Icon name="questoes" size={18} />Resolver questões</button>
            {emAndamento && <button className="btn btn-outline" onClick={() => navigate(emAndamento.tipo === 'simulado' ? `/simulados/${emAndamento.id}` : `/listas/${emAndamento.id}`)}><Icon name="play" size={16} />Continuar “{emAndamento.nome.slice(0, 28)}”</button>}
          </div>
        </div>
        <img src={SELO} alt="" />
      </section>

      <button className="evo-cta mb-24" onClick={abrirTreino} disabled={!idx}>
        <span className="evo-cta-ico"><Icon name="bolt" size={22} /></span>
        <span style={{ flex: 1, textAlign: 'left' }}>
          <b>{treinoHoje ? 'Continuar o treino do dia' : 'Treino do dia'}</b>
          <small>{treinoHoje ? `${treinoHoje.questoes.length} questões montadas hoje` : `${meta} questões: erros que voltaram hoje, seus temas mais fracos e o que mais cai${(data.prefs.provasAlvo || []).length ? ' nas suas provas-alvo' : ''}`}</small>
        </span>
        <Icon name="arrowR" size={20} />
      </button>

      <div className="grid mb-24" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <div className="card card-pad">
          <div className="row between"><div className="eyebrow">Meta de hoje</div><Icon name="target" size={18} /></div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>{feitas}<span className="muted" style={{ fontSize: 16 }}> / {meta} questões</span></div>
          <div className="progress mt-8"><div style={{ width: `${Math.min(100, pct(feitas, meta))}%` }} /></div>
          <div className="row between mt-12 small"><span className="muted">Mudar meta</span><Stepper value={meta} onChange={n => setPrefs({ metaDiaria: n })} min={5} max={300} step={5} /></div>
        </div>
        <div className="card card-pad">
          <div className="row between"><div className="eyebrow">Sequência</div><Icon name="flame" size={18} /></div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>{seq} {seq === 1 ? 'dia' : 'dias'}</div>
          <p className="muted small mt-8">{seq ? 'Estude hoje para manter a sequência.' : 'Responda uma questão hoje para começar.'}</p>
        </div>
        <Link to="/caderno-de-erros" className="card card-pad" style={{ display: 'block' }}>
          <div className="row between"><div className="eyebrow">Caderno de erros</div><Icon name="caderno" size={18} /></div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>{erros}</div>
          <p className="muted small mt-8">{erros ? 'questões voltam para revisão hoje' : 'nada para revisar hoje'}</p>
        </Link>
        <Link to="/flashcards" className="card card-pad" style={{ display: 'block' }}>
          <div className="row between"><div className="eyebrow">Flashcards</div><Icon name="flashcards" size={18} /></div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>{fcHoje}</div>
          <p className="muted small mt-8">{fcHoje ? 'para revisar hoje' : 'tudo revisado'}</p>
        </Link>
      </div>

      <h2 className="h2 mb-16">Atalhos</h2>
      <div className="quick mb-24">
        <Link className="card" to="/questoes"><span className="ico"><Icon name="filter" size={20} /></span><b>Filtrar questões</b><span>Por assunto, instituição, ano e região</span></Link>
        <Link className="card" to="/listas?aba=provas"><span className="ico"><Icon name="book" size={20} /></span><b>Provas na íntegra</b><span>Resolva uma prova inteira</span></Link>
        <Link className="card" to="/listas"><span className="ico"><Icon name="simulado" size={20} /></span><b>Listas e simulados</b><span>{data.listas.length ? `${data.listas.length} criados por você` : 'Crie a partir do filtro'}</span></Link>
        <Link className="card" to="/prova-alvo"><span className="ico"><Icon name="target" size={20} /></span><b>Prova-alvo</b><span>{(data.prefs.provasAlvo || []).length ? (data.prefs.provasAlvo || []).slice(0, 3).join(', ') : 'O que mais cai na prova que você vai fazer'}</span></Link>
        <Link className="card" to="/favoritas"><span className="ico"><Icon name="star" size={20} /></span><b>Favoritas e anotações</b><span>{Object.keys(data.favoritas || {}).length} favoritas · {Object.keys(data.anotacoes || {}).length} anotadas</span></Link>
        <Link className="card" to="/desempenho"><span className="ico"><Icon name="desempenho" size={20} /></span><b>Meu desempenho</b><span>{data.tentativas.length ? `${pct(certasTotal, data.tentativas.length)}% de acerto geral` : 'Acerto por área e evolução'}</span></Link>
      </div>

      {recentes.length > 0 && (<>
        <div className="row between mb-16"><h2 className="h2">Suas listas recentes</h2><Link className="link small" to="/listas">Ver todas</Link></div>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
          {recentes.map(l => {
            const s = statsLista(data, l)
            return (
              <Link key={l.id} to={l.tipo === 'simulado' ? `/simulados/${l.id}` : `/listas/${l.id}`} className="card card-pad" style={{ display: 'block' }}>
                <div className="row" style={{ gap: 8 }}><Icon name={l.tipo === 'simulado' ? 'simulado' : 'listas'} size={18} /><b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.nome}</b></div>
                <div className="muted small mt-8">{s.status} · {s.respondidas}/{l.questoes.length} respondidas</div>
                <div className="progress mt-8"><div style={{ width: `${pct(s.respondidas, l.questoes.length)}%` }} /></div>
              </Link>
            )
          })}
        </div>
      </>)}
    </div>
  )
}
