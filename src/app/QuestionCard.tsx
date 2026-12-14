import { useState } from 'react'
import { Icon } from '@/ui/Icon'
import { useToast } from '@/ui/kit'
import { MOTIVOS, Motivo, Origem, useStore } from '@/lib/store'
import { QIndex, Question, rotuloProva } from '@/lib/qindex'
import { AddListaDrawer, FlashcardDrawer, HistoricoModal } from './modais'

export interface EstadoQ { sel?: string; resp?: string; sol?: boolean }

export function QuestionCard({ idx, q, num, origem, refId, estado, setEstado, focus, onFocus, modoProva, respostaNoRodape }: {
  idx: QIndex; q: Question; num: number; origem: Origem; refId?: string
  estado: EstadoQ; setEstado: (e: EstadoQ) => void; focus?: boolean; onFocus?: () => void
  /** no simulado: só marca, sem corrigir */
  modoProva?: boolean
  /** uma questão por vez: o botão Responder fica na barra fixa de baixo */
  respostaNoRodape?: boolean
}) {
  const { data, riscar, responder, marcarMotivo, ultima } = useStore()
  const toast = useToast()
  const row = idx.byId.get(q.id)
  const [topicos, setTopicos] = useState(false)
  const [modal, setModal] = useState<null | 'lista' | 'fc' | 'hist'>(null)
  const riscadas = data.riscadas[q.id] || []
  const respondida = !!estado.resp && !modoProva
  const certa = estado.resp === q.correct_key
  const prova = row ? rotuloProva(idx, row) : { inst: null, ano: null, fin: null }
  const ult = ultima.get(q.id)
  const item = data.caderno[q.id]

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
          <button className="qid" onClick={() => { navigator.clipboard?.writeText(q.id); toast('ID copiado') }} title="Copiar ID">ID {q.id}</button>
          {!modoProva && <button className="icon-btn" title="Adicionar à lista" onClick={() => setModal('lista')}><Icon name="plus" size={18} /></button>}
          <button className={`icon-btn${topicos ? ' on' : ''}`} title="Exibir assunto" onClick={() => setTopicos(t => !t)}><Icon name="tag" size={17} /></button>
          {!modoProva && <button className="icon-btn" title="Histórico" onClick={() => setModal('hist')}><Icon name="history" size={17} /></button>}
        </div>
      </div>

      {topicos && row && (
        <div className="crumbs mb-16">
          {idx.subjects[row.subj].path.map((p, i, a) => (
            <span key={i} className="row" style={{ gap: 6 }}><span className="chip chip-gold">{p}</span>{i < a.length - 1 && <span className="sep">›</span>}</span>
          ))}
        </div>
      )}

      <div className="qtext">{q.statement}</div>
      {q.image_url && <img className="qimg" src={q.image_url} alt="Imagem da questão" loading="lazy" />}

      <div className="alts" role="radiogroup">
        {q.alternatives.map(a => {
          const k = a.key
          const cls = ['alt']
          if (estado.sel === k && !respondida) cls.push('sel')
          if (modoProva && estado.resp === k) cls.push('sel')
          if (riscadas.includes(k) && !(respondida && k === q.correct_key)) cls.push('struck')
          if (respondida) { cls.push('locked'); if (k === q.correct_key) cls.push('right'); else if (k === estado.resp) cls.push('wrong') }
          return (
            <div key={k} className={cls.join(' ')} onClick={() => escolher(k)} role="radio" aria-checked={estado.sel === k}>
              <span className="letter">{k.toUpperCase()}</span>
              <span className="txt">{a.text}</span>
              {!respondida && (
                <button className="scissors" title="Riscar alternativa" onClick={e => { e.stopPropagation(); riscar(q.id, k); if (estado.sel === k) setEstado({ ...estado, sel: undefined }) }}>
                  <Icon name="scissors" size={16} />
                </button>
              )}
            </div>
          )
        })}
      </div>

      {!modoProva && (
        <div className="qactions">
          {!respondida ? (
            !respostaNoRodape && <button className="btn btn-primary" disabled={!estado.sel} onClick={enviar}>Responder</button>
          ) : (
            <span className={`chip ${certa ? 'chip-ok' : 'chip-err'}`} style={{ fontSize: 14, padding: '8px 14px' }}>
              <Icon name={certa ? 'check' : 'x'} size={15} stroke={3} />{certa ? 'Resposta certa' : `Resposta errada · gabarito ${q.correct_key.toUpperCase()}`}
            </span>
          )}
          {(respondida || estado.sol) && q.explanation && (
            <button className="btn btn-outline btn-sm" onClick={() => setEstado({ ...estado, sol: !estado.sol })}>
              <Icon name="eye" size={15} />{estado.sol ? 'Ocultar comentário' : 'Ver comentário'}
            </button>
          )}
          {respondida && <button className="btn btn-ghost btn-sm" onClick={() => setModal('fc')}><Icon name="flashcards" size={15} />Virar flashcard</button>}
          <div style={{ flex: 1 }} />
          {!respondida && q.explanation && <button className="link small" onClick={() => setEstado({ ...estado, sol: !estado.sol })}>{estado.sol ? 'Ocultar' : 'Ver'} comentário sem responder</button>}
        </div>
      )}

      {respondida && !certa && item && !item.dominadaEm && <Motivos q={q.id} motivo={item.motivo} nota={item.nota} marcar={marcarMotivo} />}

      {estado.sol && q.explanation && !modoProva && (
        <div className="solution">
          <h5>Comentário · gabarito {q.correct_key.toUpperCase()}</h5>
          {q.explanation}
        </div>
      )}

      {modal === 'lista' && <AddListaDrawer ids={[q.id]} onClose={() => setModal(null)} />}
      {modal === 'fc' && <FlashcardDrawer inicial={{ origemQ: q.id, deck: row ? idx.areaOf(row).esp : 'Meus flashcards' }} onClose={() => setModal(null)} />}
      {modal === 'hist' && <HistoricoModal q={q.id} onClose={() => setModal(null)} />}
    </article>
  )
}

function Motivos({ q, motivo, nota, marcar }: { q: string; motivo?: Motivo; nota?: string; marcar: (q: string, m?: Motivo, n?: string) => void }) {
  const [txt, setTxt] = useState(nota || '')
  return (
    <div className="motivos">
      <div className="title">Foi para o caderno de erros. Por que você errou?</div>
      <div className="row wrap" style={{ gap: 6 }}>
        {(Object.keys(MOTIVOS) as Motivo[]).map(m => (
          <button key={m} className={`chip chip-click${motivo === m ? ' on' : ''}`} onClick={() => marcar(q, motivo === m ? undefined : m)}>{MOTIVOS[m]}</button>
        ))}
      </div>
      <input className="input mt-8" placeholder="Anotação para a revisão (opcional)" value={txt} onChange={e => setTxt(e.target.value)} onBlur={() => marcar(q, motivo, txt)} />
    </div>
  )
}
