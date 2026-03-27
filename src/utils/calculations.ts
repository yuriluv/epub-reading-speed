import type { CalculationInput, CalculationResult } from '../types'

const DEFAULT_WORDS_PER_CHARACTER = 0.36

export function sanitizePositiveNumber(value: string | number) {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

export function countEstimatedWords(text: string) {
  const visible = text.replace(/\s+/g, ' ').trim()
  if (!visible) return 0

  const englishTokens = visible.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) ?? []
  const koreanChars = visible.match(/[가-힣]/g) ?? []
  const digitTokens = visible.match(/\d+(?:[.,]\d+)*/g) ?? []
  const consumedChars = englishTokens.join('').length + koreanChars.length + digitTokens.join('').length
  const remainingVisibleChars = visible.replace(/\s/g, '').length - consumedChars

  return englishTokens.length + digitTokens.length + koreanChars.length / 2.4 + Math.max(remainingVisibleChars, 0) / 5
}

export function getWordsPerCharacter(sampleText?: string) {
  const estimatedWords = countEstimatedWords(sampleText ?? '')
  const visibleChars = (sampleText ?? '').replace(/\s/g, '').length

  if (estimatedWords > 0 && visibleChars > 0) {
    return estimatedWords / visibleChars
  }

  return DEFAULT_WORDS_PER_CHARACTER
}

export function formatHeuristicSummary(sampleText?: string) {
  if (sampleText && sampleText.trim()) {
    return 'EPUB 본문 샘플을 기준으로 영문 단어 수와 한글 글자 수를 섞어 추정했습니다. 한글은 약 2.4자당 1단어로 계산합니다.'
  }

  return '텍스트 샘플이 없어 혼합 한영문 기준 기본값을 사용했습니다. 한글은 약 2.4자당 1단어, 영문은 토큰 단위로 계산합니다.'
}

export function calculateReadingMetrics(input: CalculationInput): CalculationResult {
  const minutes = sanitizePositiveNumber(input.minutes)
  const episodeCount = sanitizePositiveNumber(input.episodeCount)
  const averageCharactersPerEpisode = sanitizePositiveNumber(input.averageCharactersPerEpisode)
  const totalCharactersRead = episodeCount * averageCharactersPerEpisode
  const wordsPerCharacter = getWordsPerCharacter(input.sampleText)
  const estimatedWordsRead = totalCharactersRead * wordsPerCharacter

  return {
    totalCharactersRead,
    charactersPerMinute: minutes > 0 ? totalCharactersRead / minutes : 0,
    estimatedWordsRead,
    wordsPerMinute: minutes > 0 ? estimatedWordsRead / minutes : 0,
    wordsPerCharacter,
    heuristicSummary: formatHeuristicSummary(input.sampleText),
  }
}
