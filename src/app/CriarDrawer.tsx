import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '@/ui/Icon'
import { fmt, useToast } from '@/ui/kit'
import { Sheet, Tela } from '@/ui/Tela'
import { useStore } from '@/lib/store'
import { QIndex, embaralhar } from '@/lib/qindex'

export const MAX_QUESTOES = 1000

/**
 * Criar lista ou simulado em duas etapas:
 * 1) nome, tempo, total e quantas questões de cada especialidade;
 * 2) escolher a pasta onde salvar. Ao criar, volta para "Listas" com o item em destaque.
 */
export function CriarDrawer({ idx, ids, tipoInicial, nomeInicial, onClose }: {
  idx: QIndex; ids: string[]; tipoInicial: 'lista' | 'simulado'; nomeInicial?: string; onClose: () => void
}) {
  const { data, criarLista, criarPasta } = useStore()
  const navigate = useNavigate()
  const toast = useToast()
  const [tipo, setTipo] = useState(tipoInicial)
  const [nome, setNome] = useState(nomeInicial || '')
  const [etapa, setEtapa] = useState<'config' | 'local'>('config')
  const [pasta, setPasta] = useState<string | null>(null)
  const [editando, setEditando] = useState<null | { k: string; label: string; max: number }>(null)
  const [novaPasta, setNovaPasta] = useState<string | null>(null)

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
  const inicial = Math.min(ids.length, ids.length > 200 ? 100 : disponivel)
  const [qtd, setQtd] = useState<Record<string, number>>(() => distribuir(grupos, inicial))
  const [removidos, setRemovidos] = useState<Set<string>>(() => new Set())
  const soma = Object.entries(qtd).reduce((a, [k, n]) => a + (removidos.has(k) ? 0 : n), 0)
  const [tempo, setTempo] = useState(() => Math.max(5, Math.round(inicial * 3)))
  const visiveis = grupos.filter(g => !removidos.has(g.k))

  const mudarTotal = (n: number) => {
    const alvo = Math.max(1, Math.min(n, visiveis.reduce((a, g) => a + g.ids.length, 0), MAX_QUESTOES))
    const nq = distribuir(visiveis, alvo)
    setQtd(q => ({ ...q, ...nq }))
    if (tipo === 'simulado') setTempo(Math.max(5, Math.round(alvo * 3)))
  }
  const mudarGrupo = (k: string, n: number, max: number) => setQtd(q => ({ ...q, [k]: Math.max(0, Math.min(max, n)) }))

  const erro = !nome.trim() ? 'Dê um nome para continuar.' : !soma ? 'Escolha pelo menos uma questão.' : soma > MAX_QUESTOES ? `O limite é de ${fmt(MAX_QUESTOES)} questões.` : null
  const segPorQ = soma ? Math.round((tempo * 60) / soma) : 0

  const criar = () => {
    if (erro) return
    const escolhidas: string[] = []
    for (const g of visiveis) escolhidas.push(...embaralhar(g.ids).slice(0, qtd[g.k] || 0))
    const l = criarLista({
      nome: nome.trim(), pasta, questoes: embaralhar(escolhidas), tipo,
      tempoMin: tipo === 'simulado' ? tempo : undefined,
    })
    toast(tipo === 'simulado' ? 'Simulado criado com sucesso' : 'Lista criada com sucesso')
    onClose()
    navigate(pasta ? `/listas?pasta=${pasta}&nova=${l.id}` : `/listas?nova=${l.id}`)
  }

  if (etapa === 'local') {
    const raiz = data.pastas.filter(p => p.pai === null)
    const filhas = (id: string) => data.pastas.filter(p => p.pai === id)
    const linha = (id: string | null, label: string, nivel: number): JSX.Element => (
      <div key={id || 'raiz'}>
        <button className={`local-row${pasta === id ? ' on' : ''}`} style={{ paddingLeft: 16 + nivel * 22 }} onClick={() => setPasta(id)}>
          <Icon name="folder" size={20} />
          <span>{label}</span>
          <span className={`radio${pasta === id ? ' on' : ''}`} />
        </button>
        {id && filhas(id).map(p => linha(p.id, p.nome, nivel + 1))}
      </div>
    )
    return (
      <Tela
        title="Onde salvar?" onBack={() => setEtapa('config')} onClose={onClose}
        actions={<button className="tela-back" onClick={() => setNovaPasta('')} aria-label="Nova pasta"><Icon name="plus" size={20} /></button>}
        footer={<button className="btn btn-primary btn-lg btn-block" onClick={criar} disabled={!!erro}>{tipo === 'simulado' ? 'Criar simulado' : 'Criar lista'} · {fmt(soma)} questões</button>}
      >
        <p className="muted small" style={{ padding: '14px 16px 6px' }}>Escolha a pasta. Dá para mover depois.</p>
        {linha(null, 'Minhas listas (sem pasta)', 0)}
        {raiz.map(p => linha(p.id, p.nome, 0))}
        {novaPasta !== null && (
          <Sheet title="Nova pasta" onClose={() => setNovaPasta(null)} footer={<>
            <button className="btn btn-ghost" onClick={() => setNovaPasta(null)}>Cancelar</button>
            <button className="btn btn-primary" style={{ flex: 1 }} disabled={!novaPasta.trim()} onClick={() => { const p = criarPasta(novaPasta.trim(), null); setPasta(p.id); setNovaPasta(null) }}>Criar pasta</button>
          </>}>
            <div style={{ padding: '4px 8px' }}><input className="input" autoFocus maxLength={60} value={novaPasta} onChange={e => setNovaPasta(e.target.value)} placeholder="Ex.: Revisão de clínica" /></div>
          </Sheet>
        )}
      </Tela>
    )
  }

  return (
    <Tela
      title={tipo === 'simulado' ? 'Criar simulado' : 'Criar lista'} onBack={onClose}
      actions={
        <div className="seg seg-sm">
          <button className={tipo === 'lista' ? 'on' : ''} onClick={() => setTipo('lista')}>Lista</button>
          <button className={tipo === 'simulado' ? 'on' : ''} onClick={() => { setTipo('simulado'); setTempo(Math.max(5, Math.round(soma * 3))) }}>Simulado</button>
        </div>
      }
      footer={<>
        {erro && nome && <span className="small" style={{ color: 'var(--err)', textAlign: 'center' }}>{erro}</span>}
        <button className="btn btn-primary btn-lg btn-block" disabled={!!erro} onClick={() => setEtapa('local')}>Escolher onde salvar <Icon name="arrowR" size={18} /></button>
      </>}
    >
      <div className="criar">
        <label className="field">
          <span>Nome</span>
          <input className="input input-lg" maxLength={100} value={nome} onChange={e => setNome(e.target.value)} placeholder={tipo === 'simulado' ? 'Ex.: Simulado de cardiologia' : 'Ex.: Revisão de arritmias'} autoFocus />
        </label>

        <div className="criar-box">
          <div className="criar-linha">
            <div>
              <div className="criar-rot">Total de questões</div>
              <div className="muted small">{fmt(ids.length)} no filtro{ids.length > MAX_QUESTOES ? ` · limite ${fmt(MAX_QUESTOES)}` : ''}</div>
            </div>
            <Contador valor={soma} passo={10} onMenos={() => mudarTotal(soma - 10)} onMais={() => mudarTotal(soma + 10)} onTocar={() => setEditando({ k: '__total', label: 'Total', max: disponivel })} />
          </div>
          {tipo === 'simulado' && (
            <div className="criar-linha">
              <div>
                <div className="criar-rot">Tempo de prova</div>
                <div className="muted small">{soma ? `média de ${segPorQ} s por questão` : ''}</div>
              </div>
              <Contador valor={tempo} sufixo="min" passo={5} onMenos={() => setTempo(t => Math.max(5, t - 5))} onMais={() => setTempo(t => Math.min(600, t + 5))} onTocar={() => setEditando({ k: '__tempo', label: 'Tempo', max: 600 })} />
            </div>
          )}
        </div>

        <h4 className="criar-h">Questões por especialidade</h4>
        <p className="muted small mb-8">A divisão segue o peso de cada especialidade no filtro. Toque no número para digitar.</p>
        {visiveis.map(g => (
          <div key={g.k} className="esp-card">
            <div className="esp-top">
              <div style={{ minWidth: 0 }}>
                <div className="esp-nome">{g.esp}</div>
                <div className="muted small">{g.esp !== g.ga ? `${g.ga} · ` : ''}{fmt(g.ids.length)} no filtro</div>
              </div>
              <button className="tela-back" onClick={() => setRemovidos(r => new Set(r).add(g.k))} aria-label={`Tirar ${g.esp}`}><Icon name="x" size={18} /></button>
            </div>
            <Contador valor={qtd[g.k] || 0} passo={10} largo onMenos={() => mudarGrupo(g.k, (qtd[g.k] || 0) - 10, g.ids.length)} onMais={() => mudarGrupo(g.k, (qtd[g.k] || 0) + 10, g.ids.length)} onTocar={() => setEditando({ k: g.k, label: g.esp, max: g.ids.length })} />
          </div>
        ))}
        {removidos.size > 0 && <button className="link small" onClick={() => setRemovidos(new Set())}>Trazer de volta as especialidades tiradas ({removidos.size})</button>}
      </div>

      {editando && (
        <EditarNumero
          titulo={editando.k === '__total' ? 'Quantas questões no total?' : editando.k === '__tempo' ? 'Quantos minutos de prova?' : `Quantas questões de ${editando.label}?`}
          inicial={editando.k === '__total' ? soma : editando.k === '__tempo' ? tempo : qtd[editando.k] || 0}
          max={editando.max}
          onClose={() => setEditando(null)}
          onOk={n => {
            if (editando.k === '__total') mudarTotal(n)
            else if (editando.k === '__tempo') setTempo(Math.max(5, n))
            else mudarGrupo(editando.k, n, editando.max)
            setEditando(null)
          }}
        />
      )}
    </Tela>
  )
}

function Contador({ valor, onMenos, onMais, onTocar, passo, sufixo, largo }: { valor: number; onMenos: () => void; onMais: () => void; onTocar: () => void; passo: number; sufixo?: string; largo?: boolean }) {
  return (
    <div className={`contador${largo ? ' largo' : ''}`}>
      <button onClick={onMenos} aria-label={`Menos ${passo}`}>−{passo}</button>
      <button className="contador-n" onClick={onTocar} aria-label="Digitar o número">{fmt(valor)}{sufixo && <small> {sufixo}</small>}</button>
      <button onClick={onMais} aria-label={`Mais ${passo}`}>+{passo}</button>
    </div>
  )
}

function EditarNumero({ titulo, inicial, max, onOk, onClose }: { titulo: string; inicial: number; max: number; onOk: (n: number) => void; onClose: () => void }) {
  const [v, setV] = useState(String(inicial))
  const n = Math.min(max, parseInt(v || '0', 10) || 0)
  return (
    <Sheet title={titulo} onClose={onClose} footer={<button className="btn btn-primary btn-lg btn-block" onClick={() => onOk(n)}>Aplicar</button>}>
      <div style={{ padding: '4px 8px 8px' }}>
        <input className="input input-xl" inputMode="numeric" autoFocus value={v} onChange={e => setV(e.target.value.replace(/\D/g, '').slice(0, 4))} onKeyDown={e => e.key === 'Enter' && onOk(n)} />
        <p className="muted small mt-8">Até {fmt(max)}.</p>
      </div>
    </Sheet>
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
