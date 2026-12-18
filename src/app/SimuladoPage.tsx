import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '@/ui/Icon'
import { Empty, Loading, Modal, fmt, pct, useIndex, useToast } from '@/ui/kit'
import { usePageTitle } from '@/ui/Shell'
import { Lista, useStore } from '@/lib/store'
import { QIndex, Question, getQuestions } from '@/lib/qindex'
import { EstadoQ, QuestionCard } from './QuestionCard'
import { BarraQuestao, useCelular, useModoQuestao } from '@/ui/Foco'
import { Sheet } from '@/ui/Tela'

export function SimuladoPage() {
  const { id } = useParams()
  const { data } = useStore()
  const { idx } = useIndex()
  const l = data.listas.find(x => x.id === id)
  usePageTitle(l?.nome || 'Simulado', 'Simulado')
  const [qs, setQs] = useState<Map<string, Question> | null>(null)
  useEffect(() => { if (idx && l) getQuestions(idx, l.questoes).then(setQs) }, [idx, l?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!l) return <div className="page"><Empty title="Simulado não encontrado" action={<Link className="btn btn-primary" to="/listas">Ver minhas listas</Link>} /></div>
  if (!idx || !qs) return <div className="page"><Loading text="Preparando o simulado…" /></div>
  const ex = data.simulados[l.id]
  if (!ex) return <Intro idx={idx} l={l} />
  if (!ex.finalizadoEm) return <Prova idx={idx} l={l} qs={qs} />
  return <Resultado idx={idx} l={l} qs={qs} />
}

function porEspecialidade(idx: QIndex, ids: string[]) {
  const m = new Map<string, string[]>()
  for (const id of ids) { const r = idx.byId.get(id); if (!r) continue; const a = idx.areaOf(r); const k = a.esp; if (!m.has(k)) m.set(k, []); m.get(k)!.push(id) }
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length)
}

function Intro({ idx, l }: { idx: QIndex; l: Lista }) {
  const { iniciarSimulado } = useStore()
  const grupos = porEspecialidade(idx, l.questoes)
  return (
    <div className="page page-narrow">
      <div className="band mb-24">
        <div className="eyebrow" style={{ color: '#e6c57d' }}>Simulado</div>
        <h1 className="h1" style={{ color: '#fff', marginTop: 4 }}>{l.nome}</h1>
        <div className="row wrap mt-12" style={{ gap: 18 }}>
          <span><strong>{l.questoes.length}</strong> questões</span>
          <span><strong>{l.tempoMin}</strong> minutos</span>
          <span><strong>{((l.tempoMin || 0) / l.questoes.length).toFixed(1).replace('.', ',')}</strong> min por questão</span>
        </div>
      </div>
      <div className="card card-pad mb-16">
        <h3 className="h2 mb-16">Como funciona</h3>
        <ul className="muted" style={{ lineHeight: 1.9, paddingLeft: 18 }}>
          <li>O relógio corre desde o início. Quando o tempo acaba, o simulado é entregue com o que estiver marcado.</li>
          <li>Você pode marcar, trocar e deixar questões para depois. A correção só aparece no final.</li>
          <li>Se sair da página, o simulado continua de onde parou.</li>
          <li>No resultado, você escolhe quais erradas guardar no caderno de erros.</li>
        </ul>
      </div>
      <div className="card card-pad mb-24">
        <h3 className="h2 mb-16">Questões por especialidade</h3>
        {grupos.map(([esp, ids]) => (
          <div key={esp} className="bar-row">
            <span>{esp}</span>
            <div className="bar-track"><div className="bar-gold" style={{ width: `${pct(ids.length, l.questoes.length)}%` }} /></div>
            <span className="muted small" style={{ textAlign: 'right' }}>{ids.length}</span>
          </div>
        ))}
      </div>
      <div className="row between">
        <Link className="btn btn-ghost" to="/listas"><Icon name="chevronL" size={16} />Voltar</Link>
        <button className="btn btn-primary btn-lg" onClick={() => iniciarSimulado(l.id)}><Icon name="play" size={18} />Iniciar simulado</button>
      </div>
    </div>
  )
}

function relogio(s: number) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60
  const z = (n: number) => String(n).padStart(2, '0')
  return `${h ? `${h}:` : ''}${z(m)}:${z(x)}`
}

function Prova({ idx, l, qs }: { idx: QIndex; l: Lista; qs: Map<string, Question> }) {
  const { data, salvarSimulado, finalizarSimulado } = useStore()
  const ex = data.simulados[l.id]
  const [atual, setAtual] = useState(ex.atual || 0)
  const [resp, setResp] = useState<Record<string, string>>(ex.respostas)
  const [seg, setSeg] = useState(ex.segundosRestantes)
  const [confirmar, setConfirmar] = useState(false)
  const toast = useToast()
  const segRef = useRef(seg)
  segRef.current = seg

  const gabarito = useMemo(() => Object.fromEntries([...qs.values()].map(q => [q.id, q.correct_key])), [qs])
  const finalizar = () => { salvarSimulado(l.id, { respostas: resp, segundosRestantes: segRef.current }); finalizarSimulado(l.id, gabarito); toast('Simulado entregue') }

  useEffect(() => {
    const t = setInterval(() => setSeg(s => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => { if (seg % 5 === 0) salvarSimulado(l.id, { segundosRestantes: seg }) }, [seg]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { salvarSimulado(l.id, { respostas: resp, atual }) }, [resp, atual]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (seg === 0) finalizar() }, [seg]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select') || document.querySelector('.modal')) return
      if (e.key === 'ArrowRight') setAtual(a => Math.min(l.questoes.length - 1, a + 1))
      else if (e.key === 'ArrowLeft') setAtual(a => Math.max(0, a - 1))
      else {
        const k = e.key.toLowerCase()
        const key = /^[1-5]$/.test(k) ? 'abcde'[+k - 1] : /^[a-e]$/.test(k) ? k : null
        const qid = l.questoes[atual]
        if (key && qs.get(qid)?.alternatives.some(a => a.key === key)) setResp(r => ({ ...r, [qid]: key }))
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [atual, l.questoes, qs])

  const qid = l.questoes[atual]
  const q = qs.get(qid)
  const respondidas = l.questoes.filter(x => resp[x]).length
  const est: EstadoQ = { sel: resp[qid], resp: resp[qid] }
  const celular = useCelular()
  useModoQuestao(celular)
  const navigate = useNavigate()
  const [mapa, setMapa] = useState(false)
  const ir = (i: number) => { setAtual(i); document.querySelector('.main')?.scrollTo(0, 0) }

  if (celular) {
    const ultima = atual >= l.questoes.length - 1
    return (
      <div className="page qfoco">
        <BarraQuestao titulo={`Questão ${atual + 1}`} sub={`de ${l.questoes.length} · ${respondidas} marcadas`} onVoltar={() => navigate('/listas')} onMapa={() => setMapa(true)}
          direita={<span className={`clock clock-sm${seg < 300 ? ' low' : ''}`}>{relogio(seg)}</span>} />
        {q ? (
          <QuestionCard
            idx={idx} q={q} num={atual + 1} origem="simulado" refId={l.id} modoProva ferramentasNaBarra
            estado={est} setEstado={e => setResp(r => { const n = { ...r }; if (e.resp) n[qid] = e.resp; else delete n[qid]; return n })}
          />
        ) : <div className="alert alert-err">Esta questão não está mais no banco.</div>}
        {resp[qid] && <div style={{ textAlign: 'center' }}><button className="link small" onClick={() => setResp(r => { const n = { ...r }; delete n[qid]; return n })}>Limpar marcação</button></div>}
        <div className="qnav">
          <button className="qnav-seta" disabled={atual === 0} onClick={() => ir(atual - 1)} aria-label="Questão anterior"><Icon name="chevronL" size={22} /></button>
          <button className="qnav-pos" onClick={() => setMapa(true)}>{atual + 1} de {l.questoes.length}</button>
          {ultima
            ? <button className="btn btn-primary qnav-main" onClick={() => setConfirmar(true)}>Finalizar</button>
            : <button className="btn btn-primary qnav-main" onClick={() => ir(atual + 1)}>Próxima</button>}
          <button className="qnav-seta" disabled={ultima} onClick={() => ir(atual + 1)} aria-label="Próxima questão"><Icon name="chevronR" size={22} /></button>
        </div>
        {mapa && (
          <Sheet title={`${l.questoes.length} questões`} onClose={() => setMapa(false)} footer={<button className="btn btn-gold-outline btn-block" onClick={() => { setMapa(false); setConfirmar(true) }}>Finalizar simulado</button>}>
            <div className="progress mb-16" style={{ margin: '0 10px 14px' }}><div style={{ width: `${pct(respondidas, l.questoes.length)}%` }} /></div>
            <div className="sim-grid" style={{ padding: '0 10px 8px' }}>
              {l.questoes.map((x, i) => (
                <button key={x} className={`${resp[x] ? 'answered' : ''}${i === atual ? ' current' : ''}`} onClick={() => { setMapa(false); ir(i) }}>{i + 1}</button>
              ))}
            </div>
          </Sheet>
        )}
        {confirmar && (
          <Modal title="Entregar o simulado?" onClose={() => setConfirmar(false)} footer={<>
            <button className="btn btn-ghost" onClick={() => setConfirmar(false)}>Continuar fazendo</button>
            <button className="btn btn-primary" onClick={finalizar}>Entregar</button>
          </>}>
            <p>Você marcou {respondidas} de {l.questoes.length} questões{l.questoes.length - respondidas ? `, e ${l.questoes.length - respondidas} ficam em branco` : ''}. Depois de entregar não dá para mudar as respostas.</p>
          </Modal>
        )}
      </div>
    )
  }

  return (
    <div className="page">
      <div className="sim-layout">
        <div>
          <div className="row between mb-16">
            <span className="eyebrow">Questão {atual + 1} de {l.questoes.length}</span>
            <span className="muted small">{respondidas} marcadas</span>
          </div>
          {q ? (
            <QuestionCard
              idx={idx} q={q} num={atual + 1} origem="simulado" refId={l.id} modoProva
              estado={est} setEstado={e => setResp(r => { const n = { ...r }; if (e.resp) n[qid] = e.resp; else delete n[qid]; return n })}
            />
          ) : <div className="alert alert-err">Esta questão não está mais no banco.</div>}
          <div className="row between">
            <button className="btn btn-outline" disabled={atual === 0} onClick={() => setAtual(a => a - 1)}><Icon name="chevronL" size={16} />Anterior</button>
            {resp[qid] && <button className="link small" onClick={() => setResp(r => { const n = { ...r }; delete n[qid]; return n })}>Limpar marcação</button>}
            {atual < l.questoes.length - 1
              ? <button className="btn btn-primary" onClick={() => setAtual(a => a + 1)}>Próxima<Icon name="chevronR" size={16} /></button>
              : <button className="btn btn-primary" onClick={() => setConfirmar(true)}>Finalizar</button>}
          </div>
        </div>
        <aside className="card card-pad" style={{ position: 'sticky', top: 'calc(var(--topbar-h) + 16px)' }}>
          <div className="eyebrow">Tempo restante</div>
          <div className={`clock${seg < 300 ? ' low' : ''}`}>{relogio(seg)}</div>
          <div className="progress mt-8 mb-16"><div style={{ width: `${pct(respondidas, l.questoes.length)}%` }} /></div>
          <div className="sim-grid">
            {l.questoes.map((x, i) => (
              <button key={x} className={`${resp[x] ? 'answered' : ''}${i === atual ? ' current' : ''}`} onClick={() => setAtual(i)}>{i + 1}</button>
            ))}
          </div>
          <button className="btn btn-gold-outline btn-block mt-16" onClick={() => setConfirmar(true)}>Finalizar simulado</button>
        </aside>
      </div>
      {confirmar && (
        <Modal title="Entregar o simulado?" onClose={() => setConfirmar(false)} footer={<>
          <button className="btn btn-ghost" onClick={() => setConfirmar(false)}>Continuar fazendo</button>
          <button className="btn btn-primary" onClick={finalizar}>Entregar</button>
        </>}>
          <p>Você marcou {respondidas} de {l.questoes.length} questões{l.questoes.length - respondidas ? `, e ${l.questoes.length - respondidas} ficam em branco` : ''}. Depois de entregar não dá para mudar as respostas.</p>
        </Modal>
      )}
    </div>
  )
}

function Resultado({ idx, l, qs }: { idx: QIndex; l: Lista; qs: Map<string, Question> }) {
  const { data, reiniciarSimulado, criarLista, adicionarAoCaderno } = useStore()
  const navigate = useNavigate()
  const toast = useToast()
  const ex = data.simulados[l.id]
  const [revisar, setRevisar] = useState<number | null>(null)
  const anul = (id: string) => qs.has(id) && !qs.get(id)?.correct_key
  const validas = l.questoes.filter(id => !anul(id))
  const anuladas = l.questoes.length - validas.length
  const ok = (id: string) => !!ex.respostas[id] && ex.respostas[id] === qs.get(id)?.correct_key
  const certas = validas.filter(ok).length
  const branco = validas.filter(id => !ex.respostas[id]).length
  const erradas = validas.length - certas - branco
  const usado = (l.tempoMin || 0) * 60 - ex.segundosRestantes
  const grupos = porEspecialidade(idx, validas)
  const erradasIds = validas.filter(id => !ok(id))

  if (revisar !== null) {
    const qid = l.questoes[revisar]
    const q = qs.get(qid)
    return (
      <div className="page">
        <div className="row between mb-16">
          <button className="link row" style={{ gap: 6 }} onClick={() => setRevisar(null)}><Icon name="chevronL" size={16} />Resultado</button>
          <span className="eyebrow">Revisão · questão {revisar + 1} de {l.questoes.length}</span>
        </div>
        {q && <QuestionCard idx={idx} q={q} num={revisar + 1} origem="simulado" refId={l.id} estado={{ sel: ex.respostas[qid] || '-', resp: ex.respostas[qid] || '-', sol: true }} setEstado={() => {}} />}
        {!ex.respostas[qid] && <div className="alert mb-16">Você deixou esta questão em branco.</div>}
        <div className="row between">
          <button className="btn btn-outline" disabled={revisar === 0} onClick={() => setRevisar(revisar - 1)}><Icon name="chevronL" size={16} />Anterior</button>
          <button className="btn btn-primary" disabled={revisar >= l.questoes.length - 1} onClick={() => setRevisar(revisar + 1)}>Próxima<Icon name="chevronR" size={16} /></button>
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="band mb-24">
        <div className="row between wrap">
          <div>
            <div className="eyebrow" style={{ color: '#e6c57d' }}>Resultado do simulado</div>
            <h1 className="h1" style={{ color: '#fff', marginTop: 4 }}>{l.nome}</h1>
            <div className="mt-8" style={{ color: '#b8c0d4' }}>Tempo usado: {relogio(Math.max(0, usado))} de {l.tempoMin} min</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 46, fontWeight: 800, color: '#e6c57d', lineHeight: 1 }}>{pct(certas, validas.length)}%</div>
            <div style={{ color: '#b8c0d4' }}>de acerto</div>
          </div>
        </div>
      </div>

      <div className="grid mb-24" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
        <div className="card stat"><div className="k">Certas</div><div className="v" style={{ color: 'var(--ok)' }}>{certas}</div></div>
        <div className="card stat"><div className="k">Erradas</div><div className="v" style={{ color: 'var(--err)' }}>{erradas}</div></div>
        <div className="card stat"><div className="k">Em branco</div><div className="v">{branco}</div></div>
        <div className="card stat"><div className="k">Questões</div><div className="v">{l.questoes.length}</div></div>
      </div>
      {anuladas > 0 && <p className="muted small mb-24" style={{ marginTop: -12 }}>{anuladas === 1 ? '1 questão foi anulada pela banca e não conta' : `${anuladas} questões foram anuladas pela banca e não contam`} no acerto, nos erros nem no ranking.</p>}

      <div className="grid mb-24" style={{ gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', alignItems: 'start' }}>
        <div className="card card-pad">
          <h3 className="h2 mb-16">Acerto por especialidade</h3>
          {grupos.map(([esp, ids]) => {
            const c = ids.filter(ok).length
            return (
              <div key={esp} className="bar-row">
                <span>{esp}</span>
                <div className="bar-track"><div className="bar-ok" style={{ width: `${pct(c, ids.length)}%` }} /><div className="bar-err" style={{ width: `${100 - pct(c, ids.length)}%` }} /></div>
                <span className="small" style={{ textAlign: 'right' }}>{c}/{ids.length}</span>
              </div>
            )
          })}
        </div>
        <div className="card card-pad">
          <h3 className="h2 mb-16">Gabarito</h3>
          <div className="sim-grid">
            {l.questoes.map((id, i) => <button key={id} className={anul(id) ? 'void' : ok(id) ? 'ok' : ex.respostas[id] ? 'bad' : ''} onClick={() => setRevisar(i)} title="Revisar">{i + 1}</button>)}
          </div>
          <p className="muted small mt-12">Toque num número para ver a questão com o comentário.</p>
        </div>
      </div>

      <div className="row wrap" style={{ gap: 10 }}>
        <button className="btn btn-primary" onClick={() => setRevisar(0)}><Icon name="eye" size={16} />Revisar questões</button>
        {erradasIds.length > 0 && <button className="btn btn-outline" onClick={() => { const n = criarLista({ nome: `${l.nome} · erradas e em branco`.slice(0, 100), pasta: l.pasta, questoes: erradasIds, tipo: 'lista' }); toast('Lista criada'); navigate(`/listas/${n.id}`) }}><Icon name="listas" size={16} />Lista com erradas e em branco</button>}
        {(() => {
          const fora = validas.filter(id => ex.respostas[id] && !ok(id) && !(data.caderno[id] && !data.caderno[id].dominadaEm))
          return fora.length > 0
            ? <button className="btn btn-outline" onClick={() => { fora.forEach(id => adicionarAoCaderno(id)); toast(`${fora.length} ${fora.length === 1 ? 'questão guardada' : 'questões guardadas'} no caderno de erros`) }}><Icon name="caderno" size={16} />Guardar as {fora.length} erradas no caderno</button>
            : <Link className="btn btn-outline" to="/caderno-de-erros"><Icon name="caderno" size={16} />Caderno de erros</Link>
        })()}
        <button className="btn btn-ghost" onClick={() => reiniciarSimulado(l.id)}><Icon name="refresh" size={16} />Refazer</button>
      </div>
    </div>
  )
}
