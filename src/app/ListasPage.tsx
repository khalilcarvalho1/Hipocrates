import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Icon } from '@/ui/Icon'
import { Dropdown, Empty, Loading, Modal, dataCurta, fmt, pct, useIndex, useToast } from '@/ui/kit'
import { usePageTitle } from '@/ui/Shell'
import { Lista, UserData, useStore } from '@/lib/store'
import { QIndex } from '@/lib/qindex'
import { CriarDrawer } from './CriarDrawer'
import { nomeUF, norm } from './BancoPage'

export function statsLista(d: UserData, l: Lista) {
  const ult = new Map<string, boolean>()
  for (const t of d.tentativas) if (t.ref === l.id) ult.set(t.q, t.ok)
  let certas = 0, erradas = 0
  for (const q of l.questoes) { const v = ult.get(q); if (v === true) certas++; else if (v === false) erradas++ }
  const respondidas = certas + erradas
  const ex = d.simulados[l.id]
  let status: string
  if (l.tipo === 'simulado') status = ex?.finalizadoEm ? 'Finalizado' : ex ? 'Em andamento' : 'Não iniciado'
  else status = respondidas === 0 ? 'Não iniciada' : respondidas >= l.questoes.length ? 'Concluída' : 'Em andamento'
  return { certas, erradas, respondidas, status, ult }
}

export function ListasPage() {
  usePageTitle('Listas e simulados', 'Suas listas, simulados e provas completas')
  const [sp, setSp] = useSearchParams()
  const aba = sp.get('aba') === 'provas' ? 'provas' : 'minhas'
  const { idx } = useIndex()
  return (
    <div className="page">
      <div className="tabs mb-16" style={{ background: 'transparent', paddingLeft: 0 }}>
        <button className={`tab${aba === 'minhas' ? ' active' : ''}`} onClick={() => setSp({})}>Minhas listas e simulados</button>
        <button className={`tab${aba === 'provas' ? ' active' : ''}`} onClick={() => setSp({ aba: 'provas' })}>Provas na íntegra</button>
      </div>
      {!idx ? <Loading /> : aba === 'minhas' ? <Minhas idx={idx} /> : <Provas idx={idx} />}
    </div>
  )
}

function Minhas({ idx }: { idx: QIndex }) {
  const { data, criarPasta, editarPasta, excluirPasta, excluirLista, editarLista, criarLista } = useStore()
  const [sp, setSp] = useSearchParams()
  const pastaAtual = sp.get('pasta')
  const navigate = useNavigate()
  const toast = useToast()
  const [busca, setBusca] = useState('')
  const [modal, setModal] = useState<null | { t: 'pasta'; id?: string } | { t: 'editar'; l: Lista } | { t: 'excluir'; l: Lista } | { t: 'excluirPasta'; id: string } | { t: 'simDe'; l: Lista }>(null)

  const caminho = useMemo(() => {
    const out = []
    let p = data.pastas.find(x => x.id === pastaAtual)
    while (p) { out.unshift(p); p = data.pastas.find(x => x.id === p!.pai) }
    return out
  }, [data.pastas, pastaAtual])

  const t = norm(busca)
  const pastas = data.pastas.filter(p => (t ? norm(p.nome).includes(t) : p.pai === (pastaAtual || null)))
  const listas = data.listas.filter(l => (t ? norm(l.nome).includes(t) : l.pasta === (pastaAtual || null)))

  const abrir = (l: Lista) => navigate(l.tipo === 'simulado' ? `/simulados/${l.id}` : `/listas/${l.id}`)
  const duplicar = (l: Lista, modo: 'toda' | 'erradas' | 'certas' | 'nao' | 'respondidas') => {
    const { ult } = statsLista(data, l)
    const qs = l.questoes.filter(q => modo === 'toda' ? true : modo === 'erradas' ? ult.get(q) === false : modo === 'certas' ? ult.get(q) === true : modo === 'nao' ? !ult.has(q) : ult.has(q))
    if (!qs.length) { toast('Nenhuma questão nessa condição'); return }
    const suf = { toda: 'cópia', erradas: 'só erradas', certas: 'só certas', nao: 'só não respondidas', respondidas: 'só respondidas' }[modo]
    criarLista({ nome: `${l.nome} (${suf})`.slice(0, 100), pasta: l.pasta, questoes: qs, tipo: 'lista' })
    toast(`Lista duplicada com ${qs.length} questões`)
  }

  return (
    <>
      <div className="row between wrap mb-16">
        <div className="crumbs">
          <button className="link" onClick={() => setSp({})}>Início</button>
          {caminho.map(p => <span key={p.id} className="row" style={{ gap: 6 }}><span className="sep">›</span><button className="link" onClick={() => setSp({ pasta: p.id })}>{p.nome}</button></span>)}
        </div>
        <div className="row wrap">
          <div style={{ position: 'relative' }}>
            <span style={{ position: 'absolute', left: 11, top: 10, color: 'var(--muted)' }}><Icon name="search" size={16} /></span>
            <input className="input" style={{ paddingLeft: 34, width: 240 }} placeholder="Buscar lista ou pasta" value={busca} onChange={e => setBusca(e.target.value)} />
          </div>
          <button className="btn btn-outline" onClick={() => setModal({ t: 'pasta' })}><Icon name="folder" size={16} />Nova pasta</button>
          <Link className="btn btn-primary" to="/questoes"><Icon name="plus" size={16} />Nova lista</Link>
        </div>
      </div>

      {!pastas.length && !listas.length ? (
        <Empty
          title={t ? 'Nada encontrado' : pastaAtual ? 'Pasta vazia' : 'Você ainda não criou listas'}
          text={t ? undefined : 'Monte um filtro no banco de questões e use Criar lista ou Criar simulado.'}
          action={!t && <Link className="btn btn-primary" to="/questoes">Ir para o banco de questões</Link>}
        />
      ) : (
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr><th>Nome</th><th className="hide-m">Status</th><th className="hide-m">Criação</th><th className="num">Questões</th><th className="num hide-m">Respondidas</th><th className="num">Certas</th><th className="num">Erradas</th><th /></tr>
            </thead>
            <tbody>
              {pastas.map(p => {
                const n = data.listas.filter(l => l.pasta === p.id).length + data.pastas.filter(x => x.pai === p.id).length
                return (
                  <tr key={p.id} className="folder-row clickable" onClick={() => { setBusca(''); setSp({ pasta: p.id }) }}>
                    <td><span className="row" style={{ gap: 8, fontWeight: 700 }}><Icon name="folder" size={18} />{p.nome}</span></td>
                    <td className="hide-m muted">Pasta</td><td className="hide-m muted">{dataCurta(p.criadaEm)}</td>
                    <td className="num muted" colSpan={1}>{n} {n === 1 ? 'item' : 'itens'}</td><td className="hide-m" /><td /><td />
                    <td onClick={e => e.stopPropagation()}>
                      <Dropdown trigger={o => <button className="icon-btn" onClick={o} aria-label="Ações"><Icon name="dots" size={18} /></button>}>
                        {c => (<>
                          <button onClick={() => { c(); setModal({ t: 'pasta', id: p.id }) }}><Icon name="edit" size={15} />Renomear</button>
                          <button className="danger" onClick={() => { c(); setModal({ t: 'excluirPasta', id: p.id }) }}><Icon name="trash" size={15} />Excluir pasta</button>
                        </>)}
                      </Dropdown>
                    </td>
                  </tr>
                )
              })}
              {listas.map(l => {
                const s = statsLista(data, l)
                return (
                  <tr key={l.id} className="clickable" onClick={() => abrir(l)}>
                    <td>
                      <div className="row" style={{ gap: 8 }}>
                        <Icon name={l.tipo === 'simulado' ? 'simulado' : 'listas'} size={18} />
                        <div><div style={{ fontWeight: 700 }}>{l.nome}</div>{l.tipo === 'simulado' && <div className="muted small">Simulado · {l.tempoMin} min</div>}</div>
                      </div>
                    </td>
                    <td className="hide-m"><span className={`chip ${s.status.startsWith('Conclu') || s.status === 'Finalizado' ? 'chip-ok' : s.status.startsWith('Em') ? 'chip-gold' : ''}`}>{s.status}</span></td>
                    <td className="hide-m muted">{dataCurta(l.criadaEm)}</td>
                    <td className="num">{fmt(l.questoes.length)}</td>
                    <td className="num hide-m">{fmt(s.respondidas)}</td>
                    <td className="num" style={{ color: 'var(--ok)' }}>{fmt(s.certas)}</td>
                    <td className="num" style={{ color: 'var(--err)' }}>{fmt(s.erradas)}</td>
                    <td onClick={e => e.stopPropagation()}>
                      <Dropdown trigger={o => <button className="icon-btn" onClick={o} aria-label="Ações"><Icon name="dots" size={18} /></button>}>
                        {c => (<>
                          <button onClick={() => { c(); abrir(l) }}><Icon name="play" size={15} />{l.tipo === 'simulado' ? 'Abrir simulado' : 'Resolver'}</button>
                          {l.tipo === 'lista' && <button onClick={() => { c(); setModal({ t: 'simDe', l }) }}><Icon name="simulado" size={15} />Criar simulado desta lista</button>}
                          <div className="sep" />
                          <div className="label">Duplicar</div>
                          <button onClick={() => { c(); duplicar(l, 'toda') }}><Icon name="copy" size={15} />Lista toda</button>
                          <button onClick={() => { c(); duplicar(l, 'erradas') }}><Icon name="copy" size={15} />Só as erradas</button>
                          <button onClick={() => { c(); duplicar(l, 'certas') }}><Icon name="copy" size={15} />Só as certas</button>
                          <button onClick={() => { c(); duplicar(l, 'nao') }}><Icon name="copy" size={15} />Só as não respondidas</button>
                          <button onClick={() => { c(); duplicar(l, 'respondidas') }}><Icon name="copy" size={15} />Só as respondidas</button>
                          <div className="sep" />
                          <button onClick={() => { c(); setModal({ t: 'editar', l }) }}><Icon name="edit" size={15} />Renomear ou mover</button>
                          <button className="danger" onClick={() => { c(); setModal({ t: 'excluir', l }) }}><Icon name="trash" size={15} />Excluir</button>
                        </>)}
                      </Dropdown>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {modal?.t === 'pasta' && <PastaModal id={modal.id} pai={pastaAtual} onClose={() => setModal(null)} criar={criarPasta} editar={editarPasta} />}
      {modal?.t === 'editar' && <EditarListaModal l={modal.l} onClose={() => setModal(null)} salvar={p => { editarLista(modal.l.id, p); toast('Salvo') }} />}
      {modal?.t === 'excluir' && (
        <Modal title="Excluir?" onClose={() => setModal(null)} footer={<>
          <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancelar</button>
          <button className="btn btn-danger" onClick={() => { excluirLista(modal.l.id); setModal(null); toast('Excluída') }}>Excluir</button>
        </>}>
          <p>“{modal.l.nome}” sai das suas listas. As respostas que você já deu continuam no seu desempenho e no caderno de erros.</p>
        </Modal>
      )}
      {modal?.t === 'excluirPasta' && (
        <Modal title="Excluir pasta?" onClose={() => setModal(null)} footer={<>
          <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancelar</button>
          <button className="btn btn-danger" onClick={() => { excluirPasta(modal.id); setModal(null); toast('Pasta excluída') }}>Excluir pasta</button>
        </>}>
          <p>O que estiver dentro dela sobe um nível. Nenhuma lista é apagada.</p>
        </Modal>
      )}
      {modal?.t === 'simDe' && <CriarDrawer idx={idx} ids={modal.l.questoes} tipoInicial="simulado" nomeInicial={`Simulado · ${modal.l.nome}`.slice(0, 100)} onClose={() => setModal(null)} />}
    </>
  )
}

function PastaModal({ id, pai, onClose, criar, editar }: { id?: string; pai: string | null; onClose: () => void; criar: (n: string, p: string | null) => void; editar: (id: string, p: { nome: string }) => void }) {
  const { data } = useStore()
  const [nome, setNome] = useState(() => data.pastas.find(p => p.id === id)?.nome || '')
  const ok = () => { if (!nome.trim()) return; if (id) editar(id, { nome: nome.trim() }); else criar(nome.trim(), pai); onClose() }
  return (
    <Modal title={id ? 'Renomear pasta' : 'Nova pasta'} onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
      <button className="btn btn-primary" onClick={ok} disabled={!nome.trim()}>Salvar</button>
    </>}>
      <label className="field"><span>Nome</span><input className="input" autoFocus maxLength={60} value={nome} onChange={e => setNome(e.target.value)} onKeyDown={e => e.key === 'Enter' && ok()} /></label>
    </Modal>
  )
}

function EditarListaModal({ l, onClose, salvar }: { l: Lista; onClose: () => void; salvar: (p: Partial<Lista>) => void }) {
  const { data } = useStore()
  const [nome, setNome] = useState(l.nome)
  const [pasta, setPasta] = useState(l.pasta || '')
  return (
    <Modal title="Renomear ou mover" onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
      <button className="btn btn-primary" disabled={!nome.trim()} onClick={() => { salvar({ nome: nome.trim().slice(0, 100), pasta: pasta || null }); onClose() }}>Salvar</button>
    </>}>
      <label className="field"><span>Nome</span><input className="input" maxLength={100} value={nome} onChange={e => setNome(e.target.value)} /></label>
      <label className="field"><span>Pasta</span>
        <select className="select" value={pasta} onChange={e => setPasta(e.target.value)}>
          <option value="">Sem pasta (início)</option>
          {data.pastas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
      </label>
    </Modal>
  )
}

// ── Provas na íntegra: agrupadas por instituição, ano e finalidade ──────────
function Provas({ idx }: { idx: QIndex }) {
  const { data } = useStore()
  const navigate = useNavigate()
  const [uf, setUf] = useState<number | 'todas'>('todas')
  const [busca, setBusca] = useState('')
  const [sim, setSim] = useState<null | { ids: string[]; nome: string }>(null)

  const provas = useMemo(() => {
    const m = new Map<string, { inst: number; ano: number; fin: number; uf: number; ids: string[] }>()
    for (const r of idx.rows) {
      if (idx.instituicoes[r.inst] === 'Sem instituição' || !r.ano) continue
      const k = `${r.inst}|${r.ano}|${r.fin}`
      if (!m.has(k)) m.set(k, { inst: r.inst, ano: r.ano, fin: r.fin, uf: r.uf, ids: [] })
      m.get(k)!.ids.push(r.id)
    }
    return [...m.values()].sort((a, b) => idx.instituicoes[a.inst].localeCompare(idx.instituicoes[b.inst]) || b.ano - a.ano)
  }, [idx])

  const ufsComProva = [...new Set(provas.map(p => p.uf))].filter(u => u >= 0).sort((a, b) => idx.ufs[a].localeCompare(idx.ufs[b]))
  const t = norm(busca)
  const vis = provas.filter(p => (uf === 'todas' || p.uf === uf) && (!t || norm(idx.instituicoes[p.inst]).includes(t)))
  const feitas = (ids: string[]) => ids.filter(id => data.tentativas.some(x => x.q === id)).length

  return (
    <>
      <div className="alert alert-gold mb-16">Aqui ficam as provas que já temos no banco agrupadas por instituição, ano e finalidade. As provas oficiais completas entram à medida que forem importadas.</div>
      <div className="row wrap mb-16">
        <div style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', left: 11, top: 10, color: 'var(--muted)' }}><Icon name="search" size={16} /></span>
          <input className="input" style={{ paddingLeft: 34, width: 260 }} placeholder="Buscar instituição" value={busca} onChange={e => setBusca(e.target.value)} />
        </div>
        <select className="select" style={{ width: 220 }} value={uf} onChange={e => setUf(e.target.value === 'todas' ? 'todas' : +e.target.value)}>
          <option value="todas">Todos os estados</option>
          {ufsComProva.map(u => <option key={u} value={u}>{nomeUF(idx.ufs[u])}</option>)}
        </select>
        <span className="muted small">{fmt(vis.length)} provas</span>
      </div>
      {!vis.length ? <Empty title="Nenhuma prova encontrada" /> : (
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead><tr><th>Instituição</th><th>Ano</th><th className="hide-m">Finalidade</th><th className="hide-m">UF</th><th className="num">Questões</th><th className="num hide-m">Feitas</th><th /></tr></thead>
            <tbody>
              {vis.map(p => {
                const nome = `${idx.instituicoes[p.inst]} ${p.ano}`
                const f = feitas(p.ids)
                return (
                  <tr key={`${p.inst}-${p.ano}-${p.fin}`}>
                    <td style={{ fontWeight: 700 }}>{idx.instituicoes[p.inst]}</td>
                    <td>{p.ano}</td>
                    <td className="hide-m muted">{idx.finalidades[p.fin]}</td>
                    <td className="hide-m muted">{p.uf >= 0 ? idx.ufs[p.uf] : ''}</td>
                    <td className="num">{p.ids.length}</td>
                    <td className="num hide-m">{f ? `${pct(f, p.ids.length)}%` : ''}</td>
                    <td>
                      <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                        <button className="btn btn-outline btn-sm" onClick={() => navigate(`/questoes/resolver?ids=${p.ids.join(',')}`)}>Resolver</button>
                        <button className="btn btn-gold-outline btn-sm hide-m" onClick={() => setSim({ ids: p.ids, nome })}>Como simulado</button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {sim && <CriarDrawer idx={idx} ids={sim.ids} tipoInicial="simulado" nomeInicial={sim.nome} onClose={() => setSim(null)} />}
    </>
  )
}
