import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '@/ui/Icon'
import { Empty, Loading, fmt, pct, useIndex, useToast } from '@/ui/kit'
import { usePageTitle } from '@/ui/Shell'
import { useStore } from '@/lib/store'
import { FILTRO_VAZIO, QIndex } from '@/lib/qindex'
import { formatoDaProva, incidenciaPorEspecialidade, instsAlvo, montarSimuladoFormato } from '@/lib/treino'
import { norm } from './BancoPage'

export function ProvaAlvoPage() {
  usePageTitle('Prova-alvo', 'O que mais cai nas provas que você vai fazer')
  const { idx } = useIndex()
  if (!idx) return <div className="page"><Loading /></div>
  return <Alvo idx={idx} />
}

function Alvo({ idx }: { idx: QIndex }) {
  const { data, setPrefs, criarLista, setFiltro } = useStore()
  const navigate = useNavigate()
  const toast = useToast()
  const nomes = data.prefs.provasAlvo || []
  const insts = useMemo(() => instsAlvo(idx, nomes), [idx, nomes])
  const [busca, setBusca] = useState('')

  // quantas questões de residência cada instituição tem no banco
  const porInst = useMemo(() => {
    const m = new Map<number, number>()
    for (const r of idx.rows) if (!r.titulo && !r.anulada) m.set(r.inst, (m.get(r.inst) || 0) + 1)
    return m
  }, [idx])
  const opcoes = useMemo(() => {
    const t = norm(busca)
    if (t.length < 2) return []
    return idx.instituicoes.map((n, i) => ({ n, i })).filter(x => !idx.instRepetida[x.i] && (porInst.get(x.i) || 0) > 0 && norm(x.n).includes(t) && !nomes.includes(x.n)).slice(0, 8)
  }, [busca, idx, porInst, nomes])

  // acerto do aluno por especialidade (última tentativa em cada questão)
  const meuAcerto = useMemo(() => {
    const ult = new Map<string, boolean>()
    for (const t of data.tentativas) ult.set(t.q, t.ok)
    const m = new Map<string, { c: number; n: number }>()
    for (const [q, ok] of ult) { const r = idx.byId.get(q); if (!r) continue; const e = idx.areaOf(r).esp; const x = m.get(e) || { c: 0, n: 0 }; x.n++; if (ok) x.c++; m.set(e, x) }
    return m
  }, [data.tentativas, idx])

  const juntas = useMemo(() => incidenciaPorEspecialidade(idx, insts), [idx, insts])
  const adicionar = (n: string) => { setPrefs({ provasAlvo: [...nomes, n].slice(0, 12) }); setBusca('') }
  const remover = (n: string) => setPrefs({ provasAlvo: nomes.filter(x => x !== n) })

  const simulado = (inst: number) => {
    const f = formatoDaProva(idx, inst)
    if (!f) { toast('Essa instituição ainda não tem prova inteira no banco'); return }
    const ids = montarSimuladoFormato(idx, data, inst, f)
    if (!ids.length) { toast('Não achei questões para montar o simulado'); return }
    const l = criarLista({ nome: `Simulado no formato ${f.nome}`.slice(0, 100), pasta: null, questoes: ids, tipo: 'simulado', tempoMin: f.minutos })
    navigate(`/simulados/${l.id}`)
  }
  const treinar = (inst: number) => {
    setFiltro({ ...FILTRO_VAZIO, instituicoes: [inst], situacao: ['nao_resolvi', 'errei'], esconderTitulo: true })
    navigate('/questoes')
  }

  return (
    <div className="page">
      <div className="card card-pad mb-16">
        <h3 className="h2 mb-8" style={{ fontSize: 17 }}>Quais provas você vai fazer?</h3>
        <p className="muted small mb-16">Escolha as instituições. O treino do dia, o "próximo passo" do desempenho e os simulados abaixo passam a usar o que mais cai nelas.</p>
        <div className="alvo-chips mb-16">
          {nomes.map(n => (
            <button key={n} className="chip chip-gold" onClick={() => remover(n)} aria-label={`Tirar ${n}`}>{n} <Icon name="x" size={13} /></button>
          ))}
          {!nomes.length && <span className="muted small">Nenhuma escolhida ainda.</span>}
        </div>
        <div style={{ position: 'relative', maxWidth: 420 }}>
          <span style={{ position: 'absolute', left: 11, top: 10, color: 'var(--muted)' }}><Icon name="search" size={16} /></span>
          <input className="input" style={{ paddingLeft: 34, width: '100%' }} placeholder="Buscar instituição (ex.: SUS-BA, ENARE, USP)" value={busca} onChange={e => setBusca(e.target.value)} />
          {opcoes.length > 0 && (
            <div className="search-results" style={{ position: 'absolute', left: 0, right: 0, top: 44, zIndex: 5 }}>
              {opcoes.map(o => <button key={o.i} onMouseDown={() => adicionar(o.n)}>{o.n} <span>· {fmt(porInst.get(o.i) || 0)} questões</span></button>)}
            </div>
          )}
        </div>
      </div>

      {!insts.length ? (
        <Empty title="Escolha pelo menos uma prova" text="Depois você vê o que mais cai nela, cruzado com o seu acerto, e monta um simulado no formato dela." />
      ) : (<>
        <div className="card card-pad mb-16">
          <h3 className="h2 mb-8" style={{ fontSize: 17 }}>O que mais cai {insts.length > 1 ? 'nessas provas' : 'nessa prova'}</h3>
          <p className="muted small mb-16">{fmt(juntas.total)} questões de residência no banco. Em vermelho, onde o seu acerto está abaixo de 60%.</p>
          <table className="table">
            <thead><tr><th>Especialidade</th><th style={{ textAlign: 'right' }}>Peso</th><th style={{ textAlign: 'right' }}>Seu acerto</th></tr></thead>
            <tbody>
              {juntas.lista.slice(0, 12).map(e => {
                const m = meuAcerto.get(e.esp)
                const a = m && m.n >= 3 ? pct(m.c, m.n) : null
                return (
                  <tr key={e.esp}>
                    <td><b>{e.esp}</b><div className="muted small">{e.ga}</div></td>
                    <td style={{ textAlign: 'right' }}>{(100 * e.n / Math.max(1, juntas.total)).toFixed(1).replace('.', ',')}%</td>
                    <td style={{ textAlign: 'right', color: a === null ? 'var(--muted)' : a < 60 ? 'var(--err)' : 'var(--ok)' }}>{a === null ? 'pouco respondido' : `${a}% em ${m!.n}`}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {insts.map(i => {
          const f = formatoDaProva(idx, i)
          return (
            <div key={i} className="card card-pad mb-16">
              <div className="row between wrap" style={{ gap: 12 }}>
                <div style={{ minWidth: 0 }}>
                  <h3 className="h2" style={{ fontSize: 17 }}>{idx.instituicoes[i]}</h3>
                  <p className="muted small mt-8">
                    {fmt(porInst.get(i) || 0)} questões no banco
                    {f ? ` · modelo: ${f.nome}, ${f.total} questões, cerca de ${f.minutos} min` : ' · sem prova inteira no banco'}
                  </p>
                  {f && <p className="muted small mt-8">{f.porArea.map(a => `${a.ga} ${a.n}`).join(' · ')}</p>}
                </div>
                <div className="row wrap" style={{ gap: 8 }}>
                  <button className="btn btn-outline btn-sm" onClick={() => treinar(i)}><Icon name="filter" size={15} />Questões dela</button>
                  <button className="btn btn-primary btn-sm" disabled={!f} onClick={() => simulado(i)}><Icon name="simulado" size={15} />Simulado no formato</button>
                </div>
              </div>
            </div>
          )
        })}
      </>)}
    </div>
  )
}
