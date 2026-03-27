export type InferenceConfidence = 'high' | 'medium' | 'low'

export interface InferenceNote {
  label: string
  confidence: InferenceConfidence
}

export interface EpisodeSuggestion {
  source: string
  count: number
  confidence: InferenceConfidence
  reason: string
}

export interface EpubAnalysis {
  title?: string
  author?: string
  language?: string
  sampleText: string
  totalCharacters: number
  averageCharactersPerDocument?: number
  averageCharactersPerEpisode?: number
  suggestedEpisodeCount?: number
  suggestions: EpisodeSuggestion[]
  notes: InferenceNote[]
}

export interface CalculationInput {
  minutes: number
  episodeCount: number
  averageCharactersPerEpisode: number
  sampleText?: string
}

export interface CalculationResult {
  totalCharactersRead: number
  charactersPerMinute: number
  estimatedWordsRead: number
  wordsPerMinute: number
  wordsPerCharacter: number
  heuristicSummary: string
}
