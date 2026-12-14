import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, ReferenceLine } from 'recharts'
import { Icon } from '@/ui/Icon'
import { Empty, Loading, Modal, fmt, pct, useIndex, useToast } from '@/ui/kit'
import { usePageTitle } from '@/ui/Shell'
import { Tentativa, dataLocal, diasDeEstudo, sequencia, useStore } from '@/lib/store'
import { FILTRO_VAZIO, QIndex } from '@/lib/qindex'
import { CriarDrawer } from './CriarDrawer'

const PERIODOS = [
  { id: 7, label: '7 dias' }, { id: 30, label: '30 dias' }, { id: 90, label: '90 dias' }, { id: 0, label: 'Tudo' },
]

export function DesempenhoPage() {
  usePageTitle('Meu desempenho', 'Como você está indo e onde focar')
  const { idx } = useIndex()
  if (!idx) return <div className="page"><Loading /></div>
  return <Painel idx={idx} />
}

/** última tentativa de cada questão dentro do período */
function ultimas(ts: Tentativa[]) {
  const m = new Map<string, Tentativa>()
  for (const t of ts) m.set(t.q, t)
  return [...m.values()]
}

function Painel({ idx }: { idx: QIndex }) {
  const { data, apagarHistorico, setFiltro } = useStore()
  const navigate = useNavigate()
  const toast = useToast()
  const [periodo, setPeriodo] = useState(30)
  const [modo, setModo] = useState<'pct' | 'total'>('pct')
  const [abertas, setAbertas] = useState<Set<string>>(new Set())
  const [apagar, setApagar] = useState(false)
  const [simErradas, setSimErradas] = useState(false)

  const desde = periodo ? Date.now() - periodo * 864e5 : 0
  const ts = useMemo(() => data.tentativas.filter(t => new Date(t.em).getTime() >= desde), [data.tentativas, desde])
  const ult = useMemo(() => ultimas(ts), [ts])
  const certas = ts.filter(t => t.ok).length
  const dias = diasDeEstudo(data)
  const seq = sequencia(data)

  // por grande área e especialidade (todas as tentativas do período)
  const areas = useMemo(() => {
    const m = new Map<string, { ga: string; c: number; n: number; esp: Map<string, { c: number; n: number }> }>()
    for (const t of ts) {
      const r = idx.byId.get(t.q); if (!r) continue
      const a = idx.areaOf(r)
      if (!m.has(a.ga)) m.set(a.ga, { ga: a.ga, c: 0, n: 0, esp: new Map() })
      const g = m.get(a.ga)!; g.n++; if (t.ok) g.c++
      if (a.esp !== a.ga) { const e = g.esp.get(a.esp) || { c: 0, n: 0 }; e.n++; if (t.ok) e.c++; g.esp.set(a.esp, e) }
    }
    return [...m.values()].sort((a, b) => b.n - a.n)
  }, [ts, idx])

  // evolução semanal (últimas 12 semanas)
  const semanas = useMemo(() => {
    const out: { semana: string; acerto: number | null; questoes: number }[] = []
    const ini = new Date(); ini.setHours(0, 0, 0, 0); ini.setDate(ini.getDate() - ini.getDay() - 7 * 11)
    for (let w = 0; w < 12; w++) {
      const a = new Date(ini); a.setDate(a.getDate() + 7 * w)
      const b = new Date(a); b.setDate(b.getDate() + 7)
      const s = data.tentativas.filter(t => { const x = new Date(t.em); return x >= a && x < b })
      out.push({ semana: a.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), acerto: s.length ? pct(s.filter(t => t.ok).length, s.length) : null, questoes: s.length })
    }
    return out
  }, [data.tentativas])

  // incidência no banco × seu acerto, por especialidade
  const quadrante = useMemo(() => {
    const noBanco = new Map<string, number>()
    for (const r of idx.rows) { const e = idx.areaOf(r).esp; noBanco.set(e, (noBanco.get(e) || 0) + 1) }
    const meu = new Map<string, { c: number; n: number }>()
    for (const t of ts) { const r = idx.byId.get(t.q); if (!r) continue; const e = idx.areaOf(r).esp; const x = meu.get(e) || { c: 0, n: 0 }; x.n++; if (t.ok) x.c++; meu.set(e, x) }
    return [...meu.entries()].filter(([, v]) => v.n >= 3).map(([esp, v]) => ({
      esp, incidencia: +((100 * (noBanco.get(esp) || 0)) / idx.rows.length).toFixed(1), acerto: pct(v.c, v.n), n: v.n,
    }))
  }, [ts, idx])
  const proximos = quadrante.slice().sort((a, b) => (a.acerto - b.incidencia * 4) - (b.acerto - b.incidencia * 4)).filter(x => x.acerto < 75).slice(0, 3)

  const erradasIds = ult.filter(t => !t.ok).map(t => t.q)

  const treinar = (esp: string) => {
    const s = idx.subjects.find(x => x.label === esp && x.depth <= 1)
    if (s) setFiltro({ ...FILTRO_VAZIO, assuntos: [s.i], situacao: ['nao_resolvi', 'errei'] })
    navigate('/questoes')
  }

  // mapa de dias (17 semanas)
  const heat = useMemo(() => {
    const out: { d: string; n: number }[] = []
    const fim = new Date()
    const ini = new Date(); ini.setDate(ini.getDate() - ini.getDay() - 7 * 16)
    for (const x = new Date(ini); x <= fim; x.setDate(x.getDate() + 1)) { const k = dataLocal(x); out.push({ d: k, n: dias.get(k) || 0 }) }
    return out
  }, [dias])

  if (!data.tentativas.length) {
    return <div className="page"><Empty title="Seu desempenho aparece aqui" text="Resolva algumas questões e volte para ver acerto por área, evolução por semana e onde focar." action={<button className="btn btn-primary" onClick={() => navigate('/questoes')}>Resolver questões</button>} /></div>
  }

  const acerto = pct(certas, ts.length)
  return (
    <div className="page">
      <div className="row between wrap mb-16">
        <div className="seg">{PERIODOS.map(p => <button key={p.id} className={periodo === p.id ? 'on' : ''} onClick={() => setPeriodo(p.id)}>{p.label}</button>)}</div>
        <div className="row wrap">
          <button className="btn btn-gold-outline btn-sm" disabled={!erradasIds.length} onClick={() => setSimErradas(true)}><Icon name="simulado" size={15} />Simulado com as erradas</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setApagar(true)}><Icon name="trash" size={15} />Apagar histórico</button>
        </div>
      </div>

      <div className="grid mb-24" style={{ gridTemplateColumns: 'minmax(220px, 280px) repeat(auto-fit, minmax(160px, 1fr))' }}>
        <div className="card card-pad row" style={{ gap: 16 }}>
          <Anel valor={acerto} />
          <div><div className="eyebrow">Acerto</div><div className="muted small mt-8">{fmt(certas)} certas de {fmt(ts.length)} respostas</div></div>
        </div>
        <div className="card stat"><div className="k">Questões</div><div className="v">{fmt(ts.length)}</div><div className="s">{fmt(ult.length)} diferentes</div></div>
        <div className="card stat"><div className="k">Erradas</div><div className="v" style={{ color: 'var(--err)' }}>{fmt(ts.length - certas)}</div><div className="s">vão para o caderno de erros</div></div>
        <div className="card stat"><div className="k">Sequência</div><div className="v">{seq} {seq === 1 ? 'dia' : 'dias'}</div><div className="s">estudando sem parar</div></div>
      </div>

      {proximos.length > 0 && (
        <div className="card card-pad mb-24" style={{ borderColor: 'rgba(201,162,75,.45)' }}>
          <div className="row between wrap mb-16"><h3 className="h2">Próximo passo</h3><span className="muted small">Muito cobradas no banco e com o seu acerto mais baixo</span></div>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            {proximos.map(p => (
              <div key={p.esp} className="card card-pad" style={{ background: 'var(--surface-2)' }}>
                <b>{p.esp}</b>
                <div className="muted small mt-8">{p.acerto}% de acerto em {p.n} questões · {String(p.incidencia).replace('.', ',')}% do banco</div>
                <button className="btn btn-primary btn-sm mt-12" onClick={() => treinar(p.esp)}><Icon name="target" size={15} />Treinar agora</button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid mb-24" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', alignItems: 'start' }}>
        <div className="card card-pad">
          <div className="row between mb-16">
            <h3 className="h2">Por grande área</h3>
            <div className="seg"><button className={modo === 'pct' ? 'on' : ''} onClick={() => setModo('pct')}>%</button><button className={modo === 'total' ? 'on' : ''} onClick={() => setModo('total')}>Total</button></div>
          </div>
          <div className="row small muted mb-8" style={{ gap: 14 }}>
            <span className="row" style={{ gap: 6 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--ok)', display: 'inline-block' }} />Certas</span>
            <span className="row" style={{ gap: 6 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--err)', display: 'inline-block' }} />Erradas</span>
          </div>
          {areas.map(a => {
            const aberto = abertas.has(a.ga)
            const max = Math.max(...areas.map(x => x.n))
            return (
              <div key={a.ga}>
                <div className="bar-row" style={{ cursor: a.esp.size ? 'pointer' : 'default' }} onClick={() => a.esp.size && setAbertas(s => { const n = new Set(s); if (n.has(a.ga)) n.delete(a.ga); else n.add(a.ga); return n })}>
                  <span className="row" style={{ gap: 4, fontWeight: 700 }}>{a.esp.size > 0 && <Icon name={aberto ? 'chevronD' : 'chevronR'} size={14} />}{a.ga}</span>
                  <Barra c={a.c} n={a.n} max={modo === 'total' ? max : a.n} />
                  <span className="small" style={{ textAlign: 'right' }} title={`${a.c} certas de ${a.n}`}>{modo === 'pct' ? `${pct(a.c, a.n)}%` : `${a.c}/${a.n}`}</span>
                </div>
                {aberto && [...a.esp.entries()].sort((x, y) => y[1].n - x[1].n).map(([e, v]) => (
                  <div key={e} className="bar-row" style={{ paddingLeft: 18, fontSize: 13 }}>
                    <span className="muted">{e}</span>
                    <Barra c={v.c} n={v.n} max={modo === 'total' ? max : v.n} />
                    <span className="small" style={{ textAlign: 'right' }}>{modo === 'pct' ? `${pct(v.c, v.n)}%` : `${v.c}/${v.n}`}</span>
                  </div>
                ))}
              </div>
            )
          })}
        </div>

        <div className="card card-pad">
          <h3 className="h2 mb-8">Acerto por semana</h3>
          <p className="muted small mb-16">Últimas 12 semanas, todas as respostas.</p>
          <div style={{ height: 200 }}>
            <ResponsiveContainer>
              <LineChart data={semanas} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="semana" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `${v}%`} />
                <Tooltip content={<Dica fmt={(p: any) => p.acerto === null ? 'Sem respostas' : `${p.acerto}% de acerto · ${p.questoes} questões`} />} cursor={{ stroke: 'var(--muted)', strokeDasharray: '3 3' }} />
                <Line type="monotone" dataKey="acerto" stroke="#C9A24B" strokeWidth={2} dot={{ r: 4, fill: '#C9A24B', stroke: 'var(--surface)', strokeWidth: 2 }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <h3 className="h2 mt-24 mb-16" style={{ fontSize: 16 }}>Questões por semana</h3>
          <div style={{ height: 120 }}>
            <ResponsiveContainer>
              <BarChart data={semanas} margin={{ top: 4, right: 12, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="semana" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<Dica fmt={(p: any) => `${p.questoes} questões`} />} cursor={{ fill: 'var(--primary-soft)' }} />
                <Bar dataKey="questoes" fill="#5B7BC4" radius={[4, 4, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid mb-24" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', alignItems: 'start' }}>
        <div className="card card-pad">
          <h3 className="h2 mb-8">Onde focar</h3>
          <p className="muted small mb-16">Cada ponto é uma especialidade com 3 ou mais respostas. À direita, mais cobrada no banco. Embaixo, menor acerto. O canto de baixo à direita é a prioridade.</p>
          {quadrante.length < 2 ? <p className="muted">Responda questões de mais especialidades para ver este gráfico.</p> : (
            <div style={{ height: 260 }}>
              <ResponsiveContainer>
                <ScatterChart margin={{ top: 8, right: 16, bottom: 8, left: -10 }}>
                  <CartesianGrid stroke="var(--border)" />
                  <XAxis type="number" dataKey="incidencia" name="Incidência" unit="%" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis type="number" dataKey="acerto" name="Acerto" unit="%" domain={[0, 100]} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <ZAxis dataKey="n" range={[70, 320]} />
                  <ReferenceLine y={70} stroke="var(--muted)" strokeDasharray="4 4" />
                  <Tooltip content={<Dica fmt={(p: any) => `${p.esp}: ${p.acerto}% de acerto, ${String(p.incidencia).replace('.', ',')}% do banco, ${p.n} respostas`} />} cursor={false} />
                  <Scatter data={quadrante} fill="#C9A24B" stroke="var(--surface)" strokeWidth={2} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
        <div className="card card-pad">
          <h3 className="h2 mb-8">Dias de estudo</h3>
          <p className="muted small mb-16">Últimas 17 semanas. Cada quadrado é um dia, mais dourado quanto mais você estudou.</p>
          <div className="heat" style={{ overflowX: 'auto' }}>
            {heat.map(h => <div key={h.d} className={h.n >= 60 ? 'l4' : h.n >= 30 ? 'l3' : h.n >= 10 ? 'l2' : h.n > 0 ? 'l1' : ''} title={`${h.d.split('-').reverse().join('/')}: ${h.n} atividades`} />)}
          </div>
          <div className="row small muted mt-12" style={{ gap: 6 }}>Menos <div className="heat" style={{ gridTemplateRows: '13px', display: 'inline-grid' }}><div /><div className="l1" /><div className="l2" /><div className="l3" /><div className="l4" /></div> Mais</div>
        </div>
      </div>

      {apagar && (
        <Modal title="Apagar todo o histórico?" onClose={() => setApagar(false)} footer={<>
          <button className="btn btn-ghost" onClick={() => setApagar(false)}>Cancelar</button>
          <button className="btn btn-danger" onClick={() => { apagarHistorico(); setApagar(false); toast('Histórico apagado') }}>Apagar</button>
        </>}>
          <p>Isso apaga suas respostas, o caderno de erros e os resultados dos simulados neste aparelho. Listas e flashcards ficam. Não dá para desfazer.</p>
        </Modal>
      )}
      {simErradas && <CriarDrawer idx={idx} ids={erradasIds} tipoInicial="simulado" nomeInicial="Simulado das minhas erradas" onClose={() => setSimErradas(false)} />}
    </div>
  )
}

function Barra({ c, n, max }: { c: number; n: number; max: number }) {
  const w = max ? (n / max) * 100 : 0
  return (
    <div className="bar-track">
      <div style={{ width: `${w}%`, display: 'flex', gap: 2 }}>
        {c > 0 && <div className="bar-ok" style={{ width: `${(c / n) * 100}%` }} />}
        {n - c > 0 && <div className="bar-err" style={{ width: `${((n - c) / n) * 100}%` }} />}
      </div>
    </div>
  )
}

function Anel({ valor }: { valor: number }) {
  const r = 38, c = 2 * Math.PI * r
  return (
    <svg width="96" height="96" viewBox="0 0 96 96" role="img" aria-label={`${valor}% de acerto`}>
      <circle cx="48" cy="48" r={r} fill="none" stroke="var(--surface-3)" strokeWidth="9" />
      <circle cx="48" cy="48" r={r} fill="none" stroke="#C9A24B" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(valor / 100) * c} ${c}`} transform="rotate(-90 48 48)" />
      <text x="48" y="54" textAnchor="middle" fontSize="20" fontWeight="800" fill="var(--text)">{valor}%</text>
    </svg>
  )
}

function Dica({ active, payload, fmt: f }: any) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return <div className="card" style={{ padding: '8px 12px', fontSize: 13, boxShadow: 'var(--shadow)' }}>{p.semana && <b>Semana de {p.semana}<br /></b>}{f(p)}</div>
}
