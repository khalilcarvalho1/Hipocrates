import { useState } from 'react'
import { Icon } from '@/ui/Icon'
import { Drawer, Toggle, fmt, useToast } from '@/ui/kit'
import { QIndex } from '@/lib/qindex'
import { useStore } from '@/lib/store'

const MAX_PDF = 300

/** Baixar uma lista (ou a seleção aberta) em PDF com a marca do Hipócrates. */
export function PdfDrawer({ idx, ids, nome, onClose }: { idx: QIndex; ids: string[]; nome: string; onClose: () => void }) {
  const { data } = useStore()
  const toast = useToast()
  const [gabarito, setGabarito] = useState(true)
  const [comentarios, setComentarios] = useState(true)
  const [imagens, setImagens] = useState(true)
  const [anotacoes, setAnotacoes] = useState(true)
  const [quantas, setQuantas] = useState(Math.min(ids.length, MAX_PDF))
  const [prog, setProg] = useState<string | null>(null)

  const gerar = async () => {
    setProg('Começando…')
    try {
      const { gerarPdf } = await import('@/lib/pdf')
      const blob = await gerarPdf(idx, ids.slice(0, quantas), nome, { gabarito, comentarios, imagens, anotacoes, anotacoesDoAluno: data.anotacoes }, setProg)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'questoes'}-hipocrates.pdf`
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      toast('PDF pronto')
      onClose()
    } catch (e: any) {
      setProg(null)
      toast(`Não consegui gerar o PDF: ${String(e?.message || e).slice(0, 80)}`)
    }
  }

  return (
    <Drawer title="Baixar em PDF" onClose={onClose} width={460}
      footer={<button className="btn btn-primary btn-lg btn-block" disabled={!!prog || !quantas} onClick={gerar}><Icon name="download" size={17} />{prog || `Gerar PDF com ${fmt(quantas)} questões`}</button>}>
      <p className="muted small mb-16">Capa com o selo do Hipócrates, questões com as alternativas e, no fim, o gabarito oficial. Ótimo para imprimir ou estudar no tablet.</p>
      {ids.length > MAX_PDF && <div className="alert mb-16">Cabem até {MAX_PDF} questões por PDF. Vão as {MAX_PDF} primeiras desta seleção.</div>}
      <div className="field">
        <span>Quantas questões</span>
        <input className="input" type="number" min={1} max={Math.min(ids.length, MAX_PDF)} value={quantas} onChange={e => setQuantas(Math.max(1, Math.min(Math.min(ids.length, MAX_PDF), +e.target.value || 1)))} />
      </div>
      <div className="pdf-op"><span>Gabarito no fim</span><Toggle on={gabarito} onChange={setGabarito} label="Gabarito no fim" /></div>
      <div className="pdf-op"><span>Comentários das questões (quando houver)</span><Toggle on={comentarios} onChange={setComentarios} label="Comentários" /></div>
      <div className="pdf-op"><span>Imagens das questões</span><Toggle on={imagens} onChange={setImagens} label="Imagens" /></div>
      <div className="pdf-op"><span>Suas anotações</span><Toggle on={anotacoes} onChange={setAnotacoes} label="Anotações" /></div>
    </Drawer>
  )
}
