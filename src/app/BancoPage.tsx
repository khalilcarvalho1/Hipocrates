import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '@/ui/Icon'
import { Empty, Toggle, fmt, useIndex } from '@/ui/kit'
import { usePageTitle } from '@/ui/Shell'
import { Esqueleto, LinhaNav, Sheet, Tela } from '@/ui/Tela'
import { CriarDrawer } from './CriarDrawer'
import { Estado, No, Seletor } from './Seletor'
import { useStore } from '@/lib/store'
import { DIFICULDADES, Dim, FILTRO_VAZIO, Filtro, QIndex, Situacao, aplicarFiltro, contarAba, filtroVazio } from '@/lib/qindex'

type Lista = Exclude<Dim, 'avancados'>
const FILTROS: { id: Lista; label: string; icon: string; todos: string }[] = [
  { id: 'assuntos', label: 'Especialidade e assunto', icon: 'book', todos: 'Todas as especialidades' },
  { id: 'instituicoes', label: 'Instituição', icon: 'home', todos: 'Todas as instituições' },
  { id: 'anos', label: 'Ano', icon: 'clock', todos: 'Todos os anos' },
  { id: 'ufs', label: 'Região', icon: 'target', todos: 'Todo o país' },
  { id: 'finalidades', label: 'Finalidade', icon: 'flame', todos: 'Todas as finalidades' },
  { id: 'bancas', label: 'Banca', icon: 'tag', todos: 'Todas as bancas' },
  { id: 'dificuldades', label: 'Dificuldade', icon: 'bolt', todos: 'Todas as dificuldades' },
]

const UF_NOMES: Record<string, string> = {
  BR: 'Nacional', AC: 'Acre', AL: 'Alagoas', AM: 'Amazonas', AP: 'Amapá', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo',
  GO: 'Goiás', MA: 'Maranhão', MG: 'Minas Gerais', MS: 'Mato Grosso do Sul', MT: 'Mato Grosso', PA: 'Pará', PB: 'Paraíba', PE: 'Pernambuco',
  PI: 'Piauí', PR: 'Paraná', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RO: 'Rondônia', RR: 'Roraima', RS: 'Rio Grande do Sul',
  SC: 'Santa Catarina', SE: 'Sergipe', SP: 'São Paulo', TO: 'Tocantins',
}
export const nomeUF = (uf: string) => (UF_NOMES[uf] ? `${UF_NOMES[uf]}${uf !== 'BR' ? ` (${uf})` : ''}` : uf)
const REGIOES: [string, string[]][] = [
  ['Norte', ['AC', 'AM', 'AP', 'PA', 'RO', 'RR', 'TO']],
  ['Nordeste', ['AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE']],
  ['Centro-Oeste', ['DF', 'GO', 'MS', 'MT']],
  ['Sudeste', ['ES', 'MG', 'RJ', 'SP']],
  ['Sul', ['PR', 'RS', 'SC']],
]

const SITUACOES: { id: Situacao; label: string }[] = [
  { id: 'nao_resolvi', label: 'Não resolvi' },
  { id: 'acertei', label: 'Acertei' },
  { id: 'errei', label: 'Errei' },
]

export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

export function BancoPage() {
  usePageTitle('Banco de questões', 'Escolha os filtros e toque em Continuar')
  const { idx, erro } = useIndex()
  if (erro) return <div className="page"><Empty title="Não consegui carregar o banco" text={erro} /></div>
  if (!idx) return <div className="page banco-home"><div className="skel" style={{ height: 96, marginBottom: 14 }} /><Esqueleto linhas={8} altura={62} /></div>
  return <Filtros idx={idx} />
}

function Filtros({ idx }: { idx: QIndex }) {
  const { data, setFiltro, status } = useStore()
  const f = data.filtro
  const navigate = useNavigate()
  const [aberto, setAberto] = useState<Lista | 'avancados' | null>(null)
  const [continuar, setContinuar] = useState(false)
  const [aplicados, setAplicados] = useState(false)
  const [criar, setCriar] = useState<null | 'lista' | 'simulado'>(null)

  const total = useMemo(() => aplicarFiltro(idx, f, status), [idx, f, status])
  const set = useCallback((p: Partial<Filtro>) => setFiltro(x => ({ ...x, ...p })), [setFiltro])
  const resumo = useMemo(() => resumos(idx, f), [idx, f])
  const nAplicados = Object.values(resumo).reduce((a, r) => a + r.n, 0) + (avancadoMudou(f) ? 1 : 0)

  return (
    <div className="page banco-home">
      <div className="banco-grid">
        <div>
          <div className="banco-count" aria-live="polite">
            <div className="n">{fmt(total.length)}</div>
            <div className="t">{total.length === 1 ? 'questão' : 'questões'} com os filtros escolhidos</div>
          </div>

          <div className="card navlist" aria-label="Filtros">
            {FILTROS.filter(x => x.id !== 'dificuldades' || idx.comDificuldade >= idx.rows.length * 0.2 || f.dificuldades.length > 0).map(x => {
              const r = resumo[x.id]
              return (
                <LinhaNav
                  key={x.id} icon={x.icon} title={x.label} sub={r.n ? r.texto : x.todos}
                  right={r.n ? <span className="pill pill-gold">{r.n}</span> : undefined}
                  onClick={() => setAberto(x.id)}
                />
              )
            })}
            <LinhaNav
              icon="filter" title="Filtros avançados" destaque
              sub={textoAvancado(f)}
              right={avancadoMudou(f) ? <span className="pill pill-gold">1</span> : undefined}
              onClick={() => setAberto('avancados')}
            />
          </div>
        </div>

        <aside className="card summary hide-m" aria-label="Filtros aplicados">
          <div className="summary-sec">
            <h4>Filtros aplicados</h4>
            <Aplicados idx={idx} f={f} set={set} />
          </div>
        </aside>
      </div>

      <div className="actionbar banco-bar">
        <button className="link" onClick={() => setFiltro(FILTRO_VAZIO)} disabled={filtroVazio(f)}>Limpar filtros</button>
        <div style={{ flex: 1 }} />
        <button className="btn btn-primary btn-lg banco-continuar" disabled={!total.length} onClick={() => setContinuar(true)}>
          Continuar <Icon name="arrowR" size={18} />
        </button>
      </div>

      {aberto && aberto !== 'avancados' && <SeletorDim idx={idx} dim={aberto} f={f} set={set} total={total.length} onClose={() => setAberto(null)} />}
      {aberto === 'avancados' && <Avancados f={f} set={set} total={total.length} onClose={() => setAberto(null)} />}

      {continuar && (
        <Sheet title={`${fmt(total.length)} questões prontas`} onClose={() => setContinuar(false)}>
          <div className="navlist">
            <LinhaNav icon="simulado" title="Criar simulado" sub="Com tempo de prova e resultado no final" onClick={() => { setContinuar(false); setCriar('simulado') }} />
            <LinhaNav icon="listas" title="Criar lista" sub="Para resolver no seu ritmo e retomar depois" onClick={() => { setContinuar(false); setCriar('lista') }} />
            <LinhaNav icon="eye" title="Ver questões" sub="Resolver agora, sem salvar uma lista" onClick={() => navigate('/questoes/resolver')} />
            <LinhaNav icon="filter" title="Filtros aplicados" right={<span className="pill pill-gold">{nAplicados}</span>} onClick={() => { setContinuar(false); setAplicados(true) }} />
          </div>
        </Sheet>
      )}

      {aplicados && (
        <Tela title="Filtros aplicados" onBack={() => { setAplicados(false); setContinuar(true) }} onClose={() => setAplicados(false)}
          footer={<button className="btn btn-primary btn-lg btn-block" onClick={() => { setAplicados(false); setContinuar(true) }}>Continuar · {fmt(total.length)} questões</button>}>
          <div style={{ padding: '6px 18px 18px' }}><Aplicados idx={idx} f={f} set={set} /></div>
        </Tela>
      )}

      {criar && <CriarDrawer idx={idx} ids={total.map(r => r.id)} tipoInicial={criar} onClose={() => setCriar(null)} />}
    </div>
  )
}

// ── Seletor de cada filtro ──────────────────────────────────────────────────
function SeletorDim({ idx, dim, f, set, total, onClose }: { idx: QIndex; dim: Lista; f: Filtro; set: (p: Partial<Filtro>) => void; total: number; onClose: () => void }) {
  const { status } = useStore()
  const contagens = useMemo(() => contarAba(idx, f, status, dim), [idx, f, status, dim])
  const info = FILTROS.find(x => x.id === dim)!
  const sel = f[dim] as number[]
  const limpar = () => set({ [dim]: [] } as Partial<Filtro>)

  const cfg = useMemo(() => {
    if (dim === 'assuntos') return arvoreAssuntos(idx, f, set, contagens)
    if (dim === 'ufs') return arvoreRegioes(idx, f, set, contagens)
    const itens = itensPlanos(idx, dim)
    const mapa = new Map(itens.map(i => [String(i.v), i]))
    return {
      raiz: itens.map(i => String(i.v)),
      no: (k: string): No => { const i = mapa.get(k)!; return { k, label: i.label, filhos: [], n: contagens.get(i.v) || 0 } },
      estado: (k: string): Estado => (sel.includes(Number(k)) ? 'on' : 'off'),
      alternar: (k: string) => { const v = Number(k); set({ [dim]: sel.includes(v) ? sel.filter(x => x !== v) : [...sel, v] } as Partial<Filtro>) },
      buscar: itens.length > 12 ? (t: string) => itens.filter(i => norm(i.label).includes(norm(t))).map(i => String(i.v)) : undefined,
    }
  }, [dim, idx, f, set, contagens, sel])

  return (
    <Seletor
      titulo={info.label} total={total} onClose={onClose} onLimpar={limpar} temSelecao={sel.length > 0}
      placeholder={dim === 'assuntos' ? 'Buscar especialidade ou tema' : `Buscar ${info.label.toLowerCase()}`}
      vazio={dim === 'bancas' ? <Empty title="Ainda sem banca registrada" text="As questões atuais não trazem a organizadora da prova. A banca passa a aparecer aqui quando as provas oficiais forem importadas." /> : undefined}
      {...cfg}
    />
  )
}

function itensPlanos(idx: QIndex, dim: Lista): { v: number; label: string }[] {
  if (dim === 'instituicoes') {
    // a UF mais comum de cada instituição, para mostrar "UF · nome"
    const ufDe = new Map<number, Map<number, number>>()
    for (const r of idx.rows) {
      if (!ufDe.has(r.inst)) ufDe.set(r.inst, new Map())
      const m = ufDe.get(r.inst)!
      m.set(r.uf, (m.get(r.uf) || 0) + 1)
    }
    const uf = (i: number) => {
      const m = ufDe.get(i)
      if (!m) return ''
      const [u] = [...m.entries()].sort((a, b) => b[1] - a[1])[0]
      return u >= 0 ? idx.ufs[u] : ''
    }
    return idx.instituicoes.map((nome, i) => ({ v: i, label: uf(i) && nome !== 'Sem instituição' ? `${uf(i)} · ${nome}` : nome })).filter(o => !idx.instRepetida[o.v])
      .sort((a, b) => (a.label === 'Sem instituição' ? 1 : b.label === 'Sem instituição' ? -1 : a.label.localeCompare(b.label)))
  }
  if (dim === 'anos') return [...new Set(idx.rows.map(r => r.ano))].sort((a, b) => b - a).map(a => ({ v: a, label: a ? String(a) : 'Sem ano' }))
  if (dim === 'finalidades') return idx.finalidades.map((l, i) => ({ v: i, label: l }))
  if (dim === 'bancas') return idx.bancas.map((l, i) => ({ v: i, label: l }))
  return [3, 2, 1, 0].map(d => ({ v: d, label: DIFICULDADES[d] }))
}

function arvoreAssuntos(idx: QIndex, f: Filtro, set: (p: Partial<Filtro>) => void, contagens: Map<number, number>) {
  const selSet = new Set(f.assuntos)
  const temDesc = (n: number): boolean => idx.subjects[n].children.some(c => selSet.has(c) || temDesc(c))
  const estadoN = (i: number): Estado => {
    const s = idx.subjects[i]
    if (selSet.has(i) || s.ancestors.some(a => selSet.has(a))) return 'on'
    return temDesc(i) ? 'part' : 'off'
  }
  const alternarN = (i: number) => {
    const s = idx.subjects[i]
    const st = estadoN(i)
    const sel = new Set(f.assuntos)
    const descendentes = (n: number): number[] => idx.subjects[n].children.flatMap(c => [c, ...descendentes(c)])
    if (st === 'on') {
      if (sel.has(i)) sel.delete(i)
      else {
        // desmarcar um item cujo pai está marcado: o pai vira a lista dos irmãos
        const anc = s.ancestors.find(a => sel.has(a))!
        sel.delete(anc)
        const caminho = [...s.ancestors.slice(s.ancestors.indexOf(anc)), i]
        for (let k = 0; k < caminho.length - 1; k++) {
          for (const irmao of idx.subjects[caminho[k]].children) if (irmao !== caminho[k + 1]) sel.add(irmao)
        }
      }
    } else {
      for (const d of descendentes(i)) sel.delete(d)
      sel.add(i)
      let cur = s
      while (cur.parent >= 0) {
        const pai = idx.subjects[cur.parent]
        if (pai.children.every(c => sel.has(c))) { pai.children.forEach(c => sel.delete(c)); sel.add(pai.i); cur = pai } else break
      }
    }
    set({ assuntos: [...sel] })
  }
  return {
    raiz: idx.roots.map(String),
    no: (k: string): No => {
      const s = idx.subjects[Number(k)]
      return { k, label: s.label, sub: s.path.slice(0, -1).join(' › ') || undefined, filhos: s.children.map(String), n: contagens.get(s.i) || 0 }
    },
    estado: (k: string) => estadoN(Number(k)),
    alternar: (k: string) => alternarN(Number(k)),
    buscar: (t: string) => {
      const x = norm(t)
      return idx.subjects.filter(s => norm(s.label).includes(x)).sort((a, b) => a.depth - b.depth).map(s => String(s.i))
    },
  }
}

function arvoreRegioes(idx: QIndex, f: Filtro, set: (p: Partial<Filtro>) => void, contagens: Map<number, number>) {
  const posUF = new Map(idx.ufs.map((u, i) => [u, i]))
  const regioes = REGIOES.map(([nome, ufs]) => ({ nome, ufs: ufs.map(u => posUF.get(u)).filter((x): x is number => x !== undefined) })).filter(r => r.ufs.length)
  const soltas = idx.ufs.map((_, i) => i).filter(i => !regioes.some(r => r.ufs.includes(i)))
  const sel = new Set(f.ufs)
  const ufsDe = (k: string): number[] => (k.startsWith('r:') ? regioes.find(r => `r:${r.nome}` === k)!.ufs : [Number(k.slice(2))])
  const nUF = (u: number) => contagens.get(u) || 0
  return {
    raiz: [...soltas.map(i => `u:${i}`), ...regioes.map(r => `r:${r.nome}`), 'u:-1'],
    no: (k: string): No => {
      if (k.startsWith('r:')) {
        const r = regioes.find(x => `r:${x.nome}` === k)!
        return { k, label: r.nome, sub: `${r.ufs.length} ${r.ufs.length === 1 ? 'estado' : 'estados'}`, filhos: r.ufs.map(u => `u:${u}`), n: r.ufs.reduce((a, u) => a + nUF(u), 0) }
      }
      const u = Number(k.slice(2))
      return { k, label: u < 0 ? 'Não identificada' : nomeUF(idx.ufs[u]), filhos: [], n: nUF(u) }
    },
    estado: (k: string): Estado => {
      const us = ufsDe(k)
      const m = us.filter(u => sel.has(u)).length
      return m === 0 ? 'off' : m === us.length ? 'on' : 'part'
    },
    alternar: (k: string) => {
      const us = ufsDe(k)
      const tudo = us.every(u => sel.has(u))
      us.forEach(u => (tudo ? sel.delete(u) : sel.add(u)))
      set({ ufs: [...sel] })
    },
    buscar: (t: string) => {
      const x = norm(t)
      return [...idx.ufs.map((u, i) => ({ k: `u:${i}`, l: nomeUF(u) })), ...regioes.map(r => ({ k: `r:${r.nome}`, l: r.nome }))].filter(o => norm(o.l).includes(x)).map(o => o.k)
    },
  }
}

// ── Filtros avançados ───────────────────────────────────────────────────────
const avancadoMudou = (f: Filtro) => f.situacao.length < 3 || f.somenteComImagem || f.incluirAnuladas || f.esconderTitulo || f.somenteFavoritas || f.somenteAnotadas
function textoAvancado(f: Filtro) {
  if (!avancadoMudou(f)) return 'Situação, imagem, favoritas, anuladas e provas de título'
  const p: string[] = []
  if (f.situacao.length < 3) p.push(SITUACOES.filter(s => f.situacao.includes(s.id)).map(s => s.label).join(' e '))
  if (f.somenteComImagem) p.push('só com imagem')
  if (f.incluirAnuladas) p.push('com anuladas')
  if (f.esconderTitulo) p.push('sem provas de título')
  if (f.somenteFavoritas) p.push('só favoritas')
  if (f.somenteAnotadas) p.push('só com anotação')
  return p.join(' · ')
}

function Avancados({ f, set, total, onClose }: { f: Filtro; set: (p: Partial<Filtro>) => void; total: number; onClose: () => void }) {
  const toggleSit = (s: Situacao) => {
    const has = f.situacao.includes(s)
    if (has && f.situacao.length === 1) return
    set({ situacao: has ? f.situacao.filter(x => x !== s) : [...f.situacao, s] })
  }
  const limpar = () => set({ situacao: FILTRO_VAZIO.situacao, somenteComImagem: false, incluirAnuladas: false, esconderTitulo: false, somenteFavoritas: false, somenteAnotadas: false })
  return (
    <Tela
      title="Filtros avançados" onBack={onClose}
      actions={avancadoMudou(f) ? <button className="tela-back" onClick={limpar} aria-label="Limpar filtros avançados"><Icon name="trash" size={18} /></button> : undefined}
      footer={<button className="btn btn-primary btn-lg btn-block" onClick={onClose}>Confirmar · {fmt(total)} questões</button>}
    >
      <div className="adv-group">
        <h4>Situação <span className="req">Obrigatório</span></h4>
        <p className="muted small mb-8">Pela sua última tentativa em cada questão. Deixe pelo menos uma ligada.</p>
        {SITUACOES.map(s => (
          <div key={s.id} className="adv-line"><span>{s.label}</span><Toggle on={f.situacao.includes(s.id)} onChange={() => toggleSit(s.id)} label={s.label} /></div>
        ))}
      </div>
      <div className="adv-group">
        <h4>Conteúdo</h4>
        <div className="adv-line"><span>Somente questões com imagem</span><Toggle on={f.somenteComImagem} onChange={v => set({ somenteComImagem: v })} /></div>
        <div className="adv-line"><span>Esconder questões de provas de título de especialista</span><Toggle on={f.esconderTitulo} onChange={v => set({ esconderTitulo: v })} label="Esconder provas de título" /></div>
        <p className="muted small">Ligue se você estuda para a residência: as questões de título continuam nos temas, mas saem da sua seleção.</p>
      </div>
      <div className="adv-group">
        <h4>Suas marcações</h4>
        <div className="adv-line"><span>Só as questões favoritas</span><Toggle on={f.somenteFavoritas} onChange={v => set({ somenteFavoritas: v })} label="Só favoritas" /></div>
        <div className="adv-line"><span>Só as questões com anotação sua</span><Toggle on={f.somenteAnotadas} onChange={v => set({ somenteAnotadas: v })} label="Só com anotação" /></div>
      </div>
      <div className="adv-group">
        <h4>Vigência</h4>
        <div className="adv-line"><span>Incluir questões anuladas</span><Toggle on={f.incluirAnuladas} onChange={v => set({ incluirAnuladas: v })} /></div>
      </div>
    </Tela>
  )
}

// ── Resumo do que está marcado ──────────────────────────────────────────────
function rotulos(idx: QIndex, f: Filtro): Record<Lista, { key: string; label: string; v: number }[]> {
  return {
    assuntos: f.assuntos.map(i => ({ key: `a${i}`, v: i, label: idx.subjects[i].label })),
    instituicoes: f.instituicoes.map(i => ({ key: `i${i}`, v: i, label: idx.instituicoes[i] })),
    anos: [...f.anos].sort((a, b) => b - a).map(a => ({ key: `y${a}`, v: a, label: a ? String(a) : 'Sem ano' })),
    ufs: f.ufs.map(u => ({ key: `u${u}`, v: u, label: u < 0 ? 'Não identificada' : (UF_NOMES[idx.ufs[u]] || idx.ufs[u]) })),
    finalidades: f.finalidades.map(i => ({ key: `f${i}`, v: i, label: idx.finalidades[i] })),
    bancas: f.bancas.map(i => ({ key: `b${i}`, v: i, label: idx.bancas[i] })),
    dificuldades: f.dificuldades.map(d => ({ key: `d${d}`, v: d, label: DIFICULDADES[d] })),
  }
}

function resumos(idx: QIndex, f: Filtro) {
  const r = rotulos(idx, f)
  const out = {} as Record<Lista, { n: number; texto: string }>
  for (const k of Object.keys(r) as Lista[]) {
    const l = r[k].map(x => x.label)
    out[k] = { n: l.length, texto: l.length > 2 ? `${l.slice(0, 2).join(', ')} e mais ${l.length - 2}` : l.join(', ') }
  }
  return out
}

function Aplicados({ idx, f, set }: { idx: QIndex; f: Filtro; set: (p: Partial<Filtro>) => void }) {
  const r = rotulos(idx, f)
  const grupos = FILTROS.filter(x => r[x.id].length)
  if (!grupos.length && !avancadoMudou(f)) return <p className="muted small">Nenhum filtro ainda: o banco inteiro está valendo.</p>
  return (
    <>
      {grupos.map(g => (
        <div key={g.id} className="mb-12">
          <div className="small" style={{ fontWeight: 800, color: 'var(--text-2)', marginBottom: 6 }}>{g.label}</div>
          <div className="summary-chips">
            {r[g.id].map(c => (
              <span key={c.key} className="chip" title={g.id === 'assuntos' ? idx.subjects[c.v].path.join(' › ') : c.label}>
                <span style={{ maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.label}</span>
                <button onClick={() => set({ [g.id]: (f[g.id] as number[]).filter(x => x !== c.v) } as Partial<Filtro>)} aria-label={`Remover ${c.label}`}><Icon name="x" size={13} /></button>
              </span>
            ))}
          </div>
        </div>
      ))}
      {avancadoMudou(f) && (
        <div className="mb-12">
          <div className="small" style={{ fontWeight: 800, color: 'var(--text-2)', marginBottom: 6 }}>Filtros avançados</div>
          <div className="summary-chips"><span className="chip chip-gold">{textoAvancado(f)}</span></div>
        </div>
      )}
    </>
  )
}
