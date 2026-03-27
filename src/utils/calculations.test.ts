import { describe, expect, it } from 'vitest'
import { calculateReadingMetrics, countEstimatedWords, getWordsPerCharacter } from './calculations'

describe('countEstimatedWords', () => {
  it('counts English tokens as words', () => {
    expect(countEstimatedWords('hello world from epub')).toBe(4)
  })

  it('estimates Korean text by character density', () => {
    expect(countEstimatedWords('안녕하세요반갑습니다')).toBeCloseTo(4.17, 1)
  })
})

describe('getWordsPerCharacter', () => {
  it('falls back to a default ratio without sample text', () => {
    expect(getWordsPerCharacter()).toBeCloseTo(0.36, 2)
  })
})

describe('calculateReadingMetrics', () => {
  it('calculates character and word rates', () => {
    const result = calculateReadingMetrics({
      minutes: 30,
      episodeCount: 3,
      averageCharactersPerEpisode: 2500,
      sampleText: '안녕하세요 hello world',
    })

    expect(result.totalCharactersRead).toBe(7500)
    expect(result.charactersPerMinute).toBe(250)
    expect(result.wordsPerMinute).toBeGreaterThan(0)
  })
})
