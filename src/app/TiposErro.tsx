import { useState } from 'react'
import { Icon } from '@/ui/Icon'
import { useToast } from '@/ui/kit'
import { listaMotivos, useStore } from '@/lib/store'

/** Chips com os tipos de erro (prontos e do aluno) e um campo para criar um tipo novo. */
export function ChipsTipoErro({ valor, onChange, permitirCriar = true }: {
  valor?: string; onChange: (id?: string) => void; permitirCriar?: boolean
}) {
  const { data, criarMotivo } = useStore()
  const [criando, setCriando] = useState(false)
  const [nome, setNome] = useState('')
  const salvar = () => {
    const n = nome.trim()
    if (!n) { setCriando(false); return }
    const m = criarMotivo(n)
    onChange(m.id)
    setNome(''); setCriando(false)
  }
  return (
    <div className="row wrap" style={{ gap: 6 }}>
      {listaMotivos(data).map(m => (
        <button key={m.id} type="button" className={`chip chip-click${valor === m.id ? ' on' : ''}`} onClick={() => onChange(valor === m.id ? undefined : m.id)}>{m.nome}</button>
      ))}
      {permitirCriar && (criando ? (
        <span className="row" style={{ gap: 6 }}>
          <input className="input" style={{ height: 34, width: 190 }} autoFocus maxLength={40} placeholder="Nome do seu tipo de erro"
            value={nome} onChange={e => setNome(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') salvar(); if (e.key === 'Escape') setCriando(false) }} />
          <button type="button" className="btn btn-primary btn-sm" onClick={salvar}>Criar</button>
        </span>
      ) : (
        <button type="button" className="chip chip-click" onClick={() => setCriando(true)}><Icon name="plus" size={13} />Criar tipo</button>
      ))}
    </div>
  )
}

/**
 * Depois de responder: a questão não entra sozinha no caderno de erros.
 * O aluno escolhe adicionar, marca o tipo de erro e pode deixar uma anotação.
 */
export function PainelCaderno({ q, certa }: { q: string; certa: boolean }) {
  const { data, adicionarAoCaderno, marcarMotivo, removerDoCaderno } = useStore()
  const toast = useToast()
  const item = data.caderno[q]
  const ativo = !!item && !item.dominadaEm
  const [tipo, setTipo] = useState<string | undefined>(item?.motivo)
  const [nota, setNota] = useState(item?.nota || '')
  const [aberto, setAberto] = useState(!certa)

  if (ativo) {
    return (
      <div className="motivos">
        <div className="row between wrap" style={{ gap: 8 }}>
          <div className="title" style={{ margin: 0 }}><Icon name="caderno" size={15} /> Está no seu caderno de erros</div>
          <button className="btn btn-ghost btn-sm" onClick={() => { removerDoCaderno(q); toast('Tirada do caderno de erros') }}>Tirar do caderno</button>
        </div>
        <div className="small muted mt-8 mb-8">Tipo de erro</div>
        <ChipsTipoErro valor={item.motivo} onChange={m => marcarMotivo(q, m)} />
        <input className="input mt-8" placeholder="Anotação para a revisão (opcional)" defaultValue={item.nota || ''} onBlur={e => marcarMotivo(q, item.motivo, e.target.value)} />
      </div>
    )
  }

  if (!aberto) {
    return (
      <div className="row mt-8">
        <button className="btn btn-ghost btn-sm" onClick={() => setAberto(true)}><Icon name="caderno" size={15} />Guardar no caderno de erros</button>
      </div>
    )
  }

  return (
    <div className="motivos">
      <div className="title">{certa ? 'Quer revisar esta questão depois?' : 'Quer guardar esta questão no caderno de erros?'}</div>
      <div className="small muted mb-8">Marque o tipo de erro, se quiser. Ela volta para revisão em 1, 3, 7 e 15 dias.</div>
      <ChipsTipoErro valor={tipo} onChange={setTipo} />
      <input className="input mt-8" placeholder="Anotação para a revisão (opcional)" value={nota} onChange={e => setNota(e.target.value)} />
      <div className="row mt-8" style={{ gap: 8 }}>
        <button className="btn btn-primary btn-sm" onClick={() => { adicionarAoCaderno(q, tipo, nota.trim() || undefined); toast('Adicionada ao caderno de erros') }}>
          <Icon name="plus" size={15} />Adicionar ao caderno
        </button>
        {certa && <button className="btn btn-ghost btn-sm" onClick={() => setAberto(false)}>Agora não</button>}
      </div>
    </div>
  )
}
