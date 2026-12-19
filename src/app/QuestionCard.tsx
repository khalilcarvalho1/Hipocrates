import { useEffect, useState } from 'react'
import { Icon } from '@/ui/Icon'
import { Origem, useStore } from '@/lib/store'
import { QIndex, Question, rotuloProva } from '@/lib/qindex'
import { AddListaDrawer, AvisoModal, FlashcardDrawer, HistoricoModal } from './modais'
import { Comentario, Estatistica, comentarioDe, estatisticaDe } from '@/lib/extras'
import { PainelCaderno } from './TiposErro'
import { NaBarraDeFerramentas } from '@/ui/Foco'

export interface EstadoQ { sel?: string; resp?: string; sol?: boolean }

export function QuestionCard({ idx, q, num, origem, refId, estado, setEstado, focus, onFocus, modoProva, respostaNoRodape, ferramentasNaBarra }: {
  idx: QIndex; q: Question; num: number; origem: Origem; refId?: string
  estado: EstadoQ; setEstado: (e: EstadoQ) => void; focus?: boolean; onFocus?: () => void
  /** no simulado: só marca, sem corrigir */
  modoProva?: boolean
  /** uma questão por vez: o botão Responder fica na barra fixa de baixo */
  respostaNoRodape?: boolean
  /** celular: os botões da questão vão para a barra fixa de cima */
  ferramentasNaBarra?: boolean
}) {
  const { data, riscar, responder, ultima, alternarFavorita, anotar } = useStore()
  const row = idx.byId.get(q.id)
  const [topicos, setTopicos] = useState(false)
  const [modal, setModal] = useState<null | 'lista' | 'fc' | 'hist' | 'aviso'>(null)
  const favorita = !!data.favoritas[q.id]
  const nota = data.anotacoes[q.id]
  const [editNota, setEditNota] = useState(false)
  const [textoNota, setTextoNota] = useState('')
  const provaId = row && row.prova >= 0 ? idx.provas[row.prova] : undefined
  // comentário próprio (arquivo por prova) quando a questão não traz um
  const [proprio, setProprio] = useState<Comentario | undefined>()
  useEffect(() => {
    let vivo = true
    if (!q.explanation) comentarioDe(provaId, row?.id ?? q.id).then(c => vivo && setProprio(c))
    return () => { vivo = false }
  }, [q.id, q.explanation, provaId, row?.id])
  const comentario: Comentario | undefined = q.explanation ? { texto: q.explanation } : proprio
  const riscadas = data.riscadas[q.id] || []
  const respondida = !!estado.resp && !modoProva
  const anulada = !q.correct_key
  const certa = !anulada && estado.resp === q.correct_key
  const prova = row ? rotuloProva(idx, row) : { inst: null, ano: null, fin: null }
  const ult = ultima.get(q.id)
  // como os alunos responderam: só depois de responder
  const [est, setEst] = useState<Estatistica | null>(null)
  useEffect(() => {
    if (!respondida) return
    let vivo = true
    estatisticaDe(row?.id ?? q.id, true).then(e => vivo && setEst(e))
    return () => { vivo = false }
  }, [respondida, q.id, row?.id])
  const pctLetra = (k: string) => (est && est.total ? Math.round((100 * (est.porLetra[k] || 0)) / est.total) : null)

  const escolher = (k: string) => {
    if (respondida) return
    if (riscadas.includes(k)) return
    setEstado({ ...estado, sel: k, ...(modoProva ? { resp: k } : {}) })
  }
  const enviar = () => {
    if (!estado.sel || respondida) return
    responder(q.id, estado.sel, estado.sel === q.correct_key, origem, refId)
    setEstado({ ...estado, resp: estado.sel })
  }

  return (
    <article className={`card qcard${focus ? ' focus' : ''}`} onMouseDown={onFocus} id={`q-${q.id}`} style={{ ['--fs' as any]: data.prefs.fonte }}>
      <div className="qhead">
        <div className="row wrap" style={{ gap: 8 }}>
          <span className="qnum">{num}</span>
          {prova.inst && <span className="pill">{prova.inst}</span>}
          {prova.ano && <span className="pill">{prova.ano}</span>}
          {prova.fin && <span className="pill">{prova.fin}</span>}
          {!prova.inst && <span className="pill">Questão autoral</span>}
          {row?.anulada && <span className="chip chip-err">Anulada</span>}
          {ult && !modoProva && <span className={`chip ${ult.ok ? 'chip-ok' : 'chip-err'}`} title="Sua última tentativa">{ult.ok ? 'Você acertou' : 'Você errou'}</span>}
        </div>
        <div className="row" style={{ gap: 4 }}>
          <NaBarraDeFerramentas ativo={ferramentasNaBarra}>
            {!modoProva && <button className="icon-btn" title="Adicionar à lista" aria-label="Adicionar à lista" onClick={() => setModal('lista')}><Icon name="plus" size={18} /></button>}
            {!modoProva && <button className={`icon-btn${topicos ? ' on' : ''}`} title="Exibir assunto" aria-label="Exibir assunto" onClick={() => setTopicos(t => !t)}><Icon name="tag" size={17} /></button>}
            {!modoProva && <button className={`icon-btn${favorita ? ' on fav' : ''}`} title={favorita ? 'Tirar das favoritas' : 'Marcar como favorita'} aria-label={favorita ? 'Tirar das favoritas' : 'Marcar como favorita'} aria-pressed={favorita} onClick={() => alternarFavorita(q.id)}><Icon name="star" size={17} cheio={favorita} /></button>}
            {!modoProva && <button className={`icon-btn${nota ? ' on' : ''}`} title={nota ? 'Editar anotação' : 'Escrever anotação'} aria-label="Anotação" onClick={() => { setTextoNota(nota?.texto || ''); setEditNota(true) }}><Icon name="note" size={17} /></button>}
            {!modoProva && <button className="icon-btn" title="Histórico" aria-label="Histórico" onClick={() => setModal('hist')}><Icon name="history" size={17} /></button>}
            {!modoProva && <button className="icon-btn" title="Avisar erro nesta questão" aria-label="Avisar erro nesta questão" onClick={() => setModal('aviso')}><Icon name="flag" size={17} /></button>}
            {respondida && comentario && ferramentasNaBarra && (
              <button className={`icon-btn${estado.sol ? ' on' : ''}`} title="Comentário" aria-label={estado.sol ? 'Ocultar comentário' : 'Ver comentário'} onClick={() => setEstado({ ...estado, sol: !estado.sol })}><Icon name="text" size={17} /></button>
            )}
          </NaBarraDeFerramentas>
        </div>
      </div>

      {topicos && row && !modoProva && (
        <div className="crumbs mb-16">
          {idx.subjects[row.subj].path.map((p, i, a) => (
            <span key={i} className="row" style={{ gap: 6 }}><span className="chip chip-gold">{p}</span>{i < a.length - 1 && <span className="sep">›</span>}</span>
          ))}
        </div>
      )}

      <div className="qtext">{q.statement}</div>
      {(q.images?.length ? q.images : q.image_url ? [q.image_url] : []).map((src, i, todas) => (
        <img key={src} className="qimg" src={src} alt={todas.length > 1 ? `Imagem ${i + 1} da questão` : 'Imagem da questão'} loading="lazy" />
      ))}

      <div className="alts" role="radiogroup">
        {q.alternatives.map(a => {
          const k = a.key
          const cls = ['alt']
          if (estado.sel === k && !respondida) cls.push('sel')
          if (modoProva && estado.resp === k) cls.push('sel')
          if (riscadas.includes(k) && !(respondida && k === q.correct_key)) cls.push('struck')
          if (respondida) { cls.push('locked'); if (anulada) { if (k === estado.resp) cls.push('sel') } else if (k === q.correct_key) cls.push('right'); else if (k === estado.resp) cls.push('wrong') }
          return (
            <div key={k} className={cls.join(' ')} onClick={() => escolher(k)} role="radio" aria-checked={estado.sel === k}>
              <span className="letter">{k.toUpperCase()}</span>
              <span className="txt">{a.text}</span>
              {respondida && pctLetra(k) !== null && <span className="alt-pct" title="Alunos que marcaram esta letra">{pctLetra(k)}%</span>}
              {!respondida && (
                <button className="scissors" title="Riscar alternativa" onClick={e => { e.stopPropagation(); riscar(q.id, k); if (estado.sel === k) setEstado({ ...estado, sel: undefined }) }}>
                  <Icon name="scissors" size={16} />
                </button>
              )}
            </div>
          )
        })}
      </div>

      {respondida && est && est.total > 0 && (
        <p className="muted small qest"><Icon name="chart" size={14} /> {est.total === 1 ? '1 resposta de aluno até agora' : `${est.total.toLocaleString('pt-BR')} respostas de alunos`}{est.total >= 20 && !anulada ? ` · ${pctLetra(q.correct_key)}% acertaram` : ''}</p>
      )}

      {!modoProva && (editNota ? (
        <div className="qnota">
          <textarea className="input" rows={4} maxLength={4000} autoFocus value={textoNota} placeholder="Sua anotação sobre esta questão (só você vê)" onChange={e => setTextoNota(e.target.value)} />
          <div className="row mt-8" style={{ gap: 8 }}>
            <button className="btn btn-primary btn-sm" onClick={() => { anotar(q.id, textoNota); setEditNota(false) }}>Salvar anotação</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditNota(false)}>Cancelar</button>
            {nota && <button className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={() => { anotar(q.id, ''); setEditNota(false) }}><Icon name="trash" size={14} />Apagar</button>}
          </div>
        </div>
      ) : nota ? (
        <button className="qnota qnota-ver" onClick={() => { setTextoNota(nota.texto); setEditNota(true) }}>
          <span className="eyebrow"><Icon name="note" size={13} /> Sua anotação</span>
          <span className="qnota-txt">{nota.texto}</span>
        </button>
      ) : null)}

      {!modoProva && (
        <div className="qactions">
          {!respondida ? (
            !respostaNoRodape && <button className="btn btn-primary" disabled={!estado.sel} onClick={enviar}>Responder</button>
          ) : (
            anulada ? (
              <span className="chip chip-gold" style={{ fontSize: 14, padding: '8px 14px' }}>
                Questão anulada pela banca · não conta como acerto nem erro
              </span>
            ) : (
              <span className={`chip ${certa ? 'chip-ok' : 'chip-err'}`} style={{ fontSize: 14, padding: '8px 14px' }}>
                <Icon name={certa ? 'check' : 'x'} size={15} stroke={3} />{certa ? 'Resposta certa' : `Resposta errada · gabarito ${q.correct_key.toUpperCase()}`}
              </span>
            )
          )}
          {respondida && comentario && (
            <button className="btn btn-outline btn-sm" onClick={() => setEstado({ ...estado, sol: !estado.sol })}>
              <Icon name="eye" size={15} />{estado.sol ? 'Ocultar comentário' : 'Ver comentário'}
            </button>
          )}
          {respondida && <button className="btn btn-ghost btn-sm" onClick={() => setModal('fc')}><Icon name="flashcards" size={15} />Virar flashcard</button>}
          <div style={{ flex: 1 }} />
        </div>
      )}

      {respondida && !anulada && <PainelCaderno key={q.id} q={q.id} certa={certa} />}

      {respondida && estado.sol && comentario && !modoProva && (
        <div className="solution">
          <h5>{anulada ? 'Comentário · questão anulada' : `Comentário · gabarito ${q.correct_key.toUpperCase()}`}</h5>
          {comentario.texto}
          {!!comentario.referencias?.length && (
            <div className="solution-refs">
              <div className="eyebrow">Referências</div>
              <ul>{comentario.referencias.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </div>
          )}
        </div>
      )}

      {modal === 'lista' && <AddListaDrawer ids={[q.id]} onClose={() => setModal(null)} />}
      {modal === 'fc' && <FlashcardDrawer inicial={{ origemQ: q.id, deck: row ? idx.areaOf(row).esp : 'Meus flashcards' }} onClose={() => setModal(null)} />}
      {modal === 'hist' && <HistoricoModal q={q.id} onClose={() => setModal(null)} />}
      {modal === 'aviso' && <AvisoModal q={row?.id ?? q.id} onClose={() => setModal(null)} />}
    </article>
  )
}
