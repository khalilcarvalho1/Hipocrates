import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Icon } from '@/ui/Icon'
import { Empty, Loading, Modal, fmt, useIndex } from '@/ui/kit'
import { usePageTitle } from '@/ui/Shell'
import { Origem, errosParaRevisar, useStore } from '@/lib/store'
import { QIndex, Question, aplicarFiltro, embaralhar, getQuestions } from '@/lib/qindex'
import { buscarNosEnunciados } from '@/lib/extras'
import { PdfDrawer } from './PdfDrawer'
import { EstadoQ, QuestionCard } from './QuestionCard'
import { AddListaDrawer } from './modais'
import { Sheet } from '@/ui/Tela'
import { statsLista } from './ListasPage'
import { BarraQuestao, useCelular, useModoQuestao } from '@/ui/Foco'

type Modo = 'filtro' | 'ids' | 'lista' | 'caderno' | 'favoritas' | 'anotadas' | 'busca'

export function ResolverPage({ modo }: { modo: Modo }) {
  const { idx, erro } = useIndex()
  if (erro) return <div className="page"><Empty title="Não consegui carregar o banco" text={erro} /></div>
  if (!idx) return <div className="page"><Loading /></div>
  if (modo === 'busca') return <Busca idx={idx} />
  return <Resolver idx={idx} modo={modo} />
}

/** Busca por palavra nos enunciados (no Supabase) e abre o resultado como uma lista. */
function Busca({ idx }: { idx: QIndex }) {
  const [sp] = useSearchParams()
  const termo = (sp.get('busca') || '').trim()
  const { status, data } = useStore()
  const [res, setRes] = useState<{ ids: string[]; erro?: string } | null>(null)
  useEffect(() => {
    let vivo = true
    setRes(null)
    buscarNosEnunciados(termo).then(r => vivo && setRes(r))
    return () => { vivo = false }
  }, [termo])
  usePageTitle(`Busca: ${termo}`, 'Questões com a palavra no enunciado ou nas alternativas')
  if (!res) return <div className="page"><Loading text="Buscando nos enunciados…" /></div>
  // respeita os filtros avançados de vigência e de provas de título
  const ids = res.ids.filter(id => {
    const r = idx.byId.get(id)
    if (!r || r.soProva) return false
    if (!data.filtro.incluirAnuladas && r.anulada) return false
    if (data.filtro.esconderTitulo && r.titulo) return false
    return true
  })
  void status
  if (res.erro || !ids.length) return <div className="page"><Empty title={res.erro ? 'A busca não funcionou' : `Nada encontrado para “${termo}”`} text={res.erro || 'Tente outra palavra ou a forma sem acento.'} action={<Link className="btn btn-primary" to="/questoes">Voltar ao banco</Link>} /></div>
  return <Resolver key={`busca-${termo}`} idx={idx} modo="busca" idsFixos={ids} termo={termo} />
}

function Resolver({ idx, modo, idsFixos, termo }: { idx: QIndex; modo: Modo; idsFixos?: string[]; termo?: string }) {
  const { data, status, setPrefs, editarLista, responder, ultima } = useStore()
  const { id: listaId } = useParams()
  const [sp] = useSearchParams()
  const navigate = useNavigate()
  const lista = modo === 'lista' ? data.listas.find(l => l.id === listaId) : undefined
  const prefs = data.prefs

  const titulo = modo === 'lista' ? (lista?.nome || 'Lista') : modo === 'caderno' ? 'Revisão do caderno de erros' : modo === 'favoritas' ? 'Questões favoritas' : modo === 'anotadas' ? 'Questões com anotação' : modo === 'busca' ? `Busca: ${termo}` : 'Resolver questões'
  usePageTitle(titulo, modo === 'filtro' ? 'Questões do seu filtro' : modo === 'lista' ? 'Lista de questões' : modo === 'caderno' ? 'Questões que voltaram para revisão hoje' : modo === 'busca' ? `${idsFixos?.length || 0} questões com “${termo}”` : undefined)

  // a lista de IDs é congelada ao abrir a página, para não mudar enquanto você responde
  const [seed] = useState(() => Math.floor(Math.random() * 1e9))
  const ids = useMemo(() => {
    if (modo === 'ids') return (sp.get('ids') || '').split(',').map(s => s.trim()).filter(id => idx.byId.has(id))
    if (modo === 'lista') return lista?.questoes.filter(id => idx.byId.has(id)) || []
    if (modo === 'caderno') return errosParaRevisar(data).map(i => i.q).filter(id => idx.byId.has(id))
    if (idsFixos) return idsFixos
    if (modo === 'favoritas') return Object.entries(data.favoritas || {}).sort((a, b) => b[1].localeCompare(a[1])).map(([q]) => q).filter(id => idx.byId.has(id))
    if (modo === 'anotadas') return Object.entries(data.anotacoes || {}).sort((a, b) => b[1].em.localeCompare(a[1].em)).map(([q]) => q).filter(id => idx.byId.has(id))
    let rows = aplicarFiltro(idx, data.filtro, status)
    if (prefs.ordem === 'padrao') rows = rows.slice().sort((a, b) => a.subj - b.subj || b.ano - a.ano || a.prova - b.prova || a.num - b.num)
    if (prefs.ordem === 'recentes') rows = rows.slice().sort((a, b) => b.ano - a.ano)
    if (prefs.ordem === 'antigas') rows = rows.slice().sort((a, b) => (a.ano || 9999) - (b.ano || 9999))
    if (prefs.ordem === 'aleatoria') rows = embaralhar(rows, seed)
    return rows.map(r => r.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo, listaId, sp, idx, prefs.ordem, seed, lista?.questoes.length])

  const celular = useCelular()
  useModoQuestao(celular)
  // no celular é sempre uma questão por tela, com a navegação fixa embaixo
  const per = celular ? 1 : prefs.porPagina
  const umaPorVez = per === 1
  const paginas = Math.max(1, Math.ceil(ids.length / per))
  const [pag, setPag] = useState(() => (lista?.ultimaPos ? Math.floor(lista.ultimaPos / per) : 0))
  useEffect(() => { if (pag >= paginas) setPag(paginas - 1) }, [paginas, pag])
  const doPag = useMemo(() => ids.slice(pag * per, pag * per + per), [ids, pag, per])

  const [qs, setQs] = useState<Map<string, Question> | null>(null)
  const [falha, setFalha] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    setQs(null); setFalha(null)
    getQuestions(idx, doPag).then(m => vivo && setQs(m)).catch(e => vivo && setFalha(String(e.message || e)))
    return () => { vivo = false }
  }, [doPag, idx])

  useEffect(() => { if (lista) editarLista(lista.id, { ultimaPos: pag * per }) }, [pag]) // eslint-disable-line react-hooks/exhaustive-deps

  const [estados, setEstados] = useState<Record<string, EstadoQ>>({})
  const [foco, setFoco] = useState(0)
  const [atalhos, setAtalhos] = useState(false)
  const [addTodas, setAddTodas] = useState(false)
  const [mapa, setMapa] = useState(false)
  const [pdf, setPdf] = useState(false)
  const topo = useRef<HTMLDivElement>(null)

  const irPara = (p: number) => {
    setPag(Math.max(0, Math.min(paginas - 1, p))); setFoco(0)
    // no celular a troca é seca, sem animar a rolagem, para a tela não "andar"
    if (celular) document.querySelector('.main')?.scrollTo(0, 0)
    else topo.current?.scrollIntoView({ behavior: 'smooth' })
  }
  const voltar = () => navigate(modo === 'lista' ? '/listas' : modo === 'caderno' ? '/caderno-de-erros' : modo === 'favoritas' || modo === 'anotadas' ? '/favoritas' : '/questoes')
  const fonteMenos = () => setPrefs({ fonte: Math.max(0.85, +(prefs.fonte - 0.1).toFixed(2)) })
  const fonteMais = () => setPrefs({ fonte: Math.min(1.5, +(prefs.fonte + 0.1).toFixed(2)) })
  const origem: Origem = modo === 'lista' ? 'lista' : modo === 'caderno' ? 'caderno' : 'banco'

  // atalhos de teclado
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return
      if (document.querySelector('.drawer, .modal')) return
      const qid = doPag[foco]
      const q = qs?.get(qid)
      const est = estados[qid] || {}
      const set = (x: EstadoQ) => setEstados(s => ({ ...s, [qid]: x }))
      const k = e.key.toLowerCase()
      if (e.key === 'ArrowRight') { irPara(pag + 1); e.preventDefault() }
      else if (e.key === 'ArrowLeft') { irPara(pag - 1); e.preventDefault() }
      else if (e.key === 'ArrowDown' && per > 1) { const n = Math.min(doPag.length - 1, foco + 1); setFoco(n); document.getElementById(`q-${doPag[n]}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); e.preventDefault() }
      else if (e.key === 'ArrowUp' && per > 1) { const n = Math.max(0, foco - 1); setFoco(n); document.getElementById(`q-${doPag[n]}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); e.preventDefault() }
      else if (q && !est.resp && (/^[a-e]$/.test(k) || /^[1-5]$/.test(k))) {
        const key = /^[1-5]$/.test(k) ? 'abcde'[+k - 1] : k
        if (q.alternatives.some(a => a.key === key) && !(data.riscadas[qid] || []).includes(key)) set({ ...est, sel: key })
      } else if (q && (e.key === 'Enter' || e.key === ' ') && est.sel && !est.resp) {
        if (q.correct_key) responder(qid, est.sel, est.sel === q.correct_key, origem, lista?.id); set({ ...est, resp: est.sel }); e.preventDefault()
      } else if (q && k === 's' && est.resp) set({ ...est, sol: !est.sol })
      else if (e.key === '?') setAtalhos(true)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })

  const sessao = { r: Object.values(estados).filter(e => e.resp).length }
  const respondidasLista = lista ? lista.questoes.filter(q => data.tentativas.some(t => t.q === q && t.ref === lista.id)).length : 0

  if (modo === 'lista' && !lista) return <div className="page"><Empty title="Lista não encontrada" text="Ela pode ter sido excluída." action={<Link className="btn btn-primary" to="/listas">Ver minhas listas</Link>} /></div>
  if (!ids.length) {
    return (
      <div className="page">
        {modo === 'caderno'
          ? <Empty title="Nada para revisar hoje" text="Quando uma questão errada chegar no dia de revisão, ela aparece aqui." action={<Link className="btn btn-primary" to="/caderno-de-erros">Abrir o caderno de erros</Link>} />
          : <Empty title="Nenhuma questão aqui" text="Ajuste o filtro para encontrar questões." action={<Link className="btn btn-primary" to="/questoes">Voltar ao filtro</Link>} />}
      </div>
    )
  }

  return (
    <div className={`page${celular ? ' qfoco' : ''}`} ref={topo}>
      {celular ? (
        <BarraQuestao titulo={`Questão ${fmt(pag + 1)}`} sub={`de ${fmt(ids.length)}${lista ? ` · ${lista.nome}` : ''}`} onVoltar={voltar} onMapa={() => setMapa(true)}>
          <button className="icon-btn" aria-label="Diminuir letra" onClick={fonteMenos}><span style={{ fontWeight: 800, fontSize: 13 }}>A−</span></button>
          <button className="icon-btn" aria-label="Aumentar letra" onClick={fonteMais}><span style={{ fontWeight: 800, fontSize: 15 }}>A+</span></button>
        </BarraQuestao>
      ) : (<>
      <div className="row between wrap">
        <button className="link row" style={{ gap: 6 }} onClick={voltar}>
          <Icon name="chevronL" size={16} />{modo === 'lista' ? 'Minhas listas' : modo === 'caderno' ? 'Caderno de erros' : modo === 'favoritas' || modo === 'anotadas' ? 'Favoritas e anotações' : 'Voltar ao filtro'}
        </button>
        <div className="row wrap small" style={{ gap: 8 }}>
          <span className="pill">{fmt(ids.length)} questões</span>
          {lista && <span className="pill">{fmt(respondidasLista)} respondidas na lista</span>}
          {sessao.r > 0 && <span className="pill">Nesta sessão: {sessao.r} respondidas</span>}
        </div>
      </div>

      <div className="toolbar card" style={{ padding: '10px 14px' }}>
        {umaPorVez ? (
          <button className="btn btn-outline btn-sm" onClick={() => setMapa(true)} title="Ver todas as questões"><Icon name="listas" size={15} />Questão {fmt(pag + 1)} de {fmt(ids.length)}</button>
        ) : <Pager pag={pag} paginas={paginas} ir={irPara} />}
        <span className="sep hide-m" />
        <label className="row small hide-m" style={{ gap: 6 }}>
          Exibir
          <select className="select" style={{ width: 76, height: 34 }} value={per} onChange={e => { const n = +e.target.value; setPrefs({ porPagina: n }); setPag(Math.floor((pag * per) / n)) }}>
            {[1, 5, 10, 15, 20].map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        {modo === 'filtro' && (
          <label className="row small" style={{ gap: 6 }}>
            Ordem
            <select className="select" style={{ width: 150, height: 34 }} value={prefs.ordem} onChange={e => { setPrefs({ ordem: e.target.value as any }); setPag(0) }}>
              <option value="padrao">Por assunto</option>
              <option value="recentes">Mais recentes</option>
              <option value="antigas">Mais antigas</option>
              <option value="aleatoria">Aleatória</option>
            </select>
          </label>
        )}
        <span className="sep hide-m" />
        <button className="icon-btn" title="Diminuir letra" onClick={fonteMenos}><span style={{ fontWeight: 800, fontSize: 13 }}>A−</span></button>
        <button className="icon-btn" title="Aumentar letra" onClick={fonteMais}><span style={{ fontWeight: 800, fontSize: 15 }}>A+</span></button>
        <button className="icon-btn hide-m" title="Atalhos de teclado" onClick={() => setAtalhos(true)}><Icon name="keyboard" size={18} /></button>
        <div style={{ flex: 1 }} />
        <button className="btn btn-ghost btn-sm" onClick={() => setPdf(true)}><Icon name="download" size={15} />Baixar PDF</button>
        <button className="btn btn-ghost btn-sm" onClick={() => setAddTodas(true)}><Icon name="plus" size={15} />Página na lista</button>
      </div>
      </>)}

      {falha && <div className="alert alert-err mb-16">Não consegui carregar estas questões: {falha}</div>}
      {!qs && !falha && <Loading text="Carregando questões…" />}
      {qs && doPag.map((qid, i) => {
        const q = qs.get(qid)
        if (!q) return null
        return (
          <QuestionCard
            key={qid} idx={idx} q={q} num={pag * per + i + 1} origem={origem} refId={lista?.id}
            estado={estados[qid] || {}} setEstado={e => setEstados(s => ({ ...s, [qid]: e }))}
            focus={per > 1 && foco === i} onFocus={() => setFoco(i)}
            respostaNoRodape={umaPorVez} ferramentasNaBarra={celular}
          />
        )
      })}

      {qs && umaPorVez && (() => {
        const qid = doPag[0]
        const q = qs.get(qid)
        const est = estados[qid] || {}
        const responderAgora = () => {
          if (!q || !est.sel || est.resp) return
          if (q.correct_key) responder(qid, est.sel, est.sel === q.correct_key, origem, lista?.id)
          setEstados(s => ({ ...s, [qid]: { ...est, resp: est.sel } }))
        }
        return (
          <div className="qnav">
            <button className="qnav-seta" disabled={pag === 0} onClick={() => irPara(pag - 1)} aria-label="Questão anterior"><Icon name="chevronL" size={22} /></button>
            <button className="qnav-pos" onClick={() => setMapa(true)}>{fmt(pag + 1)} de {fmt(ids.length)}</button>
            {est.resp
              ? <button className="btn btn-primary qnav-main" disabled={pag >= paginas - 1} onClick={() => irPara(pag + 1)}>Próxima questão</button>
              : <button className="btn btn-primary qnav-main" disabled={!est.sel} onClick={responderAgora}>Responder</button>}
            <button className="qnav-seta" disabled={pag >= paginas - 1} onClick={() => irPara(pag + 1)} aria-label="Próxima questão"><Icon name="chevronR" size={22} /></button>
          </div>
        )
      })()}

      {mapa && (() => {
        const ult = lista ? statsLista(data, lista).ult : null
        return (
          <Sheet title={`${fmt(ids.length)} questões`} onClose={() => setMapa(false)}>
            {celular && modo === 'filtro' && (
              <label className="row small mb-16" style={{ gap: 8, padding: '0 10px' }}>
                Ordem
                <select className="select" style={{ flex: 1, height: 38 }} value={prefs.ordem} onChange={e => { setPrefs({ ordem: e.target.value as any }); setPag(0); setMapa(false) }}>
                  <option value="padrao">Por assunto</option>
                  <option value="recentes">Mais recentes</option>
                  <option value="antigas">Mais antigas</option>
                  <option value="aleatoria">Aleatória</option>
                </select>
              </label>
            )}
            <div className="row mb-16" style={{ gap: 8, padding: '0 10px' }}>
              <button className="btn btn-outline btn-sm" onClick={() => { setMapa(false); setPdf(true) }}><Icon name="download" size={15} />Baixar PDF</button>
              <button className="btn btn-ghost btn-sm" onClick={() => { setMapa(false); setAddTodas(true) }}><Icon name="plus" size={15} />Questão na lista</button>
            </div>
            <div className="qmapa-leg small muted"><span className="qm ok" /> certa <span className="qm err" /> errada <span className="qm" /> sem resposta</div>
            <div className="qmapa">
              {ids.map((qid, i) => {
                const e = estados[qid]
                const ok = e?.resp ? ultima.get(qid)?.ok : ult?.get(qid)
                const cls = ok === true ? ' ok' : ok === false ? ' err' : ''
                return <button key={qid} className={`qm${cls}${i === pag * per ? ' atual' : ''}`} onClick={() => { setMapa(false); irPara(Math.floor(i / per)) }}>{i + 1}</button>
              })}
            </div>
          </Sheet>
        )
      })()}

      {qs && !umaPorVez && (
        <div className="row between mt-16 mb-24">
          <button className="btn btn-outline" disabled={pag === 0} onClick={() => irPara(pag - 1)}><Icon name="chevronL" size={16} />Anterior</button>
          <Pager pag={pag} paginas={paginas} ir={irPara} />
          <button className="btn btn-primary" disabled={pag >= paginas - 1} onClick={() => irPara(pag + 1)}>Próxima<Icon name="chevronR" size={16} /></button>
        </div>
      )}

      {atalhos && (
        <Modal title="Atalhos de teclado" onClose={() => setAtalhos(false)}>
          <table className="table">
            <tbody>
              {[
                ['← →', 'Página anterior e próxima'],
                ['↑ ↓', 'Questão anterior e próxima na página'],
                ['A a E ou 1 a 5', 'Marcar alternativa'],
                ['Enter ou espaço', 'Responder'],
                ['S', 'Mostrar ou ocultar o comentário'],
                ['Esc', 'Fechar janelas'],
              ].map(([k, v]) => <tr key={k}><td><span className="kbd">{k}</span></td><td>{v}</td></tr>)}
            </tbody>
          </table>
        </Modal>
      )}
      {addTodas && <AddListaDrawer ids={doPag} onClose={() => setAddTodas(false)} />}
      {pdf && <PdfDrawer idx={idx} ids={ids} nome={titulo} onClose={() => setPdf(false)} />}
    </div>
  )
}

function Pager({ pag, paginas, ir }: { pag: number; paginas: number; ir: (p: number) => void }) {
  const [v, setV] = useState(String(pag + 1))
  useEffect(() => setV(String(pag + 1)), [pag])
  return (
    <span className="pager">
      <button className="icon-btn" disabled={pag === 0} onClick={() => ir(pag - 1)} aria-label="Anterior"><Icon name="chevronL" size={16} /></button>
      <input value={v} onChange={e => setV(e.target.value.replace(/\D/g, ''))} onBlur={() => ir((+v || 1) - 1)} onKeyDown={e => e.key === 'Enter' && ir((+v || 1) - 1)} aria-label="Página" />
      <span className="muted">de {fmt(paginas)}</span>
      <button className="icon-btn" disabled={pag >= paginas - 1} onClick={() => ir(pag + 1)} aria-label="Próxima"><Icon name="chevronR" size={16} /></button>
    </span>
  )
}
