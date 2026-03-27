import { useEffect, useMemo, useState } from 'react'
import './App.css'
import type { EpubAnalysis } from './types'
import { analyzeEpub } from './utils/epub'
import { calculateReadingMetrics, sanitizePositiveNumber } from './utils/calculations'

function formatNumber(value: number, maximumFractionDigits = 1) {
  return new Intl.NumberFormat('ko-KR', { maximumFractionDigits }).format(value)
}

function confidenceLabel(confidence: 'high' | 'medium' | 'low') {
  if (confidence === 'high') return '높음'
  if (confidence === 'medium') return '보통'
  return '낮음'
}

export default function App() {
  const [minutes, setMinutes] = useState('60')
  const [episodeCount, setEpisodeCount] = useState('0')
  const [averageCharactersPerEpisode, setAverageCharactersPerEpisode] = useState('0')
  const [analysis, setAnalysis] = useState<EpubAnalysis | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!analysis) return

    if (analysis.suggestedEpisodeCount && sanitizePositiveNumber(episodeCount) === 0) {
      setEpisodeCount(String(Math.round(analysis.suggestedEpisodeCount)))
    }

    if (analysis.averageCharactersPerEpisode && sanitizePositiveNumber(averageCharactersPerEpisode) === 0) {
      setAverageCharactersPerEpisode(String(Math.round(analysis.averageCharactersPerEpisode)))
    }
  }, [analysis, episodeCount, averageCharactersPerEpisode])

  const metrics = useMemo(() => calculateReadingMetrics({
    minutes: sanitizePositiveNumber(minutes),
    episodeCount: sanitizePositiveNumber(episodeCount),
    averageCharactersPerEpisode: sanitizePositiveNumber(averageCharactersPerEpisode),
    sampleText: analysis?.sampleText,
  }), [analysis?.sampleText, averageCharactersPerEpisode, episodeCount, minutes])

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return

    setLoading(true)
    setError(null)

    try {
      const result = await analyzeEpub(file)
      setAnalysis(result)
      if (result.suggestedEpisodeCount) setEpisodeCount(String(Math.round(result.suggestedEpisodeCount)))
      if (result.averageCharactersPerEpisode) setAverageCharactersPerEpisode(String(Math.round(result.averageCharactersPerEpisode)))
    } catch (caughtError) {
      setAnalysis(null)
      setError(caughtError instanceof Error ? caughtError.message : 'EPUB 분석 중 오류가 발생했습니다.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page-shell">
      <main className="app-card">
        <section className="hero panel-surface">
          <div>
            <p className="eyebrow">EPUB Reading Speed Calculator</p>
            <h1>EPUB 독서 속도 계산기</h1>
            <p className="hero-copy">
              EPUB 파일에서 메타데이터와 본문을 읽어 회차 수를 제안하고, 읽은 시간과 함께 분당 글자 수 / WPM을 바로 계산합니다.
            </p>
          </div>
          <div className="hero-note">
            <strong>가정</strong>
            <p>한글은 약 2.4자당 1단어, 영문은 공백 기준 토큰으로 계산해 WPM을 추정합니다.</p>
          </div>
        </section>

        <section className="panel panel-surface">
          <div className="grid two-col">
            <label className="field upload-field">
              <span>EPUB 파일 업로드</span>
              <input type="file" accept=".epub,application/epub+zip" onChange={handleFileChange} />
              <small>파일은 브라우저 안에서만 분석되고 외부로 전송되지 않습니다.</small>
            </label>

            <label className="field">
              <span>읽은 시간(분)</span>
              <input type="number" min="0" step="1" value={minutes} onChange={(event) => setMinutes(event.target.value)} />
            </label>

            <label className="field">
              <span>읽은 회차 수</span>
              <input type="number" min="0" step="1" value={episodeCount} onChange={(event) => setEpisodeCount(event.target.value)} />
              {analysis?.suggestions.length ? (
                <small>
                  제안: {analysis.suggestions.map((suggestion) => `${suggestion.count}회 (${suggestion.reason}, ${confidenceLabel(suggestion.confidence)})`).join(' / ')}
                </small>
              ) : (
                <small>EPUB 분석값이 없으면 직접 입력해도 됩니다.</small>
              )}
            </label>

            <label className="field">
              <span>회당 평균 글자 수</span>
              <input
                type="number"
                min="0"
                step="1"
                value={averageCharactersPerEpisode}
                onChange={(event) => setAverageCharactersPerEpisode(event.target.value)}
              />
              <small>
                {analysis?.averageCharactersPerEpisode
                  ? `EPUB 분석 추정값 ${formatNumber(analysis.averageCharactersPerEpisode, 0)}자를 자동으로 넣었습니다.`
                  : '직접 입력 모드에서는 회당 평균 글자 수를 직접 넣어 주세요.'}
              </small>
            </label>
          </div>

          {loading ? <p className="status">EPUB를 분석하는 중입니다...</p> : null}
          {error ? <p className="status error">{error}</p> : null}
        </section>

        <section className="results-grid">
          <article className="metric-card panel-surface">
            <span>분당 글자 수</span>
            <strong>{formatNumber(metrics.charactersPerMinute)}</strong>
            <p>총 읽은 글자 수를 시간(분)으로 나눈 값</p>
          </article>
          <article className="metric-card panel-surface">
            <span>분당 단어 수 (WPM)</span>
            <strong>{formatNumber(metrics.wordsPerMinute)}</strong>
            <p>한글/영문 혼합 텍스트를 단순 휴리스틱으로 추정</p>
          </article>
          <article className="metric-card panel-surface">
            <span>총 예상 글자 수</span>
            <strong>{formatNumber(metrics.totalCharactersRead, 0)}</strong>
            <p>읽은 회차 수 × 회당 평균 글자 수</p>
          </article>
        </section>

        <section className="panel panel-surface">
          <div className="panel-head">
            <h2>분석 결과</h2>
            <p>{metrics.heuristicSummary}</p>
          </div>

          <div className="grid two-col">
            <div className="detail-box">
              <span>제목</span>
              <strong>{analysis?.title ?? '없음'}</strong>
            </div>
            <div className="detail-box">
              <span>저자</span>
              <strong>{analysis?.author ?? '없음'}</strong>
            </div>
            <div className="detail-box">
              <span>언어</span>
              <strong>{analysis?.language ?? '미확인'}</strong>
            </div>
            <div className="detail-box">
              <span>EPUB 총 본문 글자 수</span>
              <strong>{formatNumber(analysis?.totalCharacters ?? 0, 0)}</strong>
            </div>
          </div>

          <div className="notes">
            {(analysis?.notes ?? []).map((note) => (
              <div key={`${note.label}-${note.confidence}`} className={`note note-${note.confidence}`}>
                <strong>{confidenceLabel(note.confidence)}</strong>
                <span>{note.label}</span>
              </div>
            ))}
            {!analysis ? (
              <div className="note note-low">
                <strong>안내</strong>
                <span>EPUB 없이도 읽은 회차 수, 회당 평균 글자 수, 읽은 시간을 직접 입력해 계산할 수 있습니다.</span>
              </div>
            ) : null}
          </div>
        </section>
      </main>
    </div>
  )
}
