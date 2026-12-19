// Junta ao índice do banco (public/data/index.json, gerado por build-index.mjs
// a partir dos arquivos) as questões das tabelas questoes e provas do Supabase.
//
// Roda no build da Vercel (npm run build), com VITE_SUPABASE_URL e
// VITE_SUPABASE_ANON_KEY, que só leem (RLS "leitura publica"). O índice final
// fica como arquivo estático na Vercel: o aluno baixa o índice compacto uma vez
// e o Supabase só entrega o texto das questões da página aberta.
//
// Sem as variáveis, ou se o Supabase não responder, o índice dos arquivos fica
// como está e o build segue.
//
// As questões oficiais que estavam em arquivo (id "of-<id do banco>") saem do
// índice quando a mesma questão existe no banco; o par antigo -> novo vai em
// "aliases", para as respostas antigas continuarem ligadas.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ufFor } from './uf.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const ARQ = path.join(ROOT, 'public', 'data', 'index.json')

const URL_SB = (process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
const KEY = process.env.VITE_SUPABASE_ANON_KEY || ''

if (!URL_SB || !KEY || /placeholder/.test(URL_SB)) {
  console.log('build-index-db: sem VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY; índice só com os arquivos.')
  process.exit(0)
}

async function pagina(tabela, select, depoisDe) {
  const q = new URLSearchParams({ select, order: 'id.asc', limit: '1000' })
  if (depoisDe) q.set('id', `gt.${depoisDe}`)
  for (let tentativa = 1; ; tentativa++) {
    try {
      const r = await fetch(`${URL_SB}/rest/v1/${tabela}?${q}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } })
      if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 200)}`)
      return await r.json()
    } catch (e) {
      if (tentativa >= 4) throw e
      await new Promise(res => setTimeout(res, 1500 * tentativa))
    }
  }
}

async function tudo(tabela, select) {
  const out = []
  let ultimo = null
  for (;;) {
    const lote = await pagina(tabela, select, ultimo)
    out.push(...lote)
    if (lote.length < 1000) return out
    ultimo = lote[lote.length - 1].id
  }
}

// Nomes de finalidade: o mesmo vocabulário das provas que já estavam no site.
// Nomes de R+ vêm às vezes cortados na origem ("Cardiologia R", "Atendimento Ao",
// "Cardiologia Cardio-"): o resto solto sai e, quando há um nome inteiro que começa
// igual, ele é usado.
const FIM_SOLTO = /^(e|de|da|do|das|dos|em|ao|com|ou|para|r|\/|-)$/i
const MINUSCULAS = /^(e|de|da|do|das|dos|em|ao|com|ou|para)$/i
const CANON = [
  [/^Clínica( Médica)?$/i, 'Clínica Médica'],
  [/^Medicina (De|Da) Família( E)?( Comunidade)?$/i, 'Medicina de Família e Comunidade'],
  [/^Ortopedia( E| \/)?( Traumatologia)?$/i, 'Ortopedia e Traumatologia'],
  [/^Psiquiatria Da Infância( E Da Adolescência)?$/i, 'Psiquiatria da Infância e da Adolescência'],
  [/^(Especialidades|Medicina)$/i, 'Várias áreas'],
]
function areaCrua(f) {
  let s = (f || '').trim().replace(/\s+/g, ' ')
  if (/^R\+ · /.test(s)) s = 'R Mais ' + s.slice(4)
  if (!/^R Mais /i.test(s)) return null
  return s.slice(7).replace(/^Em /i, '').trim()
}
function tirarFimSolto(area) {
  const w = area.split(' ').filter(Boolean)
  let cortada = false
  while (w.length) {
    const u = w[w.length - 1]
    if (u.length > 1 && u.endsWith('/')) { w[w.length - 1] = u.slice(0, -1); cortada = true }
    else if (FIM_SOLTO.test(u) || u.endsWith('-')) { w.pop(); cortada = true }
    else break
  }
  return { area: w.join(' '), cortada }
}
let completar = new Map()
function prepararAreas(nomes) {
  const inteiras = new Set()
  for (const n of nomes) { const a = areaCrua(n); if (a && !tirarFimSolto(a).cortada) inteiras.add(a) }
  completar = new Map()
  for (const n of nomes) {
    const a = areaCrua(n)
    if (!a || !tirarFimSolto(a).cortada) continue
    const alvo = [...inteiras].filter((x) => x.toLowerCase().startsWith(a.toLowerCase() + (a.endsWith('-') ? '' : ' ')) || (a.endsWith('-') && x.toLowerCase().startsWith(a.toLowerCase())))
    if (alvo.length === 1) completar.set(a, alvo[0])
  }
}
function finalidade(f) {
  if (!f) return 'Sem finalidade'
  let s = f.trim().replace(/\s+-$/, '').replace(/\s+/g, ' ')
  if (/^R1 Acesso Direto$/i.test(s) || /^Residência · Acesso direto$/i.test(s)) return 'R1 · Acesso direto'
  let area = areaCrua(s)
  if (area === null) return s
  if (/caderno|constante|n[ãa]o identificad|n[ãa]o informad/i.test(area)) return 'R+ · Área não informada'
  area = completar.get(area) || area
  if (/(^| )ou( |$)/i.test(area)) return 'R+ · Várias áreas'
  area = tirarFimSolto(area).area
  if (!area) return 'R+ · Área não informada'
  for (const [re, nome] of CANON) if (re.test(area)) { area = nome; break }
  area = area.split(' ').map((w, i) => (i && MINUSCULAS.test(w) ? w.toLowerCase() : w)).join(' ')
  return `R+ · ${area}`
}

const t0 = Date.now()
let provas, questoes
try {
  provas = await tudo('provas', 'id,banca,instituicao,uf,ano,finalidade')
  // colunas mais novas primeiro; se o banco ainda não as tem, segue com as anteriores
  const BASE = 'id,prova_id,numero,taxonomia_codigo,tem_imagem,anulada'
  for (const extra of [',prova_de_titulo,so_na_prova,oculta', ',prova_de_titulo', '']) {
    try { questoes = await tudo('questoes', BASE + extra); break } catch (e) {
      if (!extra) throw e
      console.warn(`build-index-db: sem as colunas ${extra.slice(1)} (${e.message.slice(0, 80)}); tentando sem elas.`)
    }
  }
} catch (e) {
  console.warn(`build-index-db: Supabase não respondeu (${e.message}); índice só com os arquivos.`)
  process.exit(0)
}
if (!questoes.length) {
  console.warn('build-index-db: a tabela questoes veio vazia; índice só com os arquivos.')
  process.exit(0)
}

const idx = JSON.parse(fs.readFileSync(ARQ, 'utf8'))

// ── assuntos: caminho "GA|Especialidade|Tema" -> posição na árvore já gerada
const chave = new Map()
idx.assuntos.forEach((s, i) => {
  const partes = []
  for (let p = i; p >= 0; p = idx.assuntos[p].p) partes.unshift(idx.assuntos[p].l)
  chave.set(partes.join('|'), i)
})
function celulas(l) {
  const out = []; let cur = ''; let q = false
  for (let i = 0; i < l.length; i++) {
    const c = l[i]
    if (q) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++ } else if (c === '"') q = false; else cur += c }
    else if (c === '"') q = true
    else if (c === ',') { out.push(cur); cur = '' }
    else cur += c
  }
  out.push(cur)
  return out.map(x => x.trim())
}
const taxonomia = new Map()
let temaNaoAchado = 0
for (const linha of fs.readFileSync(path.join(__dirname, 'taxonomia.csv'), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).slice(1)) {
  if (!linha.trim()) continue
  const [codigo, ga, esp, tema] = celulas(linha)
  const i = chave.get([ga, esp, tema].join('|'))
  if (i == null) temaNaoAchado++
  taxonomia.set(codigo, i ?? chave.get([ga, esp].join('|')) ?? chave.get(ga))
}
if (temaNaoAchado) console.warn(`build-index-db: ${temaNaoAchado} temas da taxonomia sem lugar na árvore (ficam na especialidade)`)
const outros = chave.get('Outros') ?? 0

// ── dicionários novos, com os nomes dos arquivos e do banco juntos
const dict = { inst: [], fin: [], uf: [], banca: [], file: idx.arquivos }
const dIdx = { inst: new Map(), fin: new Map(), uf: new Map(), banca: new Map() }
function d(kind, v) {
  if (v == null || v === '') return -1
  if (!dIdx[kind].has(v)) { dict[kind].push(v); dIdx[kind].set(v, dict[kind].length - 1) }
  return dIdx[kind].get(v)
}

// ── questões dos arquivos: tira as oficiais que agora vêm do banco
const noBanco = new Set(questoes.map(q => q.id))
prepararAreas([...provas.map((p) => p.finalidade), ...idx.finalidades])
const aliases = []
const linhasArquivo = []
for (const q of idx.questoes) {
  const [id, file, subj, inst, ano, fin, uf, banca, dif, img, anul] = q
  if (id.startsWith('of-') && noBanco.has(id.slice(3))) { aliases.push([id, id.slice(3)]); continue }
  linhasArquivo.push([id, file, subj,
    d('inst', inst >= 0 ? idx.instituicoes[inst] : null), ano,
    d('fin', fin >= 0 ? finalidade(idx.finalidades[fin]) : null),
    d('uf', uf >= 0 ? idx.ufs[uf] : null),
    d('banca', banca >= 0 ? idx.bancas[banca] : null), dif, img, anul])
}

// ── provas do banco
const provaIdx = new Map()
const provasOut = []
for (const p of provas) {
  const inst = (p.instituicao || '').trim() || 'Sem instituição'
  const banca = p.banca && !/a confirmar/i.test(p.banca) ? p.banca.trim() : null
  const uf = p.uf || (inst === 'Sem instituição' ? null : ufFor(inst))
  provaIdx.set(p.id, provasOut.length)
  provasOut.push([p.id, d('inst', inst), p.ano || 0, d('fin', finalidade(p.finalidade)), d('uf', uf), d('banca', banca)])
}

// ── questões do banco: [prova, número, assunto, marcas(1 imagem, 2 anulada, 4 prova de título, 8 só na prova inteira), id quando foge do padrão]
// (oculta = true fica fora do site; continua no Supabase)
const qdb = []
let semProva = 0, semAssunto = 0, foraDoPadrao = 0
let ocultas = 0, soNaProva = 0
for (const q of questoes) {
  if (q.oculta) { ocultas++; continue }
  if (q.so_na_prova) soNaProva++
  const p = provaIdx.get(q.prova_id)
  if (p == null) { semProva++; continue }
  let subj = q.taxonomia_codigo ? taxonomia.get(q.taxonomia_codigo) : undefined
  if (subj == null) { subj = outros; semAssunto++ }
  const linha = [p, q.numero || 0, subj, (q.tem_imagem ? 1 : 0) | (q.anulada ? 2 : 0) | (q.prova_de_titulo ? 4 : 0) | (q.so_na_prova ? 8 : 0)]
  if (q.id !== `${q.prova_id}-q${String(q.numero).padStart(3, '0')}`) { linha.push(q.id); foraDoPadrao++ }
  qdb.push(linha)
}

// ── dificuldade real: pelo acerto dos alunos, só com 20 respostas ou mais (função hip_dificuldade, se existir)
const qdif = []
try {
  const r = await fetch(`${URL_SB}/rest/v1/rpc/hip_dificuldade`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_minimo: 20 }) })
  if (r.ok) {
    const pos = new Map()
    qdb.forEach((l, i) => pos.set(l[4] || `${provasOut[l[0]][0]}-q${String(l[1]).padStart(3, '0')}`, i))
    for (const x of await r.json()) {
      const i = pos.get(x.questao_id)
      if (i == null || !x.total) continue
      const a = x.acertos / x.total
      qdif.push([i, a >= 0.7 ? 1 : a >= 0.4 ? 2 : 3])
    }
  } else console.log(`build-index-db: sem dificuldade real ainda (HTTP ${r.status})`)
} catch (e) { console.log(`build-index-db: sem dificuldade real ainda (${e.message})`) }

const out = {
  ...idx,
  geradoEm: new Date().toISOString(),
  instituicoes: dict.inst, finalidades: dict.fin, ufs: dict.uf, bancas: dict.banca,
  questoes: linhasArquivo,
  provas: provasOut,
  qdb,
  qdif,
  aliases,
}
fs.writeFileSync(ARQ, JSON.stringify(out))
console.log(`build-index-db: ${qdb.length} questões do banco (${provasOut.length} provas) + ${linhasArquivo.length} dos arquivos; ` +
  `${aliases.length} oficiais dos arquivos trocadas pelas do banco; ${semAssunto} sem tema (em Outros); ${semProva} sem prova; ` +
  `${foraDoPadrao} ids fora do padrão; ${questoes.filter(q => q.prova_de_titulo).length} de prova de título; ${soNaProva} só na prova inteira; ${ocultas} ocultas; ${qdif.length} com dificuldade real; ${(fs.statSync(ARQ).size / 1e6).toFixed(1)} MB; ${((Date.now() - t0) / 1000).toFixed(0)} s`)
