// Flashcards da base (arquivos em public/data/flashcards) em formato único com
// os flashcards que o aluno cria.
import { useEffect, useState } from 'react'
import { loadIndex } from './qindex'

export interface BaseCard { id: string; frente: string; verso: string; deck: string; base: true }

let cache: Promise<BaseCard[]> | null = null

export function loadBaseFlashcards(): Promise<BaseCard[]> {
  if (!cache) {
    cache = loadIndex().then(async idx => {
      const parts = await Promise.all(idx.flashcardFiles.map(async ff => {
        try {
          const r = await fetch(`/data/flashcards/${ff.f}.json`)
          const j = await r.json()
          return (j.flashcards || []).map((c: any) => ({
            id: `base_${ff.f}_${c.id}`, frente: c.front, verso: c.back, deck: ff.esp, base: true as const,
          }))
        } catch { return [] }
      }))
      return parts.flat()
    }).catch(() => [])
  }
  return cache
}

export function useBaseFlashcards() {
  const [cards, setCards] = useState<BaseCard[]>([])
  useEffect(() => { let v = true; loadBaseFlashcards().then(c => v && setCards(c)); return () => { v = false } }, [])
  return cards
}
