import JSZip from 'jszip'
import { XMLParser } from 'fast-xml-parser'
import type { EpubAnalysis, EpisodeSuggestion, InferenceConfidence, InferenceNote } from '../types'

interface ManifestItem {
  id: string
  href: string
  mediaType: string
  properties: string
}

interface ParsedPackage {
  metadata: {
    title?: string
    creator?: string
    language?: string
  }
  manifest: Map<string, ManifestItem>
  spine: string[]
  opfDir: string
  tocId?: string
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  trimValues: true,
})

function asArray<T>(value: T | T[] | undefined): T[] {
  if (Array.isArray(value)) return value
  return value === undefined ? [] : [value]
}

function joinPath(baseDir: string, relative: string) {
  const stack = baseDir ? baseDir.split('/').filter(Boolean) : []
  for (const part of relative.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') {
      stack.pop()
      continue
    }
    stack.push(part)
  }
  return stack.join('/')
}

function getDirname(path: string) {
  const idx = path.lastIndexOf('/')
  return idx === -1 ? '' : path.slice(0, idx)
}

function pickText(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object' && '#text' in value) {
    const text = (value as Record<string, unknown>)['#text']
    return typeof text === 'string' ? text : undefined
  }
  return undefined
}

function confidenceRank(confidence: InferenceConfidence) {
  if (confidence === 'high') return 3
  if (confidence === 'medium') return 2
  return 1
}

function uniqueSuggestions(suggestions: EpisodeSuggestion[]) {
  const byCount = new Map<number, EpisodeSuggestion>()
  for (const suggestion of suggestions) {
    const existing = byCount.get(suggestion.count)
    if (!existing || confidenceRank(suggestion.confidence) > confidenceRank(existing.confidence)) {
      byCount.set(suggestion.count, suggestion)
    }
  }
  return [...byCount.values()].sort((a, b) => confidenceRank(b.confidence) - confidenceRank(a.confidence))
}

function parseContainer(xml: string) {
  const parsed = xmlParser.parse(xml) as { container?: { rootfiles?: { rootfile?: Array<Record<string, string>> | Record<string, string> } } }
  const rootfiles = asArray(parsed?.container?.rootfiles?.rootfile)
  const fullPath = rootfiles.find((item) => item['media-type'] === 'application/oebps-package+xml')?.['full-path'] ?? rootfiles[0]?.['full-path']
  if (!fullPath || typeof fullPath !== 'string') {
    throw new Error('EPUB package 경로를 찾을 수 없습니다.')
  }
  return fullPath
}

function parsePackage(xml: string, opfPath: string): ParsedPackage {
  const parsed = xmlParser.parse(xml) as { package: Record<string, any> }
  const pkg = parsed.package
  const metadataNode = pkg.metadata ?? {}
  const manifestNode = asArray(pkg.manifest?.item)
  const spineNode = asArray(pkg.spine?.itemref)
  const manifest = new Map<string, ManifestItem>()

  for (const item of manifestNode) {
    manifest.set(item.id, {
      id: item.id,
      href: item.href,
      mediaType: item['media-type'] ?? '',
      properties: item.properties ?? '',
    })
  }

  return {
    metadata: {
      title: pickText(metadataNode['dc:title']) ?? pickText(asArray(metadataNode['dc:title'])[0]),
      creator: pickText(metadataNode['dc:creator']) ?? pickText(asArray(metadataNode['dc:creator'])[0]),
      language: pickText(metadataNode['dc:language']) ?? pickText(asArray(metadataNode['dc:language'])[0]),
    },
    manifest,
    spine: spineNode.map((item) => item.idref).filter(Boolean),
    opfDir: getDirname(opfPath),
    tocId: pkg.spine?.toc,
  }
}

function normalizeHref(href: string) {
  return href.split('#')[0]
}

function extractTextFromMarkup(markup: string) {
  const parser = new DOMParser()
  const doc = parser.parseFromString(markup, 'text/html')
  const text = doc.body?.textContent ?? ''
  return text.replace(/\s+/g, ' ').trim()
}

function parseNavDocument(markup: string) {
  const parser = new DOMParser()
  const doc = parser.parseFromString(markup, 'application/xhtml+xml')
  const links = Array.from(doc.querySelectorAll('nav li a'))
  return links
    .map((link) => ({
      href: normalizeHref(link.getAttribute('href') ?? ''),
      label: (link.textContent ?? '').trim(),
    }))
    .filter((item) => item.href)
}

function parseNcx(xml: string) {
  const parsed = xmlParser.parse(xml) as Record<string, any>
  const navPoints = asArray(parsed?.ncx?.navMap?.navPoint)
  const items: Array<{ href: string; label: string }> = []

  function visit(points: unknown[]) {
    for (const point of points) {
      if (!point || typeof point !== 'object') continue
      const typedPoint = point as Record<string, any>
      const content = typedPoint.content
      const href = typeof content?.src === 'string' ? normalizeHref(content.src) : ''
      const label = pickText(typedPoint.navLabel?.text) ?? ''
      if (href) items.push({ href, label })
      visit(asArray(typedPoint.navPoint))
    }
  }

  visit(navPoints)
  return items
}

function inferEpisodeSuggestions(navCount: number, tocCount: number, spineCount: number, titledDocumentCount: number) {
  const suggestions: EpisodeSuggestion[] = []

  if (navCount >= 2) {
    suggestions.push({
      source: 'navigation',
      count: navCount,
      confidence: navCount === titledDocumentCount ? 'high' : 'medium',
      reason: 'EPUB 내비게이션 항목 수를 기준으로 추정',
    })
  }

  if (tocCount >= 2) {
    suggestions.push({
      source: 'toc',
      count: tocCount,
      confidence: 'medium',
      reason: '목차 문서 항목 수를 기준으로 추정',
    })
  }

  if (titledDocumentCount >= 2) {
    suggestions.push({
      source: 'documents',
      count: titledDocumentCount,
      confidence: 'medium',
      reason: '본문 문서 중 충분한 분량이 있는 항목 수를 기준으로 추정',
    })
  }

  if (spineCount >= 2) {
    suggestions.push({
      source: 'spine',
      count: spineCount,
      confidence: suggestions.length === 0 ? 'medium' : 'low',
      reason: 'spine 문서 수를 보조 기준으로 사용',
    })
  }

  return uniqueSuggestions(suggestions)
}

export async function analyzeEpub(file: File): Promise<EpubAnalysis> {
  const zip = await JSZip.loadAsync(file)
  const containerXml = await zip.file('META-INF/container.xml')?.async('string')
  if (!containerXml) {
    throw new Error('유효한 EPUB 파일이 아닙니다. container.xml을 찾을 수 없습니다.')
  }

  const opfPath = parseContainer(containerXml)
  const packageXml = await zip.file(opfPath)?.async('string')
  if (!packageXml) {
    throw new Error('OPF 패키지 파일을 읽을 수 없습니다.')
  }

  const parsedPackage = parsePackage(packageXml, opfPath)
  const notes: InferenceNote[] = []
  const navCandidates = [...parsedPackage.manifest.values()].filter((item) => item.properties.includes('nav'))
  let navItems: Array<{ href: string; label: string }> = []

  if (navCandidates[0]) {
    const navPath = joinPath(parsedPackage.opfDir, navCandidates[0].href)
    const navMarkup = await zip.file(navPath)?.async('string')
    if (navMarkup) {
      navItems = parseNavDocument(navMarkup)
      notes.push({
        label: 'EPUB navigation 문서를 읽어 회차 수 후보를 계산했습니다.',
        confidence: navItems.length >= 2 ? 'high' : 'low',
      })
    }
  }

  let tocItems: Array<{ href: string; label: string }> = []
  if (parsedPackage.tocId) {
    const tocItem = parsedPackage.manifest.get(parsedPackage.tocId)
    if (tocItem) {
      const tocPath = joinPath(parsedPackage.opfDir, tocItem.href)
      const tocXml = await zip.file(tocPath)?.async('string')
      if (tocXml) {
        tocItems = parseNcx(tocXml)
        notes.push({
          label: 'NCX 목차를 읽어 보조 회차 수 후보를 계산했습니다.',
          confidence: tocItems.length >= 2 ? 'medium' : 'low',
        })
      }
    }
  }

  const contentItems = parsedPackage.spine
    .map((idref) => parsedPackage.manifest.get(idref))
    .filter((item): item is ManifestItem => Boolean(item))
    .filter((item) => /xhtml|html/.test(item.mediaType))

  const documentTexts: string[] = []
  const titledDocuments = new Set<string>()

  for (const item of contentItems) {
    const filePath = joinPath(parsedPackage.opfDir, item.href)
    const markup = await zip.file(filePath)?.async('string')
    if (!markup) continue

    const text = extractTextFromMarkup(markup)
    if (!text) continue

    if (text.length >= 400) titledDocuments.add(filePath)
    documentTexts.push(text)
  }

  const totalCharacters = documentTexts.reduce((sum, text) => sum + text.replace(/\s/g, '').length, 0)
  const averageCharactersPerDocument = documentTexts.length > 0 ? totalCharacters / documentTexts.length : undefined
  const suggestions = inferEpisodeSuggestions(
    new Set(navItems.map((item) => item.href)).size,
    new Set(tocItems.map((item) => item.href)).size,
    contentItems.length,
    titledDocuments.size,
  )
  const suggestedEpisodeCount = suggestions[0]?.count
  const averageCharactersPerEpisode = suggestedEpisodeCount && suggestedEpisodeCount > 0
    ? totalCharacters / suggestedEpisodeCount
    : averageCharactersPerDocument

  if (averageCharactersPerEpisode) {
    notes.push({
      label: '본문 텍스트를 추출해 회당 평균 글자 수를 계산했습니다.',
      confidence: documentTexts.length >= 2 ? 'medium' : 'low',
    })
  } else {
    notes.push({
      label: '본문 텍스트 추출이 제한되어 평균 글자 수는 직접 입력이 필요할 수 있습니다.',
      confidence: 'low',
    })
  }

  if (!parsedPackage.metadata.title && !parsedPackage.metadata.creator) {
    notes.push({
      label: '제목 또는 저자 메타데이터가 없어 파일 구조만으로 분석했습니다.',
      confidence: 'low',
    })
  }

  return {
    title: parsedPackage.metadata.title,
    author: parsedPackage.metadata.creator,
    language: parsedPackage.metadata.language,
    sampleText: documentTexts.join(' ').slice(0, 12000),
    totalCharacters,
    averageCharactersPerDocument,
    averageCharactersPerEpisode,
    suggestedEpisodeCount,
    suggestions,
    notes,
  }
}
