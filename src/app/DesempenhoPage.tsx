import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, ReferenceLine } from 'recharts'
import { Icon } from '@/ui/Icon'
import { Empty, Loading, Modal, fmt, pct, useIndex, useToast } from '@/ui/kit'
import { usePageTitle } from '@/ui/Shell'
import { LinhaNav, Tela } from '@/ui/Tela'
import { Tentativa, dataLocal, diasDeEstudo, sequencia, useStore } from '@/lib/store'
import { FILTRO_VAZIO, QIndex } from '@/lib/qindex'
import { CriarDrawer } from './CriarDrawer'
import { instsAlvo } from '@/lib/treino'

const PERIODOS = [
  { id: 7, label: '7 dias' }, { id: 30, label: '30 dias' }, { id: 90, label: '90 dias' }, { id: 0, label: 'Tudo' },
]
// cores das linhas por grande área (dourado primeiro, depois tons que se distinguem no escuro e no claro)
const CORES = ['#C9A24B', '#5B7BC4', '#2FBF71', '#E0645F', '#A07CE0', '#3FB8C9', '#D98A3D']

type Ver = null | 'diaria' | 'areas' | 'frequencia' | 'dias'

export function DesempenhoPage() {
  usePageTitle('Evolução', 'Suas atividades e onde focar')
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
  const [ver, setVer] = useState<Ver>(null)
  const [apagar, setApagar] = useState(false)
  const [simErradas, setSimErradas] = useState(false)

  const desde = periodo ? Date.now() - periodo * 864e5 : 0
  const ts = useMemo(() => data.tentativas.filter(t => new Date(t.em).getTime() >= desde), [data.tentativas, desde])
  const ult = useMemo(() => ultimas(ts), [ts])
  const certas = ts.filter(t => t.ok).length
  const seq = sequencia(data)
  const erradasIds = ult.filter(t => !t.ok).map(t => t.q)

  const areas = useMemo(() => porArea(idx, ts), [ts, idx])
  const alvo = useMemo(() => instsAlvo(idx, data.prefs.provasAlvo || []), [idx, data.prefs.provasAlvo])
  const quadrante = useMemo(() => incidencia(idx, ts, alvo), [ts, idx, alvo])
  const proximos = quadrante.slice().sort((a, b) => (a.acerto - a.incidencia * 4) - (b.acerto - b.incidencia * 4)).filter(x => x.acerto < 75).slice(0, 3)

  const treinar = (esp: string) => {
    const s = idx.subjects.find(x => x.label === esp && x.depth <= 1)
    if (s) setFiltro({ ...FILTRO_VAZIO, assuntos: [s.i], situacao: ['nao_resolvi', 'errei'] })
    navigate('/questoes')
  }

  if (!data.tentativas.length) {
    return <div className="page"><Empty title="Sua evolução aparece aqui" text="Resolva algumas questões e volte para ver o acerto por área, a evolução dia a dia e onde focar." action={<button className="btn btn-primary" onClick={() => navigate('/questoes')}>Resolver questões</button>} /></div>
  }

  const acerto = pct(certas, ts.length)
  const melhor = areas.filter(a => a.n >= 5).sort((a, b) => pct(b.c, b.n) - pct(a.c, a.n))[0]
  return (
    <div className="page evo">
      <div className="row between wrap mb-16">
        <div className="seg" role="group" aria-label="Período">{PERIODOS.map(p => <button key={p.id} className={periodo === p.id ? 'on' : ''} onClick={() => setPeriodo(p.id)}>{p.label}</button>)}</div>
        <span className="muted small">{seq > 0 ? `${seq} ${seq === 1 ? 'dia seguido' : 'dias seguidos'} estudando` : 'Estude hoje para começar uma sequência'}</span>
      </div>

      <div className="card evo-resumo mb-16">
        <Anel valor={acerto} />
        <div className="evo-nums">
          <div><span className="k">Resolvidas</span><span className="v">{fmt(ts.length)}</span></div>
          <div><span className="k">Corretas</span><span className="v" style={{ color: 'var(--ok)' }}>{fmt(certas)}</span></div>
          <div><span className="k">Erradas</span><span className="v" style={{ color: 'var(--err)' }}>{fmt(ts.length - certas)}</span></div>
        </div>
      </div>

      <button className="evo-cta mb-16" disabled={!erradasIds.length} onClick={() => setSimErradas(true)}>
        <span className="evo-cta-ico"><Icon name="simulado" size={22} /></span>
        <span style={{ flex: 1, textAlign: 'left' }}>
          <b>Criar simulado de revisão</b>
          <small>{erradasIds.length ? `Com as ${fmt(erradasIds.length)} questões que você errou no período` : 'Nenhuma questão errada no período'}</small>
        </span>
        <Icon name="arrowR" size={20} />
      </button>

      <div className="card navlist mb-16">
        <LinhaNav icon="desempenho" title="Evolução diária" sub="Acerto ou volume dia a dia, por grande área" onClick={() => setVer('diaria')} />
        <LinhaNav icon="listas" title="Questões respondidas" sub={melhor ? `Melhor área: ${melhor.ga} (${pct(melhor.c, melhor.n)}%)` : 'Acerto por grande área e especialidade'} onClick={() => setVer('areas')} />
        <LinhaNav icon="target" title="Frequência e desempenho" sub={alvo.length ? 'O que mais cai nas suas provas-alvo cruzado com o seu acerto' : 'O que mais cai no banco cruzado com o seu acerto'} onClick={() => setVer('frequencia')} />
        <LinhaNav icon="flag" title="Prova-alvo" sub={alvo.length ? (data.prefs.provasAlvo || []).slice(0, 3).join(', ') : 'Escolha as provas que você vai fazer'} onClick={() => navigate('/prova-alvo')} />
        <LinhaNav icon="flame" title="Dias de estudo" sub="Mapa das últimas 17 semanas" onClick={() => setVer('dias')} />
        <LinhaNav icon="star" title="Ranking" sub="Sua posição na semana, no mês, no ano e no geral" onClick={() => navigate('/ranking')} />
      </div>

      {proximos.length > 0 && (
        <div className="card card-pad mb-16" style={{ borderColor: 'rgba(201,162,75,.45)' }}>
          <h3 className="h2 mb-8" style={{ fontSize: 17 }}>Próximo passo</h3>
          <p className="muted small mb-16">{alvo.length ? 'Muito cobradas nas suas provas-alvo e com o seu acerto mais baixo.' : 'Muito cobradas no banco e com o seu acerto mais baixo.'}</p>
          {proximos.map(p => (
            <div key={p.esp} className="row between" style={{ padding: '10px 0', borderTop: '1px solid var(--border-soft)' }}>
              <div style={{ minWidth: 0 }}><b>{p.esp}</b><div className="muted small">{p.acerto}% de acerto em {p.n} respostas · {String(p.incidencia).replace('.', ',')}% {alvo.length ? 'das provas-alvo' : 'do banco'}</div></div>
              <button className="btn btn-primary btn-sm" onClick={() => treinar(p.esp)}>Treinar</button>
            </div>
          ))}
        </div>
      )}

      <div style={{ textAlign: 'center' }}><button className="link small" style={{ color: 'var(--muted)' }} onClick={() => setApagar(true)}>Apagar histórico</button></div>

      {ver === 'diaria' && <EvolucaoDiaria idx={idx} onClose={() => setVer(null)} />}
      {ver === 'areas' && <PorArea areas={areas} onClose={() => setVer(null)} treinar={treinar} />}
      {ver === 'frequencia' && <Frequencia pontos={quadrante} onClose={() => setVer(null)} treinar={treinar} />}
      {ver === 'dias' && <DiasDeEstudo onClose={() => setVer(null)} />}

      {apagar && (
        <Modal title="Apagar todo o histórico?" onClose={() => setApagar(false)} footer={<>
          <button className="btn btn-ghost" onClick={() => setApagar(false)}>Cancelar</button>
          <button className="btn btn-danger" onClick={() => { apagarHistorico(); setApagar(false); toast('Histórico apagado') }}>Apagar</button>
        </>}>
          <p>Isso apaga suas respostas, o caderno de erros e os resultados dos simulados neste aparelho e nos outros em que você entra com a sua conta. Listas e flashcards ficam, e o ranking continua contando as respostas antigas. Não dá para desfazer.</p>
        </Modal>
      )}
      {simErradas && <CriarDrawer idx={idx} ids={erradasIds} tipoInicial="simulado" nomeInicial="Simulado de revisão" onClose={() => setSimErradas(false)} />}
    </div>
  )
}

// ── Cálculos ────────────────────────────────────────────────────────────────
type Area = { ga: string; c: number; n: number; esp: { nome: string; c: number; n: number }[] }
function porArea(idx: QIndex, ts: Tentativa[]): Area[] {
  const m = new Map<string, { ga: string; c: number; n: number; esp: Map<string, { c: number; n: number }> }>()
  for (const t of ts) {
    const r = idx.byId.get(t.q); if (!r) continue
    const a = idx.areaOf(r)
    if (!m.has(a.ga)) m.set(a.ga, { ga: a.ga, c: 0, n: 0, esp: new Map() })
    const g = m.get(a.ga)!; g.n++; if (t.ok) g.c++
    if (a.esp !== a.ga) { const e = g.esp.get(a.esp) || { c: 0, n: 0 }; e.n++; if (t.ok) e.c++; g.esp.set(a.esp, e) }
  }
  return [...m.values()].map(g => ({ ...g, esp: [...g.esp.entries()].map(([nome, v]) => ({ nome, ...v })).sort((a, b) => b.n - a.n) })).sort((a, b) => b.n - a.n)
}

type Ponto = { esp: string; incidencia: number; acerto: number; n: number }
function incidencia(idx: QIndex, ts: Tentativa[], alvo: number[] = []): Ponto[] {
  const noBanco = new Map<string, number>()
  const set = new Set(alvo)
  const base = set.size ? idx.rows.filter(r => set.has(r.inst) && !r.titulo) : idx.rows
  for (const r of base) { const e = idx.areaOf(r).esp; noBanco.set(e, (noBanco.get(e) || 0) + 1) }
  const meu = new Map<string, { c: number; n: number }>()
  for (const t of ts) { const r = idx.byId.get(t.q); if (!r) continue; const e = idx.areaOf(r).esp; const x = meu.get(e) || { c: 0, n: 0 }; x.n++; if (t.ok) x.c++; meu.set(e, x) }
  return [...meu.entries()].filter(([, v]) => v.n >= 3).map(([esp, v]) => ({
    esp, incidencia: +((100 * (noBanco.get(esp) || 0)) / Math.max(1, base.length)).toFixed(1), acerto: pct(v.c, v.n), n: v.n,
  }))
}

// ── Evolução diária ─────────────────────────────────────────────────────────
function EvolucaoDiaria({ idx, onClose }: { idx: QIndex; onClose: () => void }) {
  const { data } = useStore()
  const [fim, setFim] = useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d })
  const [modo, setModo] = useState<'pct' | 'total'>('pct')
  const todas = useMemo(() => [...new Set(data.tentativas.map(t => { const r = idx.byId.get(t.q); return r ? idx.areaOf(r).ga : null }).filter(Boolean) as string[])], [data.tentativas, idx])
  const [sel, setSel] = useState<Set<string>>(() => new Set(['__todas']))
  const chaves = ['__todas', ...todas]
  const series = chaves.filter(s => sel.has(s))

  const dias = useMemo(() => {
    const out: Record<string, number | string | null>[] = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date(fim); d.setDate(d.getDate() - i)
      const k = dataLocal(d)
      const doDia = data.tentativas.filter(t => dataLocal(new Date(t.em)) === k)
      const linha: Record<string, number | string | null> = { dia: d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit' }).replace('.', '') }
      for (const s of series) {
        const ts = s === '__todas' ? doDia : doDia.filter(t => { const r = idx.byId.get(t.q); return r && idx.areaOf(r).ga === s })
        linha[s] = modo === 'pct' ? (ts.length ? pct(ts.filter(t => t.ok).length, ts.length) : null) : ts.length
      }
      out.push(linha)
    }
    return out
  }, [fim, data.tentativas, idx, modo, series.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps

  const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
  const mover = (n: number) => setFim(f => { const d = new Date(f); d.setDate(d.getDate() + n); return d > hoje ? hoje : d })
  const ini = new Date(fim); ini.setDate(ini.getDate() - 6)
  const fmtD = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')
  const alternar = (s: string) => setSel(x => { const n = new Set(x); if (n.has(s)) { if (n.size > 1) n.delete(s) } else n.add(s); return n })
  const nome = (s: string) => (s === '__todas' ? 'Todas as áreas' : s)
  const cor = (s: string) => CORES[chaves.indexOf(s) % CORES.length]

  return (
    <Tela title="Evolução diária" onBack={onClose}>
      <div className="evo-tela">
        <div className="seg mb-16"><button className={modo === 'pct' ? 'on' : ''} onClick={() => setModo('pct')}>% de acerto</button><button className={modo === 'total' ? 'on' : ''} onClick={() => setModo('total')}>Total de questões</button></div>
        <div className="row wrap mb-16" style={{ gap: 6 }}>
          {chaves.map(s => (
            <button key={s} className={`chip chip-click${sel.has(s) ? ' on' : ''}`} onClick={() => alternar(s)}>
              <i style={{ width: 9, height: 9, borderRadius: 5, background: cor(s), display: 'inline-block' }} />{nome(s)}
            </button>
          ))}
        </div>
        <div className="row between mb-8">
          <button className="btn btn-outline btn-sm" onClick={() => mover(-7)}><Icon name="chevronL" size={15} />7 dias antes</button>
          <b className="small">{fmtD(ini)} a {fmtD(fim)}</b>
          <button className="btn btn-outline btn-sm" disabled={fim >= hoje} onClick={() => mover(7)}>7 dias depois<Icon name="chevronR" size={15} /></button>
        </div>
        <div style={{ height: 280 }}>
          <ResponsiveContainer>
            <LineChart data={dias} margin={{ top: 12, right: 12, bottom: 0, left: -18 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="dia" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis domain={modo === 'pct' ? [0, 100] : [0, 'auto']} allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => (modo === 'pct' ? `${v}%` : String(v))} />
              <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 13 }} formatter={(v: any, k: any) => [v === null ? 'sem respostas' : modo === 'pct' ? `${v}%` : `${v} questões`, nome(String(k))]} />
              {series.length > 1 && <Legend formatter={(v: any) => nome(String(v))} wrapperStyle={{ fontSize: 12 }} />}
              {series.map(s => <Line key={s} type="monotone" dataKey={s} stroke={cor(s)} strokeWidth={2.2} dot={{ r: 4, fill: cor(s), stroke: 'var(--bg)', strokeWidth: 2 }} connectNulls />)}
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="muted small mt-12">Toque nas áreas acima para comparar. Dias sem resposta ficam sem ponto.</p>
      </div>
    </Tela>
  )
}

// ── Questões respondidas por área (desce para especialidade) ───────────────
function PorArea({ areas, onClose, treinar }: { areas: Area[]; onClose: () => void; treinar: (esp: string) => void }) {
  const [ga, setGa] = useState<string | null>(null)
  const atual = areas.find(a => a.ga === ga)
  const itens = atual ? atual.esp.map(e => ({ nome: e.nome, c: e.c, n: e.n, filhos: 0 })) : areas.map(a => ({ nome: a.ga, c: a.c, n: a.n, filhos: a.esp.length }))
  return (
    <Tela title={atual ? atual.ga : 'Questões respondidas'} onBack={() => (atual ? setGa(null) : onClose())} onClose={atual ? onClose : undefined}>
      <div key={ga || 'raiz'} className={`evo-tela pick-list slide-${atual ? 'ir' : 'voltar'}`}>
        {atual && <p className="muted small mb-12">{fmt(atual.n)} respostas em {atual.ga}, {pct(atual.c, atual.n)}% de acerto.</p>}
        {!itens.length && <p className="muted">Nenhuma resposta por especialidade nesta área ainda.</p>}
        {itens.map(it => {
          const p = pct(it.c, it.n)
          return (
            <div key={it.nome} className={`area-card${it.filhos ? ' clicavel' : ''}`} role={it.filhos ? 'button' : undefined} onClick={() => it.filhos && setGa(it.nome)}>
              <div className="row between">
                <b>{it.nome}</b>
                <span className="row" style={{ gap: 6 }}>
                  <b style={{ fontVariantNumeric: 'tabular-nums', color: p >= 70 ? 'var(--ok)' : p >= 50 ? 'var(--text)' : 'var(--err)' }}>{p}%</b>
                  {it.filhos > 0 && <Icon name="chevronR" size={18} style={{ color: 'var(--muted)' }} />}
                </span>
              </div>
              <div className="area-bar"><span className="okb" style={{ width: `${p}%` }} /><span className="errb" style={{ width: `${100 - p}%` }} /></div>
              <div className="row between small muted">
                <span>{fmt(it.c)} certas · {fmt(it.n - it.c)} erradas</span>
                {atual && <button className="link small" onClick={e => { e.stopPropagation(); treinar(it.nome) }}>Treinar</button>}
              </div>
            </div>
          )
        })}
      </div>
    </Tela>
  )
}

// ── Frequência no banco × seu acerto ────────────────────────────────────────
function Frequencia({ pontos, onClose, treinar }: { pontos: Ponto[]; onClose: () => void; treinar: (esp: string) => void }) {
  const [aberto, setAberto] = useState<number | null>(1)
  const corte = useMemo(() => { const v = pontos.map(p => p.incidencia).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : 0 }, [pontos])
  const grupos = [
    { n: 1, titulo: 'Prioridade', texto: 'Cai muito e o seu acerto está abaixo de 70%', f: (p: Ponto) => p.incidencia >= corte && p.acerto < 70 },
    { n: 2, titulo: 'Manter', texto: 'Cai muito e você já vai bem', f: (p: Ponto) => p.incidencia >= corte && p.acerto >= 70 },
    { n: 3, titulo: 'Revisar depois', texto: 'Cai menos e o acerto ainda está baixo', f: (p: Ponto) => p.incidencia < corte && p.acerto < 70 },
    { n: 4, titulo: 'Em dia', texto: 'Cai menos e você vai bem', f: (p: Ponto) => p.incidencia < corte && p.acerto >= 70 },
  ]
  return (
    <Tela title="Frequência e desempenho" onBack={onClose}>
      <div className="evo-tela">
        <p className="muted small mb-12">Cada bolha é uma especialidade com 3 ou mais respostas. Mais à direita, mais cobrada no banco; mais embaixo, menor o seu acerto. O tamanho mostra quantas você respondeu.</p>
        {pontos.length < 2 ? <p className="muted">Responda questões de mais especialidades para ver este gráfico.</p> : (
          <div style={{ height: 280 }}>
            <ResponsiveContainer>
              <ScatterChart margin={{ top: 8, right: 16, bottom: 8, left: -10 }}>
                <CartesianGrid stroke="var(--border)" />
                <XAxis type="number" dataKey="incidencia" name="Incidência" unit="%" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="number" dataKey="acerto" name="Acerto" unit="%" domain={[0, 100]} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <ZAxis dataKey="n" range={[70, 380]} />
                <ReferenceLine y={70} stroke="var(--muted)" strokeDasharray="4 4" />
                <ReferenceLine x={corte} stroke="var(--muted)" strokeDasharray="4 4" />
                <Tooltip cursor={false} content={({ active, payload }: any) => active && payload?.length ? <div className="card" style={{ padding: '8px 12px', fontSize: 13 }}><b>{payload[0].payload.esp}</b><br />{payload[0].payload.acerto}% de acerto · {String(payload[0].payload.incidencia).replace('.', ',')}% do banco · {payload[0].payload.n} respostas</div> : null} />
                <Scatter data={pontos} fill="#C9A24B" fillOpacity={0.85} stroke="var(--bg)" strokeWidth={2} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="mt-16">
          {grupos.map(g => {
            const itens = pontos.filter(g.f).sort((a, b) => b.incidencia - a.incidencia)
            const on = aberto === g.n
            return (
              <div key={g.n} className="quad">
                <button className="quad-head" onClick={() => setAberto(on ? null : g.n)} aria-expanded={on}>
                  <span className={`quad-n q${g.n}`}>{g.n}</span>
                  <span className="quad-txt"><b>{g.titulo}</b><small>{g.texto}</small></span>
                  <span className="pill">{itens.length}</span>
                  <Icon name={on ? 'chevronD' : 'chevronR'} size={18} />
                </button>
                {on && (
                  <div className="quad-body">
                    {!itens.length && <p className="muted small">Nenhuma especialidade aqui.</p>}
                    {itens.map(p => (
                      <div key={p.esp} className="row between" style={{ padding: '8px 0' }}>
                        <div style={{ minWidth: 0 }}><b style={{ fontSize: 14 }}>{p.esp}</b><div className="muted small">{String(p.incidencia).replace('.', ',')}% do banco · {p.n} respostas · {p.acerto}% de acerto</div></div>
                        <button className="btn btn-outline btn-sm" onClick={() => treinar(p.esp)}>Treinar</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </Tela>
  )
}

// ── Dias de estudo ──────────────────────────────────────────────────────────
function DiasDeEstudo({ onClose }: { onClose: () => void }) {
  const { data } = useStore()
  const dias = diasDeEstudo(data)
  const heat = useMemo(() => {
    const out: { d: string; n: number }[] = []
    const fim = new Date()
    const ini = new Date(); ini.setDate(ini.getDate() - ini.getDay() - 7 * 16)
    for (const x = new Date(ini); x <= fim; x.setDate(x.getDate() + 1)) { const k = dataLocal(x); out.push({ d: k, n: dias.get(k) || 0 }) }
    return out
  }, [dias])
  return (
    <Tela title="Dias de estudo" onBack={onClose}>
      <div className="evo-tela">
        <p className="muted small mb-16">Últimas 17 semanas. Cada quadrado é um dia, mais dourado quanto mais você estudou (questões e flashcards).</p>
        <div className="heat" style={{ overflowX: 'auto' }}>
          {heat.map(h => <div key={h.d} className={h.n >= 60 ? 'l4' : h.n >= 30 ? 'l3' : h.n >= 10 ? 'l2' : h.n > 0 ? 'l1' : ''} title={`${h.d.split('-').reverse().join('/')}: ${h.n} atividades`} />)}
        </div>
        <div className="row small muted mt-12" style={{ gap: 6 }}>Menos <div className="heat" style={{ gridTemplateRows: '13px', display: 'inline-grid' }}><div /><div className="l1" /><div className="l2" /><div className="l3" /><div className="l4" /></div> Mais</div>
      </div>
    </Tela>
  )
}

function Anel({ valor }: { valor: number }) {
  const r = 38, c = 2 * Math.PI * r
  return (
    <svg width="96" height="96" viewBox="0 0 96 96" role="img" aria-label={`${valor}% de acerto`} style={{ flexShrink: 0 }}>
      <circle cx="48" cy="48" r={r} fill="none" stroke="var(--surface-3)" strokeWidth="9" />
      <circle cx="48" cy="48" r={r} fill="none" stroke="#C9A24B" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(valor / 100) * c} ${c}`} transform="rotate(-90 48 48)" />
      <text x="48" y="52" textAnchor="middle" fontSize="20" fontWeight="800" fill="var(--text)">{valor}%</text>
      <text x="48" y="67" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--muted)">acerto</text>
    </svg>
  )
}
