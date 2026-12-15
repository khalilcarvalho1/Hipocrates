// Gera public/data/index.json: um índice compacto de TODAS as questões para o
// filtro do banco (contagens ao vivo no navegador, sem baixar os enunciados).
//
// Árvore de assuntos (3 níveis): grande área > especialidade > tema, lida da
// taxonomia própria do Hipócrates (scripts/taxonomia.csv). Todos os temas aparecem
// no filtro, mesmo os que ainda não têm questões.
// As questões herdadas da LAMMI são classificadas pelo tema/subtema antigo
// (src/services/content-hierarchy.ts) e levadas ao tema novo pela tabela
// scripts/mapa-arquivos-lammi.csv (por arquivo) e scripts/mapa-temas-lammi.csv (por tema). Sem correspondência, ficam só na especialidade.
//
// Campos de prova (instituição, ano, finalidade, UF) são lidos do campo "source"
// das questões (ex.: "USP R1 2025"). Questões sem "source" ficam como
// "Sem instituição" e "Sem ano" até serem classificadas.
//
// Rodar sempre que entrar conteúdo novo:  npm run build:index
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DATA = path.join(ROOT, 'public', 'data')

// ── 1. Hierarquia existente (lida do .ts por regex, sem precisar compilar) ─────
const hierSrc = fs.readFileSync(path.join(ROOT, 'src', 'services', 'content-hierarchy.ts'), 'utf8')
const themeInfo = new Map() // themeId -> { tema, subtema }
{
  // percorre linha a linha guardando o tema atual
  let temaLabel = null
  let inSubtemas = false
  for (const line of hierSrc.split('\n')) {
    const temaM = line.match(/^\s{6}\{\s*$/) // abertura de tema
    if (temaM) { inSubtemas = false; continue }
    const idLabel = line.match(/^\s{8}id:\s*'([^']+)',/)
    if (idLabel) { var curTemaId = idLabel[1]; continue }
    const lab = line.match(/^\s{8}label:\s*'((?:[^'\\]|\\.)*)',/)
    if (lab && curTemaId) {
      temaLabel = lab[1].replace(/\\'/g, "'")
      themeInfo.set(curTemaId, { tema: temaLabel, subtema: null })
      continue
    }
    if (/^\s{8}subtemas:/.test(line)) { inSubtemas = true; continue }
    const sub = line.match(/\{\s*id:\s*'([^']+)',\s*label:\s*'((?:[^'\\]|\\.)*)'\s*\}/)
    if (sub && inSubtemas && temaLabel) {
      themeInfo.set(sub[1], { tema: temaLabel, subtema: sub[2].replace(/\\'/g, "'") })
    }
  }
}

// ── 2. Pasta (área do LAMMI) -> grande área e especialidade da taxonomia ──────
const AREA_MAP = {
  'cardiologia':          ['Clínica Médica', 'Cardiologia'],
  'dermatologia':         ['Clínica Médica', 'Dermatologia'],
  'endocrinologia':       ['Clínica Médica', 'Endocrinologia'],
  'gastroenterologia':    ['Clínica Médica', 'Gastroenterologia'],
  'hematologia':          ['Clínica Médica', 'Hematologia'],
  'infectologia':         ['Clínica Médica', 'Infectologia'],
  'nefrologia':           ['Clínica Médica', 'Nefrologia'],
  'neurologia':           ['Clínica Médica', 'Neurologia'],
  'oncologia':            ['Clínica Médica', 'Oncologia'],
  'pneumologia':          ['Clínica Médica', 'Pneumologia'],
  'psiquiatria':          ['Clínica Médica', 'Psiquiatria'],
  'reumatologia':         ['Clínica Médica', 'Reumatologia'],
  'geriatria':            ['Clínica Médica', 'Geriatria'],
  'medicina-emergencia':  ['Clínica Médica', 'Medicina de Emergência e Terapia Intensiva'],
  'medicina-intensiva':   ['Clínica Médica', 'Medicina de Emergência e Terapia Intensiva'],
  'cirurgia-geral':       ['Cirurgia', 'Cirurgia Geral e Trauma'],
  'oftalmologia':         ['Cirurgia', 'Oftalmologia'],
  'ortopedia':            ['Cirurgia', 'Ortopedia e Traumatologia'],
  'oficiais':             ['Outros', null],
  'otorrinolaringologia': ['Cirurgia', 'Otorrinolaringologia'],
  'urologia':             ['Cirurgia', 'Urologia'],
  'ginecologia':          ['Ginecologia e Obstetrícia', null],
  'obstetricia':          ['Ginecologia e Obstetrícia', null],
  'pediatria':            ['Pediatria', null],
  'medicina-preventiva':  ['Medicina Preventiva', null],
  'medicina-militar':     ['Cirurgia', 'Cirurgia Geral e Trauma'],
}
const GA_ORDER = ['Clínica Médica', 'Cirurgia', 'Ginecologia e Obstetrícia', 'Pediatria', 'Medicina Preventiva', 'Outros']

// ── 3. Instituições (lista pública coletada no levantamento) -> UF ────────────
const instUF = new Map()
const instCsv = '/mnt/project-files/banco-questoes/analise-estrategia/listas/instituicoes.csv'
const localInstCsv = path.join(ROOT, 'scripts', 'instituicoes-uf.csv')
const csvPath = fs.existsSync(localInstCsv) ? localInstCsv : instCsv
if (fs.existsSync(csvPath)) {
  const rows = fs.readFileSync(csvPath, 'utf8').replace(/^﻿/, '').split('\n').slice(1)
  for (const r of rows) {
    const [uf, , sigla] = r.split(',')
    if (uf && sigla) instUF.set(sigla.trim().toUpperCase(), uf.trim())
  }
}
// Siglas que aparecem nas questões e não batem 1:1 com a lista
const UF_EXTRA = {
  'USP': 'SP', 'USP-RP': 'SP', 'UNICAMP': 'SP', 'UNIFESP': 'SP', 'UNESP': 'SP', 'FAMERP': 'SP', 'FAMEMA': 'SP',
  'SUS-SP': 'SP', 'IAMSPE': 'SP', 'ABC': 'SP', 'SCM-SP': 'SP', 'HSL-SP': 'SP', 'CASA-SP': 'SP', 'HMA-SP': 'SP',
  'SCMRP': 'SP', 'FMJ': 'SP', 'UNAERP': 'SP', 'HSJC': 'SP', 'ISCMSC': 'SP', 'SES-DF': 'DF', 'HOB-DF': 'DF',
  'PSU-GO': 'GO', 'UERJ': 'RJ', 'UEL': 'PR', 'UEPA': 'PA', 'SUS-BA': 'BA', 'UERN': 'RN', 'PUC-RS': 'RS',
  'ENARE': 'BR', 'INEP': 'BR', 'REVALIDA': 'BR', 'HNJ': 'SP', 'SCML': 'SP', 'ISCMA': 'SP', 'SCMMA': 'SP', 'CMC': 'PR',
  'FGV': 'BR',
}

const FIN_MAP = [
  [/^R1$/i, 'Residência · Acesso direto'],
  [/^R3CM$/i, 'R+ · Clínica Médica'],
  [/^R3CG$/i, 'R+ · Cirurgia'],
  [/^REVALIDA( REVALIDA)?$/i, 'Revalida'],
  [/^OUTRAS PROVAS$/i, 'Outras provas'],
]

function parseSource(src) {
  if (!src) return { inst: 'Sem instituição', ano: null, fin: 'Sem finalidade', prova: null }
  const s = src.trim().replace(/\s+/g, ' ')
  const m = s.match(/^(.*?)(?:\s+(R1|R3CM|R3CG|REVALIDA(?: REVALIDA)?|OUTRAS PROVAS))?(?:\s+(\d{4}))?$/i)
  let inst = (m?.[1] || s).trim()
  const finRaw = m?.[2] || ''
  const ano = m?.[3] ? Number(m[3]) : null
  if (/^INEP$/i.test(inst)) inst = 'INEP (Revalida)'
  let fin = 'Sem finalidade'
  for (const [re, label] of FIN_MAP) if (re.test(finRaw)) { fin = label; break }
  if (fin === 'Sem finalidade' && /revalida/i.test(s)) fin = 'Revalida'
  return { inst, ano, fin, prova: s }
}

function ufFor(inst) {
  const key = inst.toUpperCase().split(' ')[0]
  return UF_EXTRA[key] || instUF.get(key) || UF_EXTRA[inst.toUpperCase()] || instUF.get(inst.toUpperCase()) || null
}

// ── 4. Árvore da taxonomia e tabela de correspondência ───────────────────────
function lerCsv(arquivo) {
  const linhas = fs.readFileSync(arquivo, 'utf8').replace(/^\uFEFF/, '').split('\n').filter(l => l.trim())
  const celulas = l => {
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
  const [cab, ...resto] = linhas.map(celulas)
  return resto.map(r => Object.fromEntries(cab.map((k, i) => [k, r[i] ?? ''])))
}
const taxonomia = lerCsv(path.join(__dirname, 'taxonomia.csv'))
const espDaGa = new Map() // especialidade -> grande área
for (const t of taxonomia) espDaGa.set(t.especialidade, t.grande_area)
function validarMapa(nome, m) {
  if (!espDaGa.has(m.especialidade)) throw new Error(`${nome}: especialidade fora da taxonomia: ${m.especialidade}`)
  if (m.tema && !taxonomia.some(t => t.especialidade === m.especialidade && t.tema === m.tema)) throw new Error(`${nome}: tema fora da taxonomia: ${m.especialidade} > ${m.tema}`)
}
// mapa por arquivo (vale primeiro): "pasta/arquivo|theme" ou "pasta/arquivo|*" -> [especialidade, tema]
const mapaArq = new Map()
for (const m of lerCsv(path.join(__dirname, 'mapa-arquivos-lammi.csv'))) {
  validarMapa('mapa-arquivos-lammi.csv', m)
  mapaArq.set(`${m.arquivo}|${m.theme}`, [m.especialidade, m.tema])
}
// mapa por questão (vale antes de tudo): id -> [especialidade, tema], para questões fora do assunto do arquivo
const mapaQ = new Map()
for (const m of lerCsv(path.join(__dirname, 'mapa-questoes-lammi.csv'))) {
  validarMapa('mapa-questoes-lammi.csv', m)
  mapaQ.set(m.id, [m.especialidade, m.tema])
}
const mapa = new Map() // "pasta|tema|subtema" -> [especialidade, tema]
for (const m of lerCsv(path.join(__dirname, 'mapa-temas-lammi.csv'))) {
  if (!espDaGa.has(m.especialidade)) throw new Error(`mapa-temas-lammi.csv: especialidade fora da taxonomia: ${m.especialidade}`)
  if (m.tema && !taxonomia.some(t => t.especialidade === m.especialidade && t.tema === m.tema)) throw new Error(`mapa-temas-lammi.csv: tema fora da taxonomia: ${m.especialidade} > ${m.tema}`)
  mapa.set(`${m.pasta}|${m.tema_lammi}|${m.subtema_lammi}`, [m.especialidade, m.tema])
}

const subjects = [] // { l, p }
const subjectKey = new Map() // "a|b|c" -> idx
function subjectIdx(pathParts) {
  let parent = -1
  let key = ''
  for (const label of pathParts) {
    key = key ? `${key}|${label}` : label
    if (!subjectKey.has(key)) {
      subjects.push({ l: label, p: parent })
      subjectKey.set(key, subjects.length - 1)
    }
    parent = subjectKey.get(key)
  }
  return parent
}
// a árvore inteira vem da taxonomia, na ordem das grandes áreas
for (const ga of GA_ORDER) {
  subjectIdx([ga])
  for (const t of taxonomia) if (t.grande_area === ga) subjectIdx([ga, t.especialidade, t.tema])
}
for (const t of taxonomia) subjectIdx([t.grande_area, t.especialidade, t.tema])

function assuntoDaQuestao(area, info, arquivo, theme, id) {
  const ma = mapaQ.get(id) || mapaArq.get(`${arquivo}|${theme}`) || mapaArq.get(`${arquivo}|*`)
  if (ma) {
    const [esp, tema] = ma
    return subjectIdx(tema ? [espDaGa.get(esp), esp, tema] : [espDaGa.get(esp), esp])
  }
  if (info) {
    const m = mapa.get(`${area}|${info.tema}|${info.subtema ?? ''}`) || mapa.get(`${area}|${info.tema}|*`)
    if (m) {
      const [esp, tema] = m
      return subjectIdx(tema ? [espDaGa.get(esp), esp, tema] : [espDaGa.get(esp), esp])
    }
    semMapa.add(`${area}|${info.tema}|${info.subtema ?? ''}`)
  }
  const [ga, esp] = AREA_MAP[area] || ['Outros', null]
  return subjectIdx(esp && espDaGa.has(esp) ? [ga, esp] : [ga])
}
const semMapa = new Set()

const dict = { inst: [], fin: [], uf: [], banca: [], file: [] }
const dIdx = { inst: new Map(), fin: new Map(), uf: new Map(), banca: new Map(), file: new Map() }
function d(kind, v) {
  if (v == null) return -1
  if (!dIdx[kind].has(v)) { dict[kind].push(v); dIdx[kind].set(v, dict[kind].length - 1) }
  return dIdx[kind].get(v)
}
const DIF = { facil: 1, 'fácil': 1, media: 2, 'média': 2, medio: 2, dificil: 3, 'difícil': 3 }

const rows = []
const qDir = path.join(DATA, 'questions')
let unknownThemes = new Set()
for (const area of fs.readdirSync(qDir).sort()) {
  const areaDir = path.join(qDir, area)
  if (!fs.statSync(areaDir).isDirectory()) continue
  for (const file of fs.readdirSync(areaDir).sort()) {
    if (!file.endsWith('.json')) continue
    const json = JSON.parse(fs.readFileSync(path.join(areaDir, file), 'utf8'))
    const qs = json.questions || []
    if (!qs.length) continue
    const fileI = d('file', `${area}/${file.replace(/\.json$/, '')}`)
    for (const q of qs) {
      const info = themeInfo.get(q.theme)
      if (!info && !q.taxonomia) unknownThemes.add(q.theme)
      let sIdx, src
      if (q.taxonomia) {
        // questões de provas oficiais: tema já classificado na taxonomia própria
        validarMapa(`${area}/${file}`, q.taxonomia)
        const { especialidade: esp, tema } = q.taxonomia
        sIdx = subjectIdx(tema ? [espDaGa.get(esp), esp, tema] : [espDaGa.get(esp), esp])
      } else {
        sIdx = assuntoDaQuestao(area, info, `${area}/${file.replace(/\.json$/, '')}`, q.theme, q.id)
      }
      if (q.prova) src = { inst: q.prova.instituicao, ano: q.prova.ano, fin: q.prova.finalidade, uf: q.prova.uf }
      else src = parseSource(q.source)
      rows.push([
        q.id,
        fileI,
        sIdx,
        d('inst', src.inst),
        src.ano ?? 0,
        d('fin', src.fin),
        d('uf', src.inst === 'Sem instituição' ? null : (src.uf || ufFor(src.inst))),
        d('banca', q.banca || null),
        DIF[(q.difficulty || '').toLowerCase()] || 0,
        q.image_url ? 1 : 0,
        q.anulada ? 1 : 0,
      ])
    }
  }
}

// ── 5. Flashcards disponíveis ────────────────────────────────────────────────
const fcFiles = []
const fDir = path.join(DATA, 'flashcards')
for (const area of fs.existsSync(fDir) ? fs.readdirSync(fDir).sort() : []) {
  const areaDir = path.join(fDir, area)
  if (!fs.statSync(areaDir).isDirectory()) continue
  for (const file of fs.readdirSync(areaDir)) {
    if (!file.endsWith('.json')) continue
    try {
      const j = JSON.parse(fs.readFileSync(path.join(areaDir, file), 'utf8'))
      const n = (j.flashcards || []).length
      if (n) fcFiles.push({ f: `${area}/${file.replace(/\.json$/, '')}`, n, esp: (AREA_MAP[area] || [null, area])[1] || (AREA_MAP[area] || [area])[0] })
    } catch { /* ignora */ }
  }
}

const out = {
  geradoEm: new Date().toISOString(),
  colunas: ['id', 'arquivo', 'assunto', 'instituicao', 'ano', 'finalidade', 'uf', 'banca', 'dificuldade', 'imagem', 'anulada'],
  assuntos: subjects,
  instituicoes: dict.inst,
  finalidades: dict.fin,
  ufs: dict.uf,
  bancas: dict.banca,
  arquivos: dict.file,
  flashcards: fcFiles,
  questoes: rows,
}
fs.writeFileSync(path.join(DATA, 'index.json'), JSON.stringify(out))
console.log(`index.json: ${rows.length} questões, ${subjects.length} assuntos, ${dict.inst.length} instituições, ${fcFiles.length} arquivos de flashcards`)
if (semMapa.size) console.log('Temas da LAMMI sem linha em mapa-temas-lammi.csv (ficaram só na especialidade):', [...semMapa].join('; '))
if (unknownThemes.size) console.log('Temas sem correspondência na hierarquia:', [...unknownThemes].slice(0, 30).join(', '), unknownThemes.size > 30 ? '…' : '')
