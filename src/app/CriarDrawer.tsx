import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '@/ui/Icon'
import { Drawer, Stepper, fmt, useToast } from '@/ui/kit'
import { useStore } from '@/lib/store'
import { QIndex, embaralhar } from '@/lib/qindex'

export const MAX_QUESTOES = 1000

/** Criar lista ou simulado a partir de um conjunto de questões, com a divisão por especialidade. */
export function CriarDrawer({ idx, ids, tipoInicial, nomeInicial, onClose }: {
  idx: QIndex; ids: string[]; tipoInicial: 'lista' | 'simulado'; nomeInicial?: string; onClose: () => void
}) {
  const { data, criarLista } = useStore()
  const navigate = useNavigate()
  const toast = useToast()
  const [tipo, setTipo] = useState(tipoInicial)
  const [nome, setNome] = useState(nomeInicial || '')
  const [pasta, setPasta] = useState<string>('')

  // grupos por especialidade
  const grupos = useMemo(() => {
    const m = new Map<string, { esp: string; ga: string; ids: string[] }>()
    for (const id of ids) {
      const r = idx.byId.get(id)
      if (!r) continue
      const a = idx.areaOf(r)
      const k = `${a.ga}|${a.esp}`
      if (!m.has(k)) m.set(k, { esp: a.esp === a.ga ? a.ga : a.esp, ga: a.ga, ids: [] })
      m.get(k)!.ids.push(id)
    }
    return [...m.entries()].map(([k, v]) => ({ k, ...v })).sort((a, b) => b.ids.length - a.ids.length)
  }, [ids, idx])

  const disponivel = Math.min(ids.length, MAX_QUESTOES)
  const inicial = Math.min(ids.length, tipoInicial === 'simulado' && ids.length > 200 ? 100 : MAX_QUESTOES)
  const [total, setTotal] = useState(inicial)
  const [qtd, setQtd] = useState<Record<string, number>>(() => distribuir(grupos, inicial))
  const [tempo, setTempo] = useState(() => Math.max(5, Math.round(inicial * 3)))

  const soma = Object.values(qtd).reduce((a, b) => a + b, 0)
  const mudarTotal = (n: number) => { setTotal(n); setQtd(distribuir(grupos, n)); if (tipo === 'simulado') setTempo(Math.max(5, Math.round(n * 3))) }
  const mudarGrupo = (k: string, n: number) => setQtd(q => ({ ...q, [k]: n }))

  const erro = !nome.trim() ? 'Dê um nome.' : nome.length > 100 ? 'O nome aceita até 100 caracteres.' : !soma ? 'Escolha pelo menos uma questão.' : soma > MAX_QUESTOES ? `O limite é de ${MAX_QUESTOES} questões.` : null

  const criar = () => {
    if (erro) return
    const escolhidas: string[] = []
    for (const g of grupos) escolhidas.push(...embaralhar(g.ids).slice(0, qtd[g.k] || 0))
    const l = criarLista({
      nome: nome.trim(), pasta: pasta || null, questoes: embaralhar(escolhidas), tipo,
      tempoMin: tipo === 'simulado' ? tempo : undefined,
    })
    toast(tipo === 'simulado' ? 'Simulado criado' : 'Lista criada')
    onClose()
    navigate(tipo === 'simulado' ? `/simulados/${l.id}` : `/listas/${l.id}`)
  }

  return (
    <Drawer
      title={tipo === 'simulado' ? 'Criar simulado' : 'Criar lista de questões'}
      onClose={onClose}
      width={520}
      footer={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={criar} disabled={!!erro}>{tipo === 'simulado' ? 'Criar simulado' : 'Criar lista'}</button>
      </>}
    >
      <div className="seg mb-16">
        <button className={tipo === 'lista' ? 'on' : ''} onClick={() => setTipo('lista')}>Lista</button>
        <button className={tipo === 'simulado' ? 'on' : ''} onClick={() => { setTipo('simulado'); setTempo(Math.max(5, Math.round(soma * 3))) }}>Simulado</button>
      </div>

      <label className="field">
        <span>Nome</span>
        <input className="input" maxLength={100} value={nome} onChange={e => setNome(e.target.value)} placeholder={tipo === 'simulado' ? 'Ex.: Simulado de cardiologia' : 'Ex.: Revisão de arritmias'} autoFocus />
        <small className="muted">{nome.length}/100</small>
      </label>

      <label className="field">
        <span>Pasta</span>
        <select className="select" value={pasta} onChange={e => setPasta(e.target.value)}>
          <option value="">Sem pasta (início)</option>
          {data.pastas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
      </label>

      <div className="field">
        <span>Quantidade de questões</span>
        <div className="row between">
          <Stepper value={total} onChange={mudarTotal} min={1} max={disponivel} step={tipo === 'simulado' ? 10 : 1} />
          <span className="muted small">{fmt(ids.length)} disponíveis{ids.length > MAX_QUESTOES ? ` · limite ${fmt(MAX_QUESTOES)}` : ''}</span>
        </div>
      </div>

      {tipo === 'simulado' && (
        <div className="field">
          <span>Tempo total (minutos)</span>
          <div className="row between">
            <Stepper value={tempo} onChange={setTempo} min={5} max={600} step={5} />
            <span className="muted small">{soma ? `${(tempo / soma).toFixed(1).replace('.', ',')} min por questão` : ''}</span>
          </div>
        </div>
      )}

      <div className="field">
        <span>Questões por especialidade</span>
        <p className="muted small mb-8">A divisão segue o peso de cada especialidade no seu filtro. Ajuste à vontade.</p>
        <div className="card" style={{ padding: '4px 12px' }}>
          {grupos.map(g => (
            <div key={g.k} className="row between" style={{ padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{g.esp}</div>
                <div className="muted small">{g.esp !== g.ga ? `${g.ga} · ` : ''}{fmt(g.ids.length)} no filtro</div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <Stepper value={qtd[g.k] || 0} onChange={n => mudarGrupo(g.k, n)} min={0} max={g.ids.length} />
                <button className="icon-btn" onClick={() => mudarGrupo(g.k, 0)} aria-label="Zerar"><Icon name="trash" size={16} /></button>
              </div>
            </div>
          ))}
        </div>
        <div className="row between mt-8">
          <b>Total: {fmt(soma)} questões</b>
          {erro && nome && <span className="small" style={{ color: 'var(--err)' }}>{erro}</span>}
        </div>
      </div>
    </Drawer>
  )
}

function distribuir(grupos: { k: string; ids: string[] }[], total: number): Record<string, number> {
  const soma = grupos.reduce((a, g) => a + g.ids.length, 0)
  const out: Record<string, number> = {}
  if (!soma) return out
  let usado = 0
  const restos: { k: string; r: number }[] = []
  for (const g of grupos) {
    const exato = (g.ids.length / soma) * total
    const n = Math.min(g.ids.length, Math.floor(exato))
    out[g.k] = n; usado += n
    restos.push({ k: g.k, r: exato - n })
  }
  restos.sort((a, b) => b.r - a.r)
  for (const x of restos) {
    if (usado >= total) break
    const g = grupos.find(y => y.k === x.k)!
    if (out[x.k] < g.ids.length) { out[x.k]++; usado++ }
  }
  return out
}
