import { useMemo, useState } from 'react'
import { Icon } from '@/ui/Icon'
import { Drawer, Modal, dataHora, fmt, useToast } from '@/ui/kit'
import { Flashcard, useStore } from '@/lib/store'
import { MAX_QUESTOES } from './CriarDrawer'
import { useAuthContext } from '@/contexts/AuthContext'
import { TIPOS_AVISO, enviarAviso } from '@/lib/extras'

/** Adicionar uma ou mais questões a uma lista existente ou a uma nova. */
export function AddListaDrawer({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const { data, editarLista, criarLista } = useStore()
  const toast = useToast()
  const [nova, setNova] = useState('')
  const listas = data.listas.filter(l => l.tipo === 'lista')

  const adicionar = (id: string) => {
    const l = data.listas.find(x => x.id === id)!
    const novas = ids.filter(q => !l.questoes.includes(q))
    if (l.questoes.length + novas.length > MAX_QUESTOES) { toast(`A lista passaria de ${MAX_QUESTOES} questões`); return }
    editarLista(id, { questoes: [...l.questoes, ...novas] })
    toast(novas.length ? `Adicionada a “${l.nome}”` : 'Já estava nessa lista')
    onClose()
  }
  const criar = () => {
    if (!nova.trim()) return
    criarLista({ nome: nova.trim().slice(0, 100), pasta: null, questoes: ids, tipo: 'lista' })
    toast(`Lista “${nova.trim()}” criada`)
    onClose()
  }

  return (
    <Drawer title="Adicionar à lista" onClose={onClose} width={440}>
      <div className="field">
        <span>Nova lista</span>
        <div className="row">
          <input className="input" placeholder="Nome da lista" value={nova} maxLength={100} onChange={e => setNova(e.target.value)} onKeyDown={e => e.key === 'Enter' && criar()} />
          <button className="btn btn-primary" onClick={criar} disabled={!nova.trim()}>Criar</button>
        </div>
      </div>
      <div className="field">
        <span>Minhas listas</span>
        {!listas.length && <p className="muted small">Você ainda não tem listas.</p>}
        {listas.map(l => {
          const tem = ids.every(q => l.questoes.includes(q))
          return (
            <button key={l.id} className="opt" style={{ width: '100%', border: 0, background: 'transparent', color: 'inherit', textAlign: 'left' }} onClick={() => adicionar(l.id)}>
              <Icon name="listas" size={17} />
              <span>{l.nome}</span>
              <span className="count">{tem ? 'já tem' : `${fmt(l.questoes.length)} questões`}</span>
            </button>
          )
        })}
      </div>
    </Drawer>
  )
}

/** Criar ou editar um flashcard próprio. */
export function FlashcardDrawer({ inicial, onClose }: { inicial?: Partial<Flashcard>; onClose: () => void }) {
  const { data, criarFlashcard, editarFlashcard } = useStore()
  const toast = useToast()
  const [frente, setFrente] = useState(inicial?.frente || '')
  const [verso, setVerso] = useState(inicial?.verso || '')
  const [deck, setDeck] = useState(inicial?.deck || 'Meus flashcards')
  const decks = useMemo(() => [...new Set(['Meus flashcards', ...data.flashcards.map(f => f.deck)])], [data.flashcards])
  const editando = !!inicial?.id

  const salvar = () => {
    if (!frente.trim() || !verso.trim()) return
    if (editando) editarFlashcard(inicial!.id!, { frente: frente.trim(), verso: verso.trim(), deck: deck.trim() || 'Meus flashcards' })
    else criarFlashcard({ frente: frente.trim(), verso: verso.trim(), deck: deck.trim() || 'Meus flashcards', origemQ: inicial?.origemQ })
    toast(editando ? 'Flashcard salvo' : 'Flashcard criado. Ele entra na revisão de hoje.')
    onClose()
  }

  return (
    <Drawer
      title={editando ? 'Editar flashcard' : 'Novo flashcard'} onClose={onClose} width={520}
      footer={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={salvar} disabled={!frente.trim() || !verso.trim()}>Salvar</button>
      </>}
    >
      {inicial?.origemQ && <div className="alert alert-gold mb-16">Feito a partir da questão {inicial.origemQ}. Escreva com as suas palavras o ponto que você quer lembrar.</div>}
      <label className="field"><span>Frente (pergunta)</span><textarea className="textarea" rows={4} value={frente} onChange={e => setFrente(e.target.value)} autoFocus /></label>
      <label className="field"><span>Verso (resposta)</span><textarea className="textarea" rows={6} value={verso} onChange={e => setVerso(e.target.value)} /></label>
      <label className="field">
        <span>Baralho</span>
        <input className="input" list="decks" value={deck} onChange={e => setDeck(e.target.value)} />
        <datalist id="decks">{decks.map(d => <option key={d} value={d} />)}</datalist>
      </label>
    </Drawer>
  )
}

/** Histórico de tentativas de uma questão. */
export function HistoricoModal({ q, onClose }: { q: string; onClose: () => void }) {
  const { data } = useStore()
  const ts = data.tentativas.filter(t => t.q === q).slice().reverse()
  const ORIG: Record<string, string> = { banco: 'Banco', lista: 'Lista', simulado: 'Simulado', caderno: 'Caderno de erros' }
  return (
    <Modal title={`Histórico da questão ${q}`} onClose={onClose}>
      {!ts.length ? <p className="muted">Você ainda não respondeu esta questão.</p> : (
        <table className="table">
          <thead><tr><th>Data</th><th>Resposta</th><th>Resultado</th><th>Onde</th></tr></thead>
          <tbody>
            {ts.map((t, i) => (
              <tr key={i}>
                <td>{dataHora(t.em)}</td>
                <td><b>{t.alt.toUpperCase()}</b></td>
                <td>{t.ok ? <span className="chip chip-ok">Certa</span> : <span className="chip chip-err">Errada</span>}</td>
                <td className="muted">{ORIG[t.origem]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  )
}

/** Avisar um erro na questão: vira uma fila para revisar. */
export function AvisoModal({ q, onClose }: { q: string; onClose: () => void }) {
  const { user } = useAuthContext()
  const toast = useToast()
  const [tipo, setTipo] = useState('')
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const enviar = async () => {
    if (!user || !tipo) return
    setEnviando(true); setErro(null)
    const e = await enviarAviso(user.id, q, tipo, texto)
    setEnviando(false)
    if (e) { setErro(e); return }
    toast('Aviso enviado. Obrigado!')
    onClose()
  }
  return (
    <Modal title="Avisar erro nesta questão" onClose={onClose}
      footer={user ? <button className="btn btn-primary" disabled={!tipo || enviando} onClick={enviar}>{enviando ? 'Enviando…' : 'Enviar aviso'}</button> : undefined}>
      {!user ? (
        <p className="muted">Entre na sua conta para avisar um erro. Assim dá para saber quem viu o problema e responder depois.</p>
      ) : (<>
        <p className="muted small mb-16">Questão {q}. O aviso vai para a revisão do banco.</p>
        <div className="field">
          <span>O que está errado?</span>
          {TIPOS_AVISO.map(t => (
            <label key={t.id} className="opt" style={{ cursor: 'pointer' }}>
              <input type="radio" name="tipo-aviso" checked={tipo === t.id} onChange={() => setTipo(t.id)} />
              <span>{t.label}</span>
            </label>
          ))}
        </div>
        <div className="field">
          <span>Detalhes (opcional)</span>
          <textarea className="input" rows={3} maxLength={1000} value={texto} onChange={e => setTexto(e.target.value)} placeholder="Ex.: o gabarito oficial definitivo é B" />
        </div>
        {erro && <div className="alert alert-err">{erro}</div>}
      </>)}
    </Modal>
  )
}
