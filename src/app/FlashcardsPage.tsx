import { useMemo, useState } from 'react'
import { Icon } from '@/ui/Icon'
import { Empty, Modal, fmt, useToast } from '@/ui/kit'
import { usePageTitle } from '@/ui/Shell'
import { hoje, useStore } from '@/lib/store'
import { useBaseFlashcards } from '@/lib/flashcards'
import { SRSQuality, calculateSM2, initSRSCard } from '@/hooks/useSRS'
import { FlashcardDrawer } from './modais'

interface Card { id: string; frente: string; verso: string; deck: string; base: boolean }

const NOTAS: { q: SRSQuality; label: string; cls: string }[] = [
  { q: 0, label: 'Errei', cls: 'g0' },
  { q: 1, label: 'Difícil', cls: '' },
  { q: 2, label: 'Bom', cls: '' },
  { q: 3, label: 'Fácil', cls: 'g3' },
]

export function FlashcardsPage() {
  usePageTitle('Flashcards', 'Revisão espaçada dos pontos que você quer guardar')
  const { data, excluirFlashcard } = useStore()
  const base = useBaseFlashcards()
  const toast = useToast()
  const [aba, setAba] = useState<'baralhos' | 'meus'>('baralhos')
  const [sessao, setSessao] = useState<Card[] | null>(null)
  const [editar, setEditar] = useState<null | { id?: string }>(null)
  const [apagar, setApagar] = useState<string | null>(null)
  const h = hoje()

  const todos: Card[] = useMemo(() => [
    ...data.flashcards.map(f => ({ id: f.id, frente: f.frente, verso: f.verso, deck: f.deck, base: false })),
    ...base.map(b => ({ id: b.id, frente: b.frente, verso: b.verso, deck: b.deck, base: true })),
  ], [data.flashcards, base])

  const vence = (c: Card) => !data.srs[c.id] || data.srs[c.id].due_date <= h
  const decks = useMemo(() => {
    const m = new Map<string, Card[]>()
    for (const c of todos) { if (!m.has(c.deck)) m.set(c.deck, []); m.get(c.deck)!.push(c) }
    return [...m.entries()].map(([nome, cards]) => ({
      nome, cards, hoje: cards.filter(vence).length, novos: cards.filter(c => !data.srs[c.id]).length,
      proprio: cards.some(c => !c.base),
    })).sort((a, b) => b.hoje - a.hoje)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todos, data.srs])
  const totalHoje = todos.filter(vence).length
  const revisadasHoje = data.revisoesFc.filter(r => r.slice(0, 10) === h || new Date(r).toDateString() === new Date().toDateString()).length

  if (sessao) return <Revisao cards={sessao} sair={() => setSessao(null)} />

  return (
    <div className="page">
      <div className="band mb-24">
        <div className="row between wrap" style={{ gap: 16 }}>
          <div>
            <div className="eyebrow" style={{ color: '#e6c57d' }}>Hoje</div>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#fff', marginTop: 4 }}>{totalHoje ? `${totalHoje} flashcards para revisar` : 'Tudo revisado por hoje'}</div>
            <div style={{ color: '#b8c0d4', marginTop: 4 }}>{revisadasHoje} revisões feitas hoje · {fmt(todos.length)} flashcards no total</div>
          </div>
          <div className="row wrap">
            <button className="btn btn-outline" onClick={() => setEditar({})}><Icon name="plus" size={16} />Novo flashcard</button>
            <button className="btn btn-primary btn-lg" disabled={!totalHoje} onClick={() => setSessao(todos.filter(vence))}><Icon name="play" size={18} />Revisar agora</button>
          </div>
        </div>
      </div>

      <div className="tabs mb-16" style={{ background: 'transparent', paddingLeft: 0 }}>
        <button className={`tab${aba === 'baralhos' ? ' active' : ''}`} onClick={() => setAba('baralhos')}>Baralhos</button>
        <button className={`tab${aba === 'meus' ? ' active' : ''}`} onClick={() => setAba('meus')}>Meus flashcards ({data.flashcards.length})</button>
      </div>

      {aba === 'baralhos' && (
        !decks.length ? <Empty title="Nenhum baralho ainda" text="Crie flashcards a partir das questões que você resolve ou do botão Novo flashcard." /> : (
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
            {decks.map(d => (
              <div key={d.nome} className="card card-pad">
                <div className="row between">
                  <div className="row" style={{ gap: 8 }}><Icon name="flashcards" size={20} /><b>{d.nome}</b></div>
                  {d.proprio && <span className="chip chip-gold">Seu</span>}
                </div>
                <div className="row mt-12" style={{ gap: 18 }}>
                  <div><div className="muted small">Para hoje</div><div style={{ fontSize: 22, fontWeight: 800, color: 'var(--gold-2)' }}>{d.hoje}</div></div>
                  <div><div className="muted small">Novos</div><div style={{ fontSize: 22, fontWeight: 800 }}>{d.novos}</div></div>
                  <div><div className="muted small">Total</div><div style={{ fontSize: 22, fontWeight: 800 }}>{d.cards.length}</div></div>
                </div>
                <div className="row mt-16" style={{ gap: 8 }}>
                  <button className="btn btn-primary btn-sm" disabled={!d.hoje} onClick={() => setSessao(d.cards.filter(vence))}>Revisar</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setSessao(d.cards)}>Estudar todos</button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {aba === 'meus' && (
        !data.flashcards.length ? (
          <Empty title="Você ainda não criou flashcards" text="Depois de responder uma questão, use Virar flashcard para guardar o ponto principal com as suas palavras." action={<button className="btn btn-primary" onClick={() => setEditar({})}>Criar o primeiro</button>} />
        ) : (
          <div className="card" style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Frente</th><th className="hide-m">Baralho</th><th className="hide-m">Próxima revisão</th><th /></tr></thead>
              <tbody>
                {data.flashcards.map(f => (
                  <tr key={f.id}>
                    <td style={{ maxWidth: 420 }}><div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.frente}</div><div className="muted small" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.verso}</div></td>
                    <td className="hide-m">{f.deck}</td>
                    <td className="hide-m muted">{data.srs[f.id]?.due_date.split('-').reverse().join('/') || 'Hoje'}</td>
                    <td>
                      <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                        <button className="icon-btn" onClick={() => setEditar({ id: f.id })} aria-label="Editar"><Icon name="edit" size={16} /></button>
                        <button className="icon-btn" onClick={() => setApagar(f.id)} aria-label="Excluir"><Icon name="trash" size={16} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {editar && <FlashcardDrawer inicial={editar.id ? data.flashcards.find(f => f.id === editar.id) : undefined} onClose={() => setEditar(null)} />}
      {apagar && (
        <Modal title="Excluir flashcard?" onClose={() => setApagar(null)} footer={<>
          <button className="btn btn-ghost" onClick={() => setApagar(null)}>Cancelar</button>
          <button className="btn btn-danger" onClick={() => { excluirFlashcard(apagar); setApagar(null); toast('Flashcard excluído') }}>Excluir</button>
        </>}><p>Ele sai do baralho e da revisão.</p></Modal>
      )}
    </div>
  )
}

function Revisao({ cards, sair }: { cards: Card[]; sair: () => void }) {
  const { data, avaliarFlashcard } = useStore()
  const [fila] = useState(() => cards.slice())
  const [i, setI] = useState(0)
  const [verso, setVerso] = useState(false)
  const [placar, setPlacar] = useState({ ok: 0, err: 0 })
  usePageTitle('Revisão de flashcards', `${Math.min(i + 1, fila.length)} de ${fila.length}`)

  const c = fila[i]
  const previa = (q: SRSQuality) => {
    const n = calculateSM2(data.srs[c.id] || { ...initSRSCard(), due_date: hoje() }, q)
    return n.interval <= 1 ? '1 dia' : `${n.interval} dias`
  }
  const avaliar = (q: SRSQuality) => {
    avaliarFlashcard(c.id, q)
    setPlacar(p => (q >= 2 ? { ...p, ok: p.ok + 1 } : { ...p, err: p.err + 1 }))
    setVerso(false); setI(x => x + 1)
  }

  if (!c) {
    return (
      <div className="page page-narrow">
        <Empty title="Revisão concluída" text={`${placar.ok} lembrou bem · ${placar.err} para reforçar. Os cards voltam na data certa de cada um.`} action={<button className="btn btn-primary" onClick={sair}>Voltar aos baralhos</button>} />
      </div>
    )
  }

  return (
    <div className="page page-narrow" onKeyDown={e => { if (e.key === ' ') { setVerso(v => !v); e.preventDefault() } }} tabIndex={-1}>
      <div className="row between mb-16">
        <button className="link row" style={{ gap: 6 }} onClick={sair}><Icon name="chevronL" size={16} />Baralhos</button>
        <span className="pill">{c.deck}</span>
        <span className="muted small">{i + 1} de {fila.length}</span>
      </div>
      <div className="progress mb-16"><div style={{ width: `${(i / fila.length) * 100}%` }} /></div>
      <div className="flip mb-16" onClick={() => setVerso(v => !v)}>
        <div className={`flip-inner${verso ? ' back' : ''}`}>
          <div className="flip-face"><span className="lbl">Pergunta</span>{c.frente}</div>
          <div className="flip-face verso"><span className="lbl">Resposta</span>{c.verso}</div>
        </div>
      </div>
      {!verso ? (
        <button className="btn btn-primary btn-block btn-lg" onClick={() => setVerso(true)}>Mostrar resposta</button>
      ) : (
        <div className="grade">
          {NOTAS.map(n => <button key={n.q} className={n.cls} onClick={() => avaliar(n.q)}>{n.label}<span>volta em {previa(n.q)}</span></button>)}
        </div>
      )}
    </div>
  )
}
