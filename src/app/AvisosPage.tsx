import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, Loading, dataHora, useToast } from '@/ui/kit'
import { usePageTitle } from '@/ui/Shell'
import { useAuthContext } from '@/contexts/AuthContext'
import { Aviso, TIPOS_AVISO, lerAvisos, marcarAviso, souAdmin } from '@/lib/extras'

const SITUACOES = [{ id: 'aberto', label: 'Abertos' }, { id: 'corrigido', label: 'Corrigidos' }, { id: 'descartado', label: 'Descartados' }]

/** Fila de avisos de erro dos alunos. Só aparece para quem está em hip_admins. */
export function AvisosPage() {
  usePageTitle('Avisos de erro', 'O que os alunos apontaram nas questões')
  const { user } = useAuthContext()
  const toast = useToast()
  const [admin, setAdmin] = useState<boolean | null>(null)
  const [sit, setSit] = useState('aberto')
  const [avisos, setAvisos] = useState<Aviso[] | null>(null)
  useEffect(() => { if (user) souAdmin().then(setAdmin); else setAdmin(false) }, [user])
  useEffect(() => { if (admin) { setAvisos(null); lerAvisos(sit).then(a => setAvisos(a || [])) } }, [admin, sit])
  if (admin === null) return <div className="page"><Loading /></div>
  if (!admin) return <div className="page"><Empty title="Página da revisão do banco" text="Só quem revisa o banco vê os avisos." /></div>
  const mudar = async (a: Aviso, s: string) => {
    if (await marcarAviso(a.id, s)) { setAvisos(x => (x || []).filter(y => y.id !== a.id)); toast('Aviso atualizado') }
    else toast('Não consegui atualizar')
  }
  const nomeTipo = (t: string) => TIPOS_AVISO.find(x => x.id === t)?.label || t
  return (
    <div className="page">
      <div className="seg mb-16" role="group">{SITUACOES.map(s => <button key={s.id} className={sit === s.id ? 'on' : ''} onClick={() => setSit(s.id)}>{s.label}</button>)}</div>
      {!avisos ? <Loading /> : !avisos.length ? <Empty title="Nenhum aviso aqui" /> : (
        <div className="card card-pad">
          {avisos.map(a => (
            <div key={a.id} className="aviso-linha">
              <div style={{ minWidth: 0 }}>
                <b>{nomeTipo(a.tipo)}</b> · <Link className="link" to={`/questoes/resolver?ids=${encodeURIComponent(a.questao_id)}`}>{a.questao_id}</Link>
                {a.texto && <div className="small mt-8" style={{ whiteSpace: 'pre-line' }}>{a.texto}</div>}
                <div className="muted small mt-8">{dataHora(a.criado_em)}</div>
              </div>
              <div className="row" style={{ gap: 6, alignItems: 'start' }}>
                {sit !== 'corrigido' && <button className="btn btn-primary btn-sm" onClick={() => mudar(a, 'corrigido')}>Corrigido</button>}
                {sit !== 'descartado' && <button className="btn btn-ghost btn-sm" onClick={() => mudar(a, 'descartado')}>Descartar</button>}
                {sit !== 'aberto' && <button className="btn btn-ghost btn-sm" onClick={() => mudar(a, 'aberto')}>Reabrir</button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
