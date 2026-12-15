import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '@/ui/Icon'
import { Empty, Loading, dataCurta, fmt, useIndex, useToast } from '@/ui/kit'
import { usePageTitle } from '@/ui/Shell'
import { ACERTOS_PARA_SAIR, INTERVALOS, ItemErro, Motivo, errosParaRevisar, hoje, listaMotivos, nomeMotivo, useStore } from '@/lib/store'
import { Sheet } from '@/ui/Tela'
import { ChipsTipoErro } from './TiposErro'
import { Question, getQuestions } from '@/lib/qindex'

type Aba = 'ativas' | 'dominadas'

export function CadernoPage() {
  usePageTitle('Caderno de erros', 'Cada erro volta para revisão em 1, 3, 7 e 15 dias')
  const { idx } = useIndex()
  const { data, removerDoCaderno, criarLista, marcarMotivo, excluirMotivo } = useStore()
  const [editar, setEditar] = useState<string | null>(null)
  const [gerenciar, setGerenciar] = useState(false)
  const navigate = useNavigate()
  const toast = useToast()
  const [aba, setAba] = useState<Aba>('ativas')
  const [motivo, setMotivo] = useState<Motivo | 'sem' | null>(null)
  const [esp, setEsp] = useState<string | null>(null)
  const [limite, setLimite] = useState(30)

  const itens = Object.values(data.caderno)
  const ativas = itens.filter(i => !i.dominadaEm)
  const dominadas = itens.filter(i => i.dominadaEm)
  const hojeN = errosParaRevisar(data).length

  const espDe = (i: ItemErro) => { const r = idx?.byId.get(i.q); return r && idx ? idx.areaOf(r).esp : 'Outros' }
  const base = aba === 'ativas' ? ativas : dominadas
  const especialidades = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of base) { const e = espDe(i); m.set(e, (m.get(e) || 0) + 1) }
    return [...m.entries()].sort((a, b) => b[1] - a[1])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, idx])
  const vis = base
    .filter(i => (motivo === null ? true : motivo === 'sem' ? !i.motivo : i.motivo === motivo))
    .filter(i => !esp || espDe(i) === esp)
    .sort((a, b) => (aba === 'ativas' ? a.proxima.localeCompare(b.proxima) : (b.dominadaEm || '').localeCompare(a.dominadaEm || '')))

  const visiveis = vis.slice(0, limite)
  const [qs, setQs] = useState<Map<string, Question>>(new Map())
  const chaveVis = visiveis.map(i => i.q).join(',')
  useEffect(() => { if (idx && visiveis.length) getQuestions(idx, visiveis.map(i => i.q)).then(setQs).catch(() => {}) }, [idx, chaveVis]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!idx) return <div className="page"><Loading /></div>
  const h = hoje()

  return (
    <div className="page">
      <div className="band mb-24">
        <div className="row between wrap" style={{ gap: 16 }}>
          <div>
            <div className="eyebrow" style={{ color: '#e6c57d' }}>Revisão de hoje</div>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#fff', marginTop: 4 }}>
              {hojeN ? `${hojeN} ${hojeN === 1 ? 'questão volta' : 'questões voltam'} hoje` : 'Nada para revisar hoje'}
            </div>
            <div style={{ color: '#b8c0d4', marginTop: 4 }}>Acertou {ACERTOS_PARA_SAIR} vezes seguidas, a questão sai do caderno.</div>
          </div>
          <div className="row wrap">
            <button className="btn btn-primary btn-lg" disabled={!hojeN} onClick={() => navigate('/caderno-de-erros/revisar')}><Icon name="play" size={18} />Revisar agora</button>
          </div>
        </div>
      </div>

      <div className="grid mb-24" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
        <div className="card stat"><div className="k">No caderno</div><div className="v">{fmt(ativas.length)}</div><div className="s">questões em revisão</div></div>
        <div className="card stat"><div className="k">Para hoje</div><div className="v" style={{ color: 'var(--gold-2)' }}>{fmt(hojeN)}</div><div className="s">chegaram no dia de revisão</div></div>
        <div className="card stat"><div className="k">Dominadas</div><div className="v" style={{ color: 'var(--ok)' }}>{fmt(dominadas.length)}</div><div className="s">saíram depois de {ACERTOS_PARA_SAIR} acertos</div></div>
        <div className="card stat"><div className="k">Sem motivo</div><div className="v">{fmt(ativas.filter(i => !i.motivo).length)}</div><div className="s">marque o tipo de erro</div></div>
      </div>

      <div className="tabs mb-16" style={{ background: 'transparent', paddingLeft: 0 }}>
        <button className={`tab${aba === 'ativas' ? ' active' : ''}`} onClick={() => setAba('ativas')}>Em revisão ({ativas.length})</button>
        <button className={`tab${aba === 'dominadas' ? ' active' : ''}`} onClick={() => setAba('dominadas')}>Dominadas ({dominadas.length})</button>
      </div>

      {!base.length ? (
        <Empty
          title={aba === 'ativas' ? 'Seu caderno está vazio' : 'Nenhuma questão dominada ainda'}
          text={aba === 'ativas' ? 'Depois de responder, toque em Adicionar ao caderno nas questões que quer revisar. Cada uma volta em 1, 3, 7 e 15 dias.' : 'Acerte a mesma questão duas vezes seguidas nas revisões e ela aparece aqui.'}
          action={aba === 'ativas' && <Link className="btn btn-primary" to="/questoes">Resolver questões</Link>}
        />
      ) : (<>
        <div className="row wrap mb-8" style={{ gap: 6 }}>
          <span className="small muted" style={{ fontWeight: 800, marginRight: 4 }}>Tipo de erro</span>
          <button className={`chip chip-click${motivo === null ? ' on' : ''}`} onClick={() => setMotivo(null)}>Todos</button>
          {listaMotivos(data).map(m => { const n = base.filter(i => i.motivo === m.id).length; return (n > 0 || motivo === m.id) && <button key={m.id} className={`chip chip-click${motivo === m.id ? ' on' : ''}`} onClick={() => setMotivo(m.id)}>{m.nome} ({n})</button> })}
          <button className={`chip chip-click${motivo === 'sem' ? ' on' : ''}`} onClick={() => setMotivo('sem')}>Sem tipo ({base.filter(i => !i.motivo).length})</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setGerenciar(true)}><Icon name="tag" size={14} />Meus tipos de erro</button>
        </div>
        <div className="row wrap mb-16" style={{ gap: 6 }}>
          <span className="small muted" style={{ fontWeight: 800, marginRight: 4 }}>Especialidade</span>
          <button className={`chip chip-click${esp === null ? ' on' : ''}`} onClick={() => setEsp(null)}>Todas</button>
          {especialidades.map(([e, n]) => <button key={e} className={`chip chip-click${esp === e ? ' on' : ''}`} onClick={() => setEsp(e)}>{e} ({n})</button>)}
        </div>
        <div className="row between wrap mb-16">
          <span className="muted small">{fmt(vis.length)} questões</span>
          <div className="row wrap">
            <button className="btn btn-outline btn-sm" disabled={!vis.length} onClick={() => navigate(`/questoes/resolver?ids=${vis.map(i => i.q).join(',')}`)}><Icon name="play" size={15} />Resolver estas</button>
            <button className="btn btn-outline btn-sm" disabled={!vis.length} onClick={() => { const l = criarLista({ nome: `Caderno de erros · ${dataCurta(new Date().toISOString())}`, pasta: null, questoes: vis.map(i => i.q).slice(0, 1000), tipo: 'lista' }); toast('Lista criada'); navigate(`/listas/${l.id}`) }}><Icon name="listas" size={15} />Criar lista</button>
          </div>
        </div>

        <div className="grid" style={{ gap: 10 }}>
          {visiveis.map(i => {
            const r = idx.byId.get(i.q)
            const q = qs.get(i.q)
            const atrasada = !i.dominadaEm && i.proxima <= h
            return (
              <div key={i.q} className="card" style={{ padding: '14px 18px' }}>
                <div className="row between wrap" style={{ gap: 8 }}>
                  <div className="row wrap" style={{ gap: 6 }}>
                    <span className="pill">{r ? idx.areaOf(r).esp : 'Questão removida'}</span>
                    <button className={`chip chip-click${i.motivo ? ' chip-err' : ''}`} onClick={() => setEditar(i.q)} title="Mudar tipo de erro">{nomeMotivo(data, i.motivo) || 'Marcar tipo de erro'}</button>
                    <span className="chip">Errou {i.vezesErrada}×</span>
                    {!i.dominadaEm && <span className="chip">Revisão {i.nivel + 1} de {INTERVALOS.length}</span>}
                  </div>
                  <span className={`small ${atrasada ? '' : 'muted'}`} style={{ fontWeight: 800, color: atrasada ? 'var(--gold-2)' : undefined }}>
                    {i.dominadaEm ? `Dominada em ${dataCurta(i.dominadaEm)}` : atrasada ? 'Revisar hoje' : `Volta em ${dataCurta(i.proxima + 'T12:00:00')}`}
                  </span>
                </div>
                <p className="mt-8" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', color: 'var(--text-2)' }}>
                  {q ? q.statement : r ? idx.subjects[r.subj].path.join(' › ') : i.q}
                </p>
                {i.nota && <p className="small mt-8" style={{ borderLeft: '3px solid var(--gold)', paddingLeft: 10 }}>{i.nota}</p>}
                <div className="row mt-8" style={{ gap: 6 }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => navigate(`/questoes/resolver?ids=${i.q}`)}><Icon name="play" size={14} />Abrir</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => { removerDoCaderno(i.q); toast('Removida do caderno') }}><Icon name="trash" size={14} />Remover</button>
                </div>
              </div>
            )
          })}
        </div>
        {editar && data.caderno[editar] && (
          <Sheet title="Tipo de erro" onClose={() => setEditar(null)} footer={<button className="btn btn-primary btn-block" onClick={() => setEditar(null)}>Pronto</button>}>
            <div style={{ padding: '4px 12px 8px' }}>
              <ChipsTipoErro valor={data.caderno[editar].motivo} onChange={m => marcarMotivo(editar, m)} />
              <input className="input mt-16" placeholder="Anotação para a revisão (opcional)" defaultValue={data.caderno[editar].nota || ''} onBlur={e => marcarMotivo(editar, data.caderno[editar].motivo, e.target.value)} />
            </div>
          </Sheet>
        )}
        {vis.length > limite && <div className="row mt-16" style={{ justifyContent: 'center' }}><button className="btn btn-outline" onClick={() => setLimite(l => l + 30)}>Mostrar mais</button></div>}
      </>)}
      {gerenciar && (
        <Sheet title="Meus tipos de erro" onClose={() => setGerenciar(false)} footer={<button className="btn btn-primary btn-block" onClick={() => setGerenciar(false)}>Pronto</button>}>
          <div style={{ padding: '4px 12px 8px' }}>
            <p className="small muted mb-8">Crie os seus próprios tipos para separar os erros do seu jeito. Os prontos não podem ser apagados.</p>
            {listaMotivos(data).filter(m => m.proprio).map(m => (
              <div key={m.id} className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border-soft)' }}>
                <span style={{ fontWeight: 700 }}>{m.nome}</span>
                <button className="btn btn-ghost btn-sm" onClick={() => { excluirMotivo(m.id); toast('Tipo apagado; as questões ficaram sem tipo') }}><Icon name="trash" size={14} />Apagar</button>
              </div>
            ))}
            <div className="mt-16"><ChipsTipoErro onChange={() => {}} /></div>
          </div>
        </Sheet>
      )}
    </div>
  )
}
