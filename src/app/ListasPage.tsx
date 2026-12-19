import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Icon } from '@/ui/Icon'
import { Dropdown, Empty, Loading, Modal, dataCurta, fmt, pct, useIndex, useToast } from '@/ui/kit'
import { usePageTitle } from '@/ui/Shell'
import { Lista, UserData, useStore } from '@/lib/store'
import { QIndex, QRow } from '@/lib/qindex'
import { CriarDrawer } from './CriarDrawer'
import { PdfDrawer } from './PdfDrawer'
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
  const nova = sp.get('nova')
  const navigate = useNavigate()
  const toast = useToast()
  const [busca, setBusca] = useState('')
  const [pdfLista, setPdfLista] = useState<Lista | null>(null)
  const [modal, setModal] = useState<null | { t: 'pasta'; id?: string } | { t: 'editar'; l: Lista } | { t: 'excluir'; l: Lista } | { t: 'excluirPasta'; id: string } | { t: 'simDe'; l: Lista }>(null)

  const caminho = useMemo(() => {
    const out = []
    let p = data.pastas.find(x => x.id === pastaAtual)
    while (p) { out.unshift(p); p = data.pastas.find(x => x.id === p!.pai) }
    return out
  }, [data.pastas, pastaAtual])

  const t = norm(busca)
  const pastas = data.pastas.filter(p => (t ? norm(p.nome).includes(t) : p.pai === (pastaAtual || null)))
  const listas = data.listas.filter(l => (t ? norm(l.nome).includes(t) : l.pasta === (pastaAtual || null))).sort((a, b) => b.criadaEm.localeCompare(a.criadaEm))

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
          <button className={!caminho.length ? 'on' : ''} onClick={() => setSp({})}>Minhas listas</button>
          {caminho.map((p, i) => <span key={p.id} className="crumb-wrap"><Icon name="chevronR" size={13} /><button className={i === caminho.length - 1 ? 'on' : ''} onClick={() => setSp({ pasta: p.id })}>{p.nome}</button></span>)}
        </div>
        <div className="row wrap">
          <div style={{ position: 'relative' }}>
            <span style={{ position: 'absolute', left: 11, top: 10, color: 'var(--muted)' }}><Icon name="search" size={16} /></span>
            <input className="input" style={{ paddingLeft: 34, width: 240 }} placeholder="Buscar lista ou pasta" value={busca} onChange={e => setBusca(e.target.value)} />
          </div>
          <button className="btn btn-outline" onClick={() => setModal({ t: 'pasta' })}><Icon name="folder" size={16} />Nova pasta</button>
          <Link className="btn btn-primary" to="/questoes"><Icon name="plus" size={16} />Criar</Link>
        </div>
      </div>

      {!pastas.length && !listas.length ? (
        <Empty
          title={t ? 'Nada encontrado' : pastaAtual ? 'Pasta vazia' : 'Você ainda não criou listas'}
          text={t ? undefined : 'Monte um filtro no banco de questões e use Criar lista ou Criar simulado.'}
          action={!t && <Link className="btn btn-primary" to="/questoes">Ir para o banco de questões</Link>}
        />
      ) : (
        <div className="cards-listas">
          {pastas.map(p => {
            const n = data.listas.filter(l => l.pasta === p.id).length + data.pastas.filter(x => x.pai === p.id).length
            return (
              <div key={p.id} className="lcard lcard-pasta" role="button" tabIndex={0} onClick={() => { setBusca(''); setSp({ pasta: p.id }) }} onKeyDown={e => e.key === 'Enter' && setSp({ pasta: p.id })}>
                <span className="lcard-ico"><Icon name="folder" size={22} /></span>
                <div className="lcard-txt">
                  <div className="lcard-nome">{p.nome}</div>
                  <div className="muted small">Pasta · {n} {n === 1 ? 'item' : 'itens'}</div>
                </div>
                <div onClick={e => e.stopPropagation()}>
                  <Dropdown trigger={o => <button className="tela-back" onClick={o} aria-label="Ações"><Icon name="dots" size={18} /></button>}>
                    {c => (<>
                      <button onClick={() => { c(); setModal({ t: 'pasta', id: p.id }) }}><Icon name="edit" size={15} />Renomear</button>
                      <button className="danger" onClick={() => { c(); setModal({ t: 'excluirPasta', id: p.id }) }}><Icon name="trash" size={15} />Excluir pasta</button>
                    </>)}
                  </Dropdown>
                </div>
              </div>
            )
          })}
          {listas.map(l => {
            const s = statsLista(data, l)
            const prog = l.questoes.length ? Math.round((s.respondidas / l.questoes.length) * 100) : 0
            return (
              <div key={l.id} className={`lcard${nova === l.id ? ' nova' : ''}`} role="button" tabIndex={0} onClick={() => abrir(l)} onKeyDown={e => e.key === 'Enter' && abrir(l)}>
                <span className={`lcard-ico${l.tipo === 'simulado' ? ' sim' : ''}`}><Icon name={l.tipo === 'simulado' ? 'clock' : 'listas'} size={22} /></span>
                <div className="lcard-txt">
                  <div className="lcard-nome">{l.nome}</div>
                  <div className="muted small">{l.tipo === 'simulado' ? `Simulado · ${l.tempoMin} min` : 'Lista'} · criada em {dataCurta(l.criadaEm)}</div>
                  <div className="lcard-meta">
                    <span className="pill lcard-placar"><b style={{ color: 'var(--ok)' }}>{fmt(s.certas)}</b> acertos <span className="muted">/</span> <b style={{ color: 'var(--err)' }}>{fmt(s.erradas)}</b> erros</span>
                    <span className={`chip ${s.status.startsWith('Conclu') || s.status === 'Finalizado' ? 'chip-ok' : s.status.startsWith('Em') ? 'chip-gold' : ''}`}>{s.status}</span>
                  </div>
                  <div className="lcard-prog"><span style={{ width: `${prog}%` }} /></div>
                  <div className="muted small">{fmt(l.questoes.length)} questões · {fmt(s.respondidas)} resolvidas</div>
                </div>
                <div onClick={e => e.stopPropagation()}>
                  <Dropdown trigger={o => <button className="tela-back" onClick={o} aria-label="Ações"><Icon name="dots" size={18} /></button>}>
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
                      <button onClick={() => { c(); setPdfLista(l) }}><Icon name="download" size={15} />Baixar PDF</button>
                      <button className="danger" onClick={() => { c(); setModal({ t: 'excluir', l }) }}><Icon name="trash" size={15} />Excluir</button>
                    </>)}
                  </Dropdown>
                </div>
              </div>
            )
          })}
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
      {pdfLista && <PdfDrawer idx={idx} ids={pdfLista.questoes.filter(id => idx.byId.has(id))} nome={pdfLista.nome} onClose={() => setPdfLista(null)} />}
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

// ── Provas na íntegra: pastas como no Drive (finalidade › instituição › ano) ─
const ORDEM_FIN = ['R1 · Acesso direto', 'Residência · Acesso direto', 'R+ · Clínica Médica', 'R+ · Cirurgia', 'R+ · Ginecologia e Obstetrícia', 'R+ · Pediatria']
const FIM_FIN = ['Revalida', 'Radiologia', 'Outras provas', 'R+ · Várias áreas', 'R+ · Área não informada', 'Sem finalidade']
export function nomeFinalidade(nome: string) {
  if (nome === 'Residência · Acesso direto') return 'R1 · Acesso direto'
  if (nome === 'Sem finalidade') return 'Sem finalidade informada'
  return nome
}

interface ProvaAno { chave: string; ano: number; caderno: string; ids: string[] }
/** Nome legível do caderno a partir do id da prova (sem números, ano, instituição e marcas). */
const MARCAS = new Set(['pr', 'pos', 'prelo', 'r', 'r1', 'tipo', 'prova', 'caderno', 'de', 'da', 'do', 'e', 'em', 'a', 'o'])
const ACENTOS: Record<string, string> = {
  clinica: 'clínica', medica: 'médica', area: 'área', atuacao: 'atuação', pre: 'pré', pediatrica: 'pediátrica', obstetricia: 'obstetrícia',
  oncologica: 'oncológica', ginecologica: 'ginecológica', cardiologica: 'cardiológica', toracica: 'torácica', plastica: 'plástica',
  urgencia: 'urgência', emergencia: 'emergência', familia: 'família', saude: 'saúde', imagem: 'imagem', anestesiologia: 'anestesiologia',
}
function nomeCaderno(id: string, inst: string, ano: number) {
  const chaveInst = new Set(inst.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean))
  const partes = id.toLowerCase().split('-').filter(w => w && !/^\d+$/.test(w) && w !== String(ano) && !/^[0-9a-f]{6,}$/.test(w) && !/\d{6,}/.test(w) && !chaveInst.has(w))
  while (partes.length && MARCAS.has(partes[0])) partes.shift()
  while (partes.length && MARCAS.has(partes[partes.length - 1])) partes.pop()
  const s = partes.map(w => ACENTOS[w] || w).join(' ').trim()
  return s ? s[0].toUpperCase() + s.slice(1) : 'Caderno'
}

interface ProvaInst { inst: number; uf: number; anos: ProvaAno[]; total: number }
interface ProvaFin { fin: number; insts: ProvaInst[]; provas: number; total: number }

function Provas({ idx }: { idx: QIndex }) {
  const { data } = useStore()
  const navigate = useNavigate()
  const [sp, setSp] = useSearchParams()
  const [uf, setUf] = useState<number | 'todas'>('todas')
  const [busca, setBusca] = useState('')
  const [sim, setSim] = useState<null | { ids: string[]; nome: string }>(null)
  const finSel = sp.get('fin') !== null ? +sp.get('fin')! : null
  const instSel = sp.get('inst') !== null ? +sp.get('inst')! : null
  const ir = (fin: number | null, inst: number | null) => {
    const n: Record<string, string> = { aba: 'provas' }
    if (fin !== null) n.fin = String(fin)
    if (inst !== null) n.inst = String(inst)
    setSp(n); setBusca('')
  }

  const arvore = useMemo(() => {
    // cada caderno do banco é uma prova; as questões de arquivo ficam juntas por ano
    const porFin = new Map<number, Map<number, { uf: Map<number, number>; anos: Map<string, QRow[]> }>>()
    for (const r of idx.todas) {
      if (idx.instituicoes[r.inst] === 'Sem instituição' || !r.ano) continue
      if (!porFin.has(r.fin)) porFin.set(r.fin, new Map())
      const insts = porFin.get(r.fin)!
      if (!insts.has(r.inst)) insts.set(r.inst, { uf: new Map(), anos: new Map() })
      const it = insts.get(r.inst)!
      it.uf.set(r.uf, (it.uf.get(r.uf) || 0) + 1)
      const k = r.prova >= 0 ? `p${r.prova}` : `a${r.ano}`
      if (!it.anos.has(k)) it.anos.set(k, [])
      it.anos.get(k)!.push(r)
    }
    const fins: ProvaFin[] = [...porFin.entries()].map(([fin, insts]) => {
      const lista: ProvaInst[] = [...insts.entries()].map(([inst, v]) => {
        const anos = [...v.anos.entries()].map(([chave, rs]) => ({
          chave, ano: rs[0].ano, caderno: rs[0].prova >= 0 ? nomeCaderno(idx.provas[rs[0].prova], idx.instituicoes[inst], rs[0].ano) : '',
          ids: rs.slice().sort((a, b) => a.num - b.num).map(r => r.id),
        })).sort((a, b) => b.ano - a.ano || a.caderno.localeCompare(b.caderno))
        const ufMais = [...v.uf.entries()].sort((a, b) => b[1] - a[1])[0][0]
        return { inst, uf: ufMais, anos, total: anos.reduce((s, a) => s + a.ids.length, 0) }
      }).sort((a, b) => idx.instituicoes[a.inst].localeCompare(idx.instituicoes[b.inst]))
      return { fin, insts: lista, provas: lista.reduce((s, x) => s + x.anos.length, 0), total: lista.reduce((s, x) => s + x.total, 0) }
    })
    // as grandes primeiro, as R+ das outras áreas em ordem alfabética, e as sem área no fim
    const pos = (f: ProvaFin) => {
      const nome = idx.finalidades[f.fin]
      const k = ORDEM_FIN.indexOf(nome)
      if (k >= 0) return k
      const z = FIM_FIN.indexOf(nome)
      return z >= 0 ? 1000 + z : 50
    }
    return fins.sort((a, b) => pos(a) - pos(b) || idx.finalidades[a.fin].localeCompare(idx.finalidades[b.fin]))
  }, [idx])

  const feitas = (ids: string[]) => { const s = new Set(data.tentativas.map(t => t.q)); return ids.filter(id => s.has(id)).length }
  const t = norm(busca)
  const finAtual = finSel !== null ? arvore.find(f => f.fin === finSel) : undefined
  const instAtual = finAtual && instSel !== null ? finAtual.insts.find(i => i.inst === instSel) : undefined
  const nInst = (i: number) => idx.instituicoes[i]
  const somaProvas = arvore.reduce((s, f) => s + f.provas, 0)

  const Caminho = () => (
    <div className="crumbs mb-16" aria-label="Caminho">
      <button className={!finAtual ? 'on' : ''} onClick={() => ir(null, null)}>Provas na íntegra</button>
      {finAtual && <><span className="sep">›</span><button className={!instAtual ? 'on' : ''} onClick={() => ir(finAtual.fin, null)}>{nomeFinalidade(idx.finalidades[finAtual.fin])}</button></>}
      {instAtual && <><span className="sep">›</span><button className="on">{nInst(instAtual.inst)}</button></>}
    </div>
  )
  const Pasta = ({ titulo, sub, onClick }: { titulo: string; sub: string; onClick: () => void }) => (
    <button className="card lcard pasta-prova" onClick={onClick}>
      <span className="lcard-ico"><Icon name="folder" size={22} /></span>
      <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <b style={{ display: 'block', overflowWrap: 'anywhere' }}>{titulo}</b>
        <span className="muted small">{sub}</span>
      </span>
      <Icon name="chevronR" size={18} style={{ color: 'var(--muted)', flexShrink: 0 }} />
    </button>
  )

  // nível 1: finalidades (ou resultado da busca por instituição em todas as pastas)
  if (!finAtual) {
    const achadas = t ? arvore.flatMap(f => f.insts.filter(i => norm(nInst(i.inst)).includes(t)).map(i => ({ f, i }))) : []
    return (
      <>
        <Caminho />
        <div className="tela-search mb-16" style={{ maxWidth: 420 }}>
          <Icon name="search" size={16} />
          <input placeholder="Buscar instituição em todas as pastas" value={busca} onChange={e => setBusca(e.target.value)} />
          {busca && <button onClick={() => setBusca('')} aria-label="Limpar busca"><Icon name="x" size={16} /></button>}
        </div>
        {t ? (
          !achadas.length ? <Empty title="Nenhuma instituição encontrada" /> : (
            <div className="grid-pastas">
              {achadas.map(({ f, i }) => <Pasta key={`${f.fin}-${i.inst}`} titulo={nInst(i.inst)} sub={`${nomeFinalidade(idx.finalidades[f.fin])} · ${i.anos.length} ${i.anos.length === 1 ? 'prova' : 'provas'}`} onClick={() => ir(f.fin, i.inst)} />)}
            </div>
          )
        ) : (
          <>
            <p className="muted small mb-12">{fmt(somaProvas)} provas em {arvore.length} pastas.</p>
            <div className="grid-pastas">
              {arvore.map(f => <Pasta key={f.fin} titulo={nomeFinalidade(idx.finalidades[f.fin])} sub={`${f.insts.length} ${f.insts.length === 1 ? 'instituição' : 'instituições'} · ${fmt(f.provas)} ${f.provas === 1 ? 'prova' : 'provas'}`} onClick={() => ir(f.fin, null)} />)}
            </div>
          </>
        )}
      </>
    )
  }

  // nível 2: instituições da finalidade
  if (!instAtual) {
    const ufs = [...new Set(finAtual.insts.map(i => i.uf))].filter(u => u >= 0).sort((a, b) => idx.ufs[a].localeCompare(idx.ufs[b]))
    const vis = finAtual.insts.filter(i => (uf === 'todas' || i.uf === uf) && (!t || norm(nInst(i.inst)).includes(t)))
    return (
      <>
        <Caminho />
        <div className="row wrap mb-16">
          <div className="tela-search" style={{ flex: '1 1 220px', maxWidth: 360 }}>
            <Icon name="search" size={16} />
            <input placeholder="Buscar instituição" value={busca} onChange={e => setBusca(e.target.value)} />
          </div>
          <select className="select" style={{ width: 200 }} value={uf} onChange={e => setUf(e.target.value === 'todas' ? 'todas' : +e.target.value)}>
            <option value="todas">Todos os estados</option>
            {ufs.map(u => <option key={u} value={u}>{nomeUF(idx.ufs[u])}</option>)}
          </select>
        </div>
        {!vis.length ? <Empty title="Nenhuma instituição encontrada" /> : (
          <div className="grid-pastas">
            {vis.map(i => <Pasta key={i.inst} titulo={nInst(i.inst)} sub={`${i.uf >= 0 ? idx.ufs[i.uf] + ' · ' : ''}${i.anos.length} ${i.anos.length === 1 ? 'prova' : 'provas'} · ${fmt(i.total)} ${i.total === 1 ? 'questão' : 'questões'}`} onClick={() => ir(finAtual.fin, i.inst)} />)}
          </div>
        )}
      </>
    )
  }

  // nível 3: anos da instituição
  return (
    <>
      <Caminho />
      <div className="grid" style={{ gap: 10 }}>
        {instAtual.anos.map(a => {
          const f = feitas(a.ids)
          const varios = instAtual.anos.filter(x => x.ano === a.ano).length > 1
          const nome = `${nInst(instAtual.inst)} ${a.ano} · ${nomeFinalidade(idx.finalidades[finAtual.fin])}${varios && a.caderno ? ` · ${a.caderno}` : ''}`
          return (
            <div key={a.chave} className="card prova-ano">
              <span className="lcard-ico"><Icon name="book" size={20} /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{a.ano}</b>{varios && a.caderno && <span className="muted"> · {a.caderno}</span>}
                <div className="muted small">{a.ids.length} {a.ids.length === 1 ? 'questão' : 'questões'}{f ? ` · ${pct(f, a.ids.length)}% feitas` : ''}</div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn btn-outline btn-sm" onClick={() => navigate(`/questoes/resolver?ids=${a.ids.join(',')}`)}>Resolver</button>
                <button className="btn btn-gold-outline btn-sm" onClick={() => setSim({ ids: a.ids, nome })}>Simulado</button>
              </div>
            </div>
          )
        })}
      </div>
      {sim && <CriarDrawer idx={idx} ids={sim.ids} tipoInicial="simulado" nomeInicial={sim.nome} onClose={() => setSim(null)} />}
    </>
  )
}
