import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '@/ui/Icon'
import { Empty, Loading, dataCurta, useIndex } from '@/ui/kit'
import { usePageTitle } from '@/ui/Shell'
import { LinhaNav } from '@/ui/Tela'
import { useStore } from '@/lib/store'

export function FavoritasPage() {
  usePageTitle('Favoritas e anotações', 'As questões que você marcou para rever')
  const { idx } = useIndex()
  const { data } = useStore()
  const navigate = useNavigate()
  if (!idx) return <div className="page"><Loading /></div>
  const fav = Object.keys(data.favoritas || {}).filter(id => idx.byId.has(id))
  const notas = Object.entries(data.anotacoes || {}).filter(([id]) => idx.byId.has(id)).sort((a, b) => b[1].em.localeCompare(a[1].em))
  if (!fav.length && !notas.length) {
    return <div className="page"><Empty title="Nada marcado ainda" text="Toque na estrela de uma questão para guardar nas favoritas, ou no bloco de notas para escrever uma anotação sua." action={<Link className="btn btn-primary" to="/questoes">Resolver questões</Link>} /></div>
  }
  return (
    <div className="page">
      <div className="card navlist mb-16">
        <LinhaNav icon="star" title="Questões favoritas" sub={`${fav.length} ${fav.length === 1 ? 'questão' : 'questões'}`} onClick={() => fav.length && navigate('/favoritas/resolver')} />
        <LinhaNav icon="note" title="Questões com anotação" sub={`${notas.length} ${notas.length === 1 ? 'questão' : 'questões'}`} onClick={() => notas.length && navigate('/favoritas/anotadas')} />
      </div>
      {notas.length > 0 && (
        <div className="card card-pad">
          <h3 className="h2 mb-16" style={{ fontSize: 17 }}>Suas anotações</h3>
          {notas.slice(0, 100).map(([id, n]) => {
            const r = idx.byId.get(id)!
            return (
              <button key={id} className="qnota qnota-ver mb-8" onClick={() => navigate(`/questoes/resolver?ids=${encodeURIComponent(id)}`)}>
                <span className="eyebrow"><Icon name="note" size={13} /> {idx.subjects[r.subj].label} · {dataCurta(n.em)}</span>
                <span className="qnota-txt">{n.texto.length > 280 ? `${n.texto.slice(0, 280)}…` : n.texto}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
