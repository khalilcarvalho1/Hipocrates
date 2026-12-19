// PDF de uma lista de questões com a marca do Hipócrates: capa azul-marinho
// com o selo, cabeçalho e rodapé em todas as páginas, questões com as
// alternativas, imagens, e no fim o gabarito (e, se pedido, os comentários).
// jsPDF e as fontes só são baixados quando o aluno pede o PDF.
import type { jsPDF as JsPDF } from 'jspdf'
import { QIndex, Question, getQuestions, rotuloProva } from './qindex'
import { comentarioDe } from './extras'

export interface OpcoesPdf {
  gabarito: boolean
  comentarios: boolean
  imagens: boolean
  anotacoes: boolean
  anotacoesDoAluno?: Record<string, { texto: string }>
}

const NAVY: [number, number, number] = [15, 31, 69]
const NAVY_2: [number, number, number] = [10, 18, 38]
const GOLD: [number, number, number] = [201, 162, 75]
const GOLD_2: [number, number, number] = [230, 197, 125]
const INK: [number, number, number] = [16, 26, 51]
const MUTED: [number, number, number] = [111, 120, 144]
const LINE: [number, number, number] = [221, 214, 196]
const SOFT: [number, number, number] = [248, 246, 240]

const R2 = 'https://pub-2527e6ad91eb4cccbfdbd50de1496c26.r2.dev/'

async function base64(url: string) {
  const buf = await (await fetch(url)).arrayBuffer()
  let s = ''
  const b = new Uint8Array(buf)
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Imagem em JPEG (ou PNG para o selo, que tem transparência) com o tamanho original. */
async function imagem(url: string, png = false): Promise<{ data: string; w: number; h: number } | null> {
  try {
    // as imagens do banco passam pelo próprio site (/r2/...), para o navegador deixar desenhar
    const u = url.startsWith(R2) ? `/r2/${url.slice(R2.length)}` : url
    const blob = await (await fetch(u)).blob()
    const obj = URL.createObjectURL(blob)
    const img = await new Promise<HTMLImageElement>((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = err; i.src = obj })
    const max = 1600
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k))
    const g = c.getContext('2d')!
    if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height) }
    g.drawImage(img, 0, 0, c.width, c.height)
    URL.revokeObjectURL(obj)
    return { data: c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.85), w: c.width, h: c.height }
  } catch { return null }
}

export async function gerarPdf(idx: QIndex, ids: string[], nome: string, op: OpcoesPdf, progresso: (t: string) => void): Promise<Blob> {
  progresso('Preparando o modelo…')
  const [{ jsPDF }, autoTable, reg, bold, cinzel, selo] = await Promise.all([
    import('jspdf'), import('jspdf-autotable').then(m => m.default),
    base64('/fonts/Manrope-Regular.ttf'), base64('/fonts/Manrope-Bold.ttf'), base64('/fonts/Cinzel-Bold.ttf'),
    imagem('/brand/hipocrates-selo-redondo.png', true),
  ])
  const doc: JsPDF = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  doc.addFileToVFS('Manrope-Regular.ttf', reg); doc.addFont('Manrope-Regular.ttf', 'Manrope', 'normal')
  doc.addFileToVFS('Manrope-Bold.ttf', bold); doc.addFont('Manrope-Bold.ttf', 'Manrope', 'bold')
  doc.addFileToVFS('Cinzel-Bold.ttf', cinzel); doc.addFont('Cinzel-Bold.ttf', 'Cinzel', 'bold')

  const W = 210, H = 297, M = 16, TOPO = 26, BASE = H - 18
  const largura = W - 2 * M

  // textos das questões, em lotes
  const qs = new Map<string, Question>()
  for (let i = 0; i < ids.length; i += 50) {
    progresso(`Buscando as questões (${Math.min(ids.length, i + 50)} de ${ids.length})…`)
    const m = await getQuestions(idx, ids.slice(i, i + 50))
    for (const [k, v] of m) qs.set(k, v)
  }
  const lista = ids.filter(id => qs.has(id))

  // ── capa ──────────────────────────────────────────────────────────────────
  doc.setFillColor(...NAVY_2); doc.rect(0, 0, W, H, 'F')
  doc.setFillColor(...NAVY); doc.rect(0, 0, W, 118, 'F')
  doc.setDrawColor(...GOLD); doc.setLineWidth(0.6); doc.rect(8, 8, W - 16, H - 16)
  doc.setLineWidth(0.2); doc.rect(10, 10, W - 20, H - 20)
  if (selo) doc.addImage(selo.data, 'PNG', W / 2 - 26, 30, 52, 52 * (selo.h / selo.w))
  doc.setFont('Cinzel', 'bold'); doc.setFontSize(30); doc.setTextColor(...GOLD_2)
  doc.text('HIPÓCRATES', W / 2, 104, { align: 'center', charSpace: 1.5 })
  doc.setFont('Manrope', 'normal'); doc.setFontSize(10); doc.setTextColor(...GOLD)
  doc.text('BANCO DE QUESTÕES PARA A RESIDÊNCIA MÉDICA', W / 2, 112, { align: 'center', charSpace: 0.8 })
  doc.setDrawColor(...GOLD); doc.setLineWidth(0.4); doc.line(W / 2 - 30, 130, W / 2 + 30, 130)
  doc.setFont('Manrope', 'bold'); doc.setFontSize(22); doc.setTextColor(255, 255, 255)
  const tit = doc.splitTextToSize(nome, largura - 20) as string[]
  doc.text(tit.slice(0, 3), W / 2, 146, { align: 'center', lineHeightFactor: 1.25 })
  doc.setFont('Manrope', 'normal'); doc.setFontSize(11); doc.setTextColor(200, 206, 222)
  const y0 = 146 + Math.min(3, tit.length) * 10
  doc.text(`${lista.length} ${lista.length === 1 ? 'questão' : 'questões'} · gerado em ${new Date().toLocaleDateString('pt-BR')}`, W / 2, y0, { align: 'center' })

  // resumo por grande área na capa
  const porGa = new Map<string, number>()
  for (const id of lista) { const r = idx.byId.get(id); if (r) { const g = idx.areaOf(r).ga; porGa.set(g, (porGa.get(g) || 0) + 1) } }
  let yy = y0 + 18
  doc.setFontSize(9.5)
  for (const [ga, n] of [...porGa.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7)) {
    doc.setTextColor(...GOLD_2); doc.setFont('Manrope', 'bold'); doc.text(String(n), W / 2 - 4, yy, { align: 'right' })
    doc.setTextColor(220, 225, 236); doc.setFont('Manrope', 'normal'); doc.text(ga, W / 2 + 2, yy)
    yy += 6.5
  }
  doc.setFontSize(8.5); doc.setTextColor(...GOLD)
  doc.text('Gabaritos oficiais das bancas · questões de provas de residência', W / 2, H - 22, { align: 'center' })

  // ── páginas de conteúdo ───────────────────────────────────────────────────
  const cabecalho = () => {
    doc.setFillColor(...NAVY); doc.rect(0, 0, W, 16, 'F')
    doc.setFillColor(...GOLD); doc.rect(0, 16, W, 0.8, 'F')
    if (selo) doc.addImage(selo.data, 'PNG', M, 3, 10, 10 * (selo.h / selo.w))
    doc.setFont('Cinzel', 'bold'); doc.setFontSize(11); doc.setTextColor(...GOLD_2)
    doc.text('HIPÓCRATES', M + 13, 10.2, { charSpace: 0.6 })
    doc.setFont('Manrope', 'normal'); doc.setFontSize(8.5); doc.setTextColor(210, 215, 228)
    const n = doc.splitTextToSize(nome, 110)[0]
    doc.text(n, W - M, 10.2, { align: 'right' })
  }
  const novaPagina = () => { doc.addPage(); cabecalho(); return TOPO }
  let y = novaPagina()

  const linhas = (txt: string, w: number, size: number, style: 'normal' | 'bold' = 'normal') => {
    doc.setFont('Manrope', style); doc.setFontSize(size)
    return doc.splitTextToSize(txt.replace(/\r/g, '').replace(/\t/g, ' '), w) as string[]
  }
  const alturaLinha = (size: number) => size * 0.3528 * 1.38

  const imagensCache = new Map<string, Awaited<ReturnType<typeof imagem>>>()
  let n = 0
  for (const id of lista) {
    n++
    if (n % 10 === 0) progresso(`Montando o PDF (${n} de ${lista.length})…`)
    const q = qs.get(id)!
    const r = idx.byId.get(id)
    const prova = r ? rotuloProva(idx, r) : { inst: null, ano: null, fin: null }
    const tema = r ? idx.subjects[r.subj].label : ''
    const meta = [prova.inst, prova.ano, prova.fin, tema].filter(Boolean).join('  ·  ')
    const enun = linhas(q.statement || '', largura - 12, 10.5)
    const alts = q.alternatives.map(a => ({ k: a.key.toUpperCase(), l: linhas(a.text, largura - 22, 10) }))
    const imgs: { data: string; w: number; h: number }[] = []
    if (op.imagens) {
      for (const src of (q.images?.length ? q.images : q.image_url ? [q.image_url] : [])) {
        if (!imagensCache.has(src)) imagensCache.set(src, await imagem(src))
        const im = imagensCache.get(src)
        if (im) imgs.push(im)
      }
    }
    const tamImg = (im: { w: number; h: number }) => { const w = Math.min(largura - 12, 130, (im.w / im.h) * 95); return { w, h: w * (im.h / im.w) } }
    const nota = op.anotacoes ? op.anotacoesDoAluno?.[id]?.texto : undefined
    const notaL = nota ? linhas(nota, largura - 20, 9) : []
    const altura = 10 + enun.length * alturaLinha(10.5) + imgs.reduce((a, im) => a + tamImg(im).h + 4, 0) +
      alts.reduce((a, x) => a + Math.max(1, x.l.length) * alturaLinha(10) + 3.2, 0) + (notaL.length ? notaL.length * alturaLinha(9) + 10 : 0) + 8

    // a questão inteira na mesma página sempre que couber numa página
    if (y + Math.min(altura, BASE - TOPO) > BASE) y = novaPagina()

    // número e de onde é a questão
    doc.setFillColor(...NAVY); doc.circle(M + 4.2, y + 3.2, 4.2, 'F')
    doc.setFont('Manrope', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...GOLD_2)
    doc.text(String(n), M + 4.2, y + 4.6, { align: 'center' })
    doc.setFont('Manrope', 'normal'); doc.setFontSize(8.3); doc.setTextColor(...MUTED)
    doc.text((doc.splitTextToSize(meta, largura - 14) as string[])[0] || '', M + 11, y + 4.4)
    y += 11

    const escrever = (ls: string[], x: number, size: number, cor: [number, number, number], style: 'normal' | 'bold' = 'normal') => {
      doc.setFont('Manrope', style); doc.setFontSize(size); doc.setTextColor(...cor)
      for (const l of ls) {
        if (y + alturaLinha(size) > BASE) y = novaPagina()
        doc.text(l, x, y + alturaLinha(size) * 0.75)
        y += alturaLinha(size)
      }
    }
    escrever(enun, M + 6, 10.5, INK)
    y += 2
    for (const im of imgs) {
      const t = tamImg(im)
      if (y + t.h > BASE) y = novaPagina()
      doc.setDrawColor(...LINE); doc.setLineWidth(0.2)
      doc.addImage(im.data, 'JPEG', M + 6, y, t.w, t.h)
      doc.rect(M + 6, y, t.w, t.h)
      y += t.h + 4
    }
    for (const a of alts) {
      const h = Math.max(1, a.l.length) * alturaLinha(10)
      if (y + Math.min(h, 20) > BASE) y = novaPagina()
      doc.setFillColor(...SOFT); doc.setDrawColor(...LINE); doc.setLineWidth(0.25)
      doc.roundedRect(M + 6, y - 0.6, 7, 7, 1.4, 1.4, 'FD')
      doc.setFont('Manrope', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...NAVY)
      doc.text(a.k, M + 9.5, y + 4.3, { align: 'center' })
      const y1 = y
      escrever(a.l, M + 16, 10, INK)
      y = Math.max(y, y1 + 7) + 3.2
    }
    if (notaL.length) {
      const h = notaL.length * alturaLinha(9) + 8
      if (y + h > BASE) y = novaPagina()
      doc.setFillColor(253, 248, 234); doc.setDrawColor(...GOLD); doc.setLineWidth(0.3)
      doc.roundedRect(M + 6, y, largura - 6, h, 2, 2, 'FD')
      doc.setFont('Manrope', 'bold'); doc.setFontSize(8); doc.setTextColor(...GOLD)
      doc.text('SUA ANOTAÇÃO', M + 10, y + 4.6)
      y += 6.5
      escrever(notaL, M + 10, 9, INK)
      y += 3
    }
    // separador fino entre questões
    y += 3
    if (y < BASE - 4) { doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(M + 30, y, W - M - 30, y) }
    y += 6
  }

  // ── gabarito ──────────────────────────────────────────────────────────────
  if (op.gabarito) {
    doc.addPage(); cabecalho()
    doc.setFont('Cinzel', 'bold'); doc.setFontSize(16); doc.setTextColor(...NAVY)
    doc.text('Gabarito', M, TOPO + 6)
    doc.setFont('Manrope', 'normal'); doc.setFontSize(9); doc.setTextColor(...MUTED)
    doc.text('Gabarito oficial da banca. "Anulada" quando a banca anulou a questão.', M, TOPO + 12)
    const cols = 5
    const linhasGab: string[][] = []
    const resp = lista.map((id, i) => [String(i + 1), qs.get(id)!.correct_key ? qs.get(id)!.correct_key.toUpperCase() : 'Anulada'])
    const porCol = Math.ceil(resp.length / cols)
    for (let i = 0; i < porCol; i++) {
      const l: string[] = []
      for (let c = 0; c < cols; c++) { const x = resp[c * porCol + i]; l.push(x ? x[0] : '', x ? x[1] : '') }
      linhasGab.push(l)
    }
    autoTable(doc, {
      startY: TOPO + 17, margin: { left: M, right: M, top: TOPO, bottom: 20 },
      head: [Array.from({ length: cols }, () => ['Nº', 'Resp.']).flat()],
      body: linhasGab,
      styles: { font: 'Manrope', fontSize: 9, halign: 'center', cellPadding: 1.6, textColor: INK, lineColor: LINE, lineWidth: 0.15 },
      headStyles: { fillColor: NAVY, textColor: GOLD_2, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: SOFT },
      columnStyles: Object.fromEntries(Array.from({ length: cols }, (_, c) => [[c * 2 + 1, { fontStyle: 'bold', textColor: NAVY }]]).flat()) as any,
      didDrawPage: () => cabecalho(),
    })
  }

  // ── comentários ───────────────────────────────────────────────────────────
  if (op.comentarios) {
    const com: { n: number; gab: string; texto: string; refs: string[] }[] = []
    for (let i = 0; i < lista.length; i++) {
      const q = qs.get(lista[i])!
      const r = idx.byId.get(lista[i])
      const c = q.explanation ? { texto: q.explanation, referencias: [] as string[] } : await comentarioDe(r && r.prova >= 0 ? idx.provas[r.prova] : undefined, r?.id ?? q.id)
      if (c?.texto) com.push({ n: i + 1, gab: q.correct_key ? q.correct_key.toUpperCase() : 'anulada', texto: c.texto, refs: c.referencias || [] })
    }
    if (com.length) {
      y = novaPagina()
      doc.setFont('Cinzel', 'bold'); doc.setFontSize(16); doc.setTextColor(...NAVY)
      doc.text('Comentários', M, y + 6)
      y += 14
      for (const c of com) {
        const ls = linhas(c.texto, largura - 6, 9.5)
        if (y + 14 > BASE) y = novaPagina()
        doc.setFont('Manrope', 'bold'); doc.setFontSize(10); doc.setTextColor(...NAVY)
        doc.text(`Questão ${c.n} · gabarito ${c.gab}`, M, y + 4)
        doc.setDrawColor(...GOLD); doc.setLineWidth(0.4); doc.line(M, y + 6, M + 40, y + 6)
        y += 9
        doc.setFont('Manrope', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...INK)
        for (const l of ls) { if (y + alturaLinha(9.5) > BASE) y = novaPagina(); doc.setFont('Manrope', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...INK); doc.text(l, M + 3, y + alturaLinha(9.5) * 0.75); y += alturaLinha(9.5) }
        if (c.refs.length) {
          doc.setFontSize(8); doc.setTextColor(...MUTED)
          for (const ref of c.refs) for (const l of linhas(`• ${ref}`, largura - 8, 8)) { if (y + 4 > BASE) y = novaPagina(); doc.setFont('Manrope', 'normal'); doc.setFontSize(8); doc.setTextColor(...MUTED); doc.text(l, M + 3, y + 3); y += 3.8 }
        }
        y += 5
      }
    }
  }

  // rodapé em todas as páginas menos a capa
  const total = doc.getNumberOfPages()
  for (let p = 2; p <= total; p++) {
    doc.setPage(p)
    doc.setDrawColor(...GOLD); doc.setLineWidth(0.3); doc.line(M, H - 12, W - M, H - 12)
    doc.setFont('Manrope', 'normal'); doc.setFontSize(8); doc.setTextColor(...MUTED)
    doc.text('Hipócrates · banco de questões para a residência médica', M, H - 7.5)
    doc.text(`${p - 1} de ${total - 1}`, W - M, H - 7.5, { align: 'right' })
  }
  progresso('Pronto')
  return doc.output('blob')
}
