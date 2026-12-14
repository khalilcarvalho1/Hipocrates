import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '@/ui/Icon'
import { Check, Empty, Loading, Toggle, fmt, useIndex } from '@/ui/kit'
import { usePageTitle } from '@/ui/Shell'
import { CriarDrawer } from './CriarDrawer'
import { useStore } from '@/lib/store'
import { DIFICULDADES, Dim, FILTRO_VAZIO, Filtro, QIndex, Situacao, aplicarFiltro, contarAba, filtroVazio } from '@/lib/qindex'

type Aba = Dim
const ABAS: { id: Aba; label: string }[] = [
  { id: 'assuntos', label: 'Especialidade e assunto' },
  { id: 'instituicoes', label: 'Instituição' },
  { id: 'anos', label: 'Ano' },
  { id: 'ufs', label: 'Região' },
  { id: 'finalidades', label: 'Finalidade' },
  { id: 'bancas', label: 'Banca' },
  { id: 'dificuldades', label: 'Dificuldade' },
  { id: 'avancados', label: 'Filtros avançados' },
]

const UF_NOMES: Record<string, string> = {
  BR: 'Nacional', AC: 'Acre', AL: 'Alagoas', AM: 'Amazonas', AP: 'Amapá', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo',
  GO: 'Goiás', MA: 'Maranhão', MG: 'Minas Gerais', MS: 'Mato Grosso do Sul', MT: 'Mato Grosso', PA: 'Pará', PB: 'Paraíba', PE: 'Pernambuco',
  PI: 'Piauí', PR: 'Paraná', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RO: 'Rondônia', RR: 'Roraima', RS: 'Rio Grande do Sul',
  SC: 'Santa Catarina', SE: 'Sergipe', SP: 'São Paulo', TO: 'Tocantins',
}
export const nomeUF = (uf: string) => (UF_NOMES[uf] ? `${UF_NOMES[uf]}${uf !== 'BR' ? ` (${uf})` : ''}` : uf)

const SITUACOES: { id: Situacao; label: string }[] = [
  { id: 'nao_resolvi', label: 'Não resolvi' },
  { id: 'acertei', label: 'Acertei' },
  { id: 'errei', label: 'Errei' },
]

export function BancoPage() {
  usePageTitle('Banco de questões', 'Filtre questões de acordo com o seu objetivo')
  const { idx, erro } = useIndex()
  if (erro) return <div className="page"><Empty title="Não consegui carregar o banco" text={erro} /></div>
  if (!idx) return <div className="page"><Loading text="Carregando o banco de questões…" /></div>
  return <Filtros idx={idx} />
}

function Filtros({ idx }: { idx: QIndex }) {
  const { data, setFiltro, status } = useStore()
  const f = data.filtro
  const [aba, setAba] = useState<Aba>('assuntos')
  const [busca, setBusca] = useState('')
  const [criar, setCriar] = useState<null | 'lista' | 'simulado'>(null)
  const navigate = useNavigate()

  const total = useMemo(() => aplicarFiltro(idx, f, status), [idx, f, status])
  const contagens = useMemo(() => (aba === 'avancados' ? new Map<number, number>() : contarAba(idx, f, status, aba)), [idx, f, status, aba])

  const set = (p: Partial<Filtro>) => setFiltro(x => ({ ...x, ...p }))
  const toggleIn = (k: keyof Filtro, v: number) => {
    const arr = f[k] as number[]
    set({ [k]: arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v] } as Partial<Filtro>)
  }

  const abaMarcada = (a: Aba) => {
    if (a === 'avancados') return f.situacao.length < 3 || f.somenteComImagem || f.incluirAnuladas
    return (f[a] as number[]).length > 0
  }

  return (
    <div className="page" style={{ paddingBottom: 0 }}>
      <div className="filter-layout">
        <section className="card" aria-label="Filtros">
          <div className="tabs" role="tablist">
            {ABAS.map(a => (
              <button key={a.id} role="tab" aria-selected={aba === a.id} className={`tab${aba === a.id ? ' active' : ''}`} onClick={() => { setAba(a.id); setBusca('') }}>
                {abaMarcada(a.id) && <span className="done"><Icon name="check" size={11} stroke={3.4} /></span>}
                {a.label}
              </button>
            ))}
          </div>

          {aba !== 'avancados' && (
            <div className="filter-panel-head">
              <div style={{ position: 'relative', flex: 1 }}>
                <span style={{ position: 'absolute', left: 12, top: 10, color: 'var(--muted)' }}><Icon name="search" size={17} /></span>
                <input className="input" style={{ paddingLeft: 38 }} placeholder="Busque por um item" value={busca} onChange={e => setBusca(e.target.value)} />
              </div>
              {abaMarcada(aba) && <button className="btn btn-ghost btn-sm" onClick={() => set({ [aba]: [] } as Partial<Filtro>)}>Limpar aba</button>}
            </div>
          )}

          <div className="filter-list">
            {aba === 'assuntos' && <ArvoreAssuntos idx={idx} f={f} set={set} busca={busca} contagens={contagens} />}
            {aba === 'instituicoes' && (
              <ListaOpcoes
                itens={idx.instituicoes.map((nome, i) => ({ v: i, label: nome }))
                  .sort((a, b) => (a.label === 'Sem instituição' ? 1 : b.label === 'Sem instituição' ? -1 : a.label.localeCompare(b.label)))}
                sel={f.instituicoes} toggle={v => toggleIn('instituicoes', v)} busca={busca} contagens={contagens}
              />
            )}
            {aba === 'anos' && (
              <ListaOpcoes
                itens={[...new Set(idx.rows.map(r => r.ano))].sort((a, b) => b - a).map(a => ({ v: a, label: a ? String(a) : 'Sem ano' }))}
                sel={f.anos} toggle={v => toggleIn('anos', v)} busca={busca} contagens={contagens}
              />
            )}
            {aba === 'ufs' && (
              <ListaOpcoes
                itens={[{ v: -1, label: 'Não identificada' }, ...idx.ufs.map((u, i) => ({ v: i, label: nomeUF(u) }))]
                  .sort((a, b) => (a.v === -1 ? 1 : b.v === -1 ? -1 : a.label.localeCompare(b.label)))}
                sel={f.ufs} toggle={v => toggleIn('ufs', v)} busca={busca} contagens={contagens}
              />
            )}
            {aba === 'finalidades' && (
              <ListaOpcoes itens={idx.finalidades.map((l, i) => ({ v: i, label: l }))} sel={f.finalidades} toggle={v => toggleIn('finalidades', v)} busca={busca} contagens={contagens} />
            )}
            {aba === 'bancas' && (
              idx.bancas.length ? (
                <ListaOpcoes itens={idx.bancas.map((l, i) => ({ v: i, label: l }))} sel={f.bancas} toggle={v => toggleIn('bancas', v)} busca={busca} contagens={contagens} />
              ) : (
                <Empty title="Ainda sem banca registrada" text="As questões atuais não trazem a organizadora da prova. A banca passa a aparecer aqui quando as provas oficiais forem importadas." />
              )
            )}
            {aba === 'dificuldades' && (
              <ListaOpcoes itens={[3, 2, 1, 0].map(d => ({ v: d, label: DIFICULDADES[d] }))} sel={f.dificuldades} toggle={v => toggleIn('dificuldades', v)} busca={busca} contagens={contagens} />
            )}
            {aba === 'avancados' && <Avancados f={f} set={set} />}
          </div>
        </section>

        <aside className="card summary" aria-label="Resumo do filtro">
          <div className="summary-total">
            <div className="n">{fmt(total.length)}</div>
            <div className="muted small" style={{ fontWeight: 700 }}>questões encontradas</div>
          </div>
          <div className="summary-sec">
            <h4>Incluir questões</h4>
            <div className="summary-chips">
              {SITUACOES.filter(s => f.situacao.includes(s.id)).map(s => <span key={s.id} className="chip chip-ok">{s.label}</span>)}
              {f.somenteComImagem && <span className="chip chip-ok">Só com imagem</span>}
              <span className="chip chip-ok">{f.incluirAnuladas ? 'Com anuladas' : 'Sem anuladas'}</span>
              <button className="chip chip-click" onClick={() => setAba('avancados')} title="Editar"><Icon name="edit" size={13} /></button>
            </div>
          </div>
          <ResumoChips idx={idx} f={f} set={set} total={total.length} />
        </aside>
      </div>

      <div className="actionbar">
        <button className="link" onClick={() => setFiltro(FILTRO_VAZIO)} disabled={filtroVazio(f)}>Redefinir filtros</button>
        <div style={{ flex: 1 }} />
        <button className="btn btn-gold-outline" disabled={!total.length} onClick={() => setCriar('lista')}><Icon name="plus" size={17} /><span className="hide-m">Criar </span>lista</button>
        <button className="btn btn-gold-outline" disabled={!total.length} onClick={() => setCriar('simulado')}><Icon name="simulado" size={17} /><span className="hide-m">Criar </span>simulado</button>
        <button className="btn btn-primary" disabled={!total.length} onClick={() => navigate('/questoes/resolver')}>Ver questões <Icon name="arrowR" size={17} /></button>
      </div>

      {criar && <CriarDrawer idx={idx} ids={total.map(r => r.id)} tipoInicial={criar} onClose={() => setCriar(null)} />}
    </div>
  )
}

function ListaOpcoes({ itens, sel, toggle, busca, contagens }: {
  itens: { v: number; label: string }[]; sel: number[]; toggle: (v: number) => void; busca: string; contagens: Map<number, number>
}) {
  const t = norm(busca)
  const vis = itens.filter(i => !t || norm(i.label).includes(t))
  if (!vis.length) return <p className="muted small" style={{ padding: 16 }}>Nenhum item com “{busca}”.</p>
  return (
    <>
      <div className="muted small" style={{ padding: '6px 10px', fontWeight: 700 }}>{fmt(vis.length)} itens</div>
      {vis.map(i => {
        const n = contagens.get(i.v) || 0
        const on = sel.includes(i.v)
        return (
          <div key={i.v} className={`opt${!n && !on ? ' zero' : ''}`} onClick={() => toggle(i.v)} role="checkbox" aria-checked={on}>
            <Check state={on ? 'on' : 'off'} />
            <span>{i.label}</span>
            <span className="count">{fmt(n)}</span>
          </div>
        )
      })}
    </>
  )
}

export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

function ArvoreAssuntos({ idx, f, set, busca, contagens }: { idx: QIndex; f: Filtro; set: (p: Partial<Filtro>) => void; busca: string; contagens: Map<number, number> }) {
  const [abertos, setAbertos] = useState<Set<number>>(() => new Set())
  const selSet = useMemo(() => new Set(f.assuntos), [f.assuntos])
  const t = norm(busca)

  const visiveis = useMemo(() => {
    if (!t) return null
    const vis = new Set<number>()
    for (const s of idx.subjects) {
      if (norm(s.label).includes(t)) { vis.add(s.i); s.ancestors.forEach(a => vis.add(a)) }
    }
    return vis
  }, [t, idx])

  const temDesc = (n: number): boolean => idx.subjects[n].children.some(c => selSet.has(c) || temDesc(c))
  const estado = (i: number): 'on' | 'off' | 'part' => {
    const s = idx.subjects[i]
    if (selSet.has(i) || s.ancestors.some(a => selSet.has(a))) return 'on'
    return temDesc(i) ? 'part' : 'off'
  }

  const alternar = (i: number) => {
    const s = idx.subjects[i]
    const st = estado(i)
    const sel = new Set(f.assuntos)
    const descendentes = (n: number): number[] => idx.subjects[n].children.flatMap(c => [c, ...descendentes(c)])
    if (st === 'on') {
      if (sel.has(i)) sel.delete(i)
      else {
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

  const render = (i: number): JSX.Element | null => {
    const s = idx.subjects[i]
    if (visiveis && !visiveis.has(i)) return null
    const n = contagens.get(i) || 0
    const aberto = visiveis ? true : abertos.has(i)
    const st = estado(i)
    return (
      <div key={i}>
        <div className={`opt${!n && st === 'off' ? ' zero' : ''}`} style={{ paddingLeft: 10 + s.depth * 22 }} onClick={() => alternar(i)} role="checkbox" aria-checked={st === 'on' ? true : st === 'part' ? 'mixed' : false}>
          {s.children.length ? (
            <button className="tree-toggle" onClick={e => { e.stopPropagation(); setAbertos(a => { const x = new Set(a); if (x.has(i)) x.delete(i); else x.add(i); return x }) }} aria-label={aberto ? 'Recolher' : 'Expandir'}>
              <Icon name={aberto ? 'chevronD' : 'chevronR'} size={15} />
            </button>
          ) : <span className="tree-spacer" />}
          <Check state={st} />
          <span className={s.depth === 0 ? 'ga-label' : undefined}>{s.label}</span>
          <span className="count">{fmt(n)}</span>
        </div>
        {aberto && s.children.map(render)}
      </div>
    )
  }

  return (
    <>
      <div className="muted small" style={{ padding: '6px 10px', fontWeight: 700 }}>{idx.roots.length} grandes áreas · {idx.subjects.length} assuntos</div>
      {idx.roots.map(render)}
    </>
  )
}

function Avancados({ f, set }: { f: Filtro; set: (p: Partial<Filtro>) => void }) {
  const toggleSit = (s: Situacao) => {
    const has = f.situacao.includes(s)
    if (has && f.situacao.length === 1) return
    set({ situacao: has ? f.situacao.filter(x => x !== s) : [...f.situacao, s] })
  }
  return (
    <div>
      <div className="adv-group">
        <h4>Situação <span className="req">OBRIGATÓRIO</span></h4>
        <p className="muted small mb-8">Pela sua última tentativa em cada questão. Marque pelo menos uma.</p>
        {SITUACOES.map(s => (
          <div key={s.id} className="adv-line"><span>{s.label}</span><Toggle on={f.situacao.includes(s.id)} onChange={() => toggleSit(s.id)} label={s.label} /></div>
        ))}
      </div>
      <div className="adv-group">
        <h4>Conteúdo</h4>
        <div className="adv-line"><span>Somente questões com imagem</span><Toggle on={f.somenteComImagem} onChange={v => set({ somenteComImagem: v })} /></div>
      </div>
      <div className="adv-group">
        <h4>Vigência</h4>
        <div className="adv-line"><span>Incluir questões anuladas</span><Toggle on={f.incluirAnuladas} onChange={v => set({ incluirAnuladas: v })} /></div>
      </div>
    </div>
  )
}

function ResumoChips({ idx, f, set, total }: { idx: QIndex; f: Filtro; set: (p: Partial<Filtro>) => void; total: number }) {
  const grupos: { titulo: string; chips: { key: string; label: string; rm: () => void }[] }[] = [
    { titulo: 'Assunto', chips: f.assuntos.map(i => ({ key: `a${i}`, label: idx.subjects[i].path.join(' › '), rm: () => set({ assuntos: f.assuntos.filter(x => x !== i) }) })) },
    { titulo: 'Instituição', chips: f.instituicoes.map(i => ({ key: `i${i}`, label: idx.instituicoes[i], rm: () => set({ instituicoes: f.instituicoes.filter(x => x !== i) }) })) },
    { titulo: 'Ano', chips: f.anos.map(a => ({ key: `y${a}`, label: a ? String(a) : 'Sem ano', rm: () => set({ anos: f.anos.filter(x => x !== a) }) })) },
    { titulo: 'Região', chips: f.ufs.map(u => ({ key: `u${u}`, label: u < 0 ? 'Não identificada' : nomeUF(idx.ufs[u]), rm: () => set({ ufs: f.ufs.filter(x => x !== u) }) })) },
    { titulo: 'Finalidade', chips: f.finalidades.map(i => ({ key: `f${i}`, label: idx.finalidades[i], rm: () => set({ finalidades: f.finalidades.filter(x => x !== i) }) })) },
    { titulo: 'Banca', chips: f.bancas.map(i => ({ key: `b${i}`, label: idx.bancas[i], rm: () => set({ bancas: f.bancas.filter(x => x !== i) }) })) },
    { titulo: 'Dificuldade', chips: f.dificuldades.map(d => ({ key: `d${d}`, label: DIFICULDADES[d], rm: () => set({ dificuldades: f.dificuldades.filter(x => x !== d) }) })) },
  ].filter(g => g.chips.length)

  return (
    <div className="summary-sec">
      <h4>{fmt(total)} questões em:</h4>
      {!grupos.length && <p className="muted small">Todo o banco. Marque itens nas abas para refinar.</p>}
      {grupos.map(g => (
        <div key={g.titulo} className="mb-8">
          <div className="small" style={{ fontWeight: 800, color: 'var(--text-2)', marginBottom: 6 }}>{g.titulo}</div>
          <div className="summary-chips">
            {g.chips.map(c => (
              <span key={c.key} className="chip" title={c.label}>
                <span style={{ maxWidth: 250, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.label}</span>
                <button onClick={c.rm} aria-label={`Remover ${c.label}`}><Icon name="x" size={13} /></button>
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
