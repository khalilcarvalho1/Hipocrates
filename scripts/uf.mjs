// Sigla da instituição -> UF, pela lista pública de instituições (scripts/instituicoes-uf.csv).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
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

export function ufFor(inst) {
  const key = inst.toUpperCase().split(' ')[0]
  return UF_EXTRA[key] || instUF.get(key) || UF_EXTRA[inst.toUpperCase()] || instUF.get(inst.toUpperCase()) || null
}
