import { createHash } from 'node:crypto'
import { selectAll } from 'css-select'
import { isTag, Text } from 'domhandler'
import { append, removeElement, textContent } from 'domutils'
import { parseDocument } from 'htmlparser2'
import { allowedUrl, download, mapLimit } from './network.ts'
import { sources, type Source } from './sources.ts'
import type { Edition, SourceLink } from './paper.ts'

export type Candidate = SourceLink & {
  id: string
  outlet: Source
  title: string
  intro: string
  feedHtml?: string
  photo?: string
}

function plain(html: string) {
  const doc = parseDocument(html)
  selectAll('script, style, noscript, iframe', doc).forEach(removeElement)
  for (const node of selectAll('br, p, li', doc)) append(node, new Text(' '))
  return clean(textContent(doc))
}

export function clean(text: string) {
  return text.replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\ufeff]/g, ' ').replace(/\s+/g, ' ').trim()
}

function canonical(raw: string, source: Source) {
  const address = allowedUrl(raw, [source.domain])
  if (!address) return
  const url = new URL(address)
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|at_|fbclid$|gclid$|plink$|cooper$|maca$)/i.test(key)) url.searchParams.delete(key)
  }
  return url.href
}

function dateOf(raw: string, source: Source) {
  let value = raw.trim().replace(/\s*T\s*(?=\d+:)/, 'T')
  if (/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d$/.test(value) && source.language === 'ko') {
    value = value.replace(' ', 'T') + '+09:00'
  }
  return Date.parse(value)
}

export const cutOff = /(?:\.{3}|·{3}|…|\[…\])$/

function excerpt(text: string, language: Source['language']) {
  if (text.length <= 500 && !cutOff.test(text)) return text
  const sentences = new Intl.Segmenter(language, { granularity: 'sentence' }).segment(text.slice(0, 501))
  const last = Array.from(sentences).at(-1)
  if (last?.index) return text.slice(0, last.index).trim()
  return text.length > 500 ? text.slice(0, 499) + '…' : text
}

export function parseFeed(xml: string, outlet: Source, now: Date): Candidate[] {
  const doc = parseDocument(xml, { xmlMode: true })
  const articles: Candidate[] = []
  const lifetime = outlet.section === 'focus' ? 7 * 24 : 42
  for (const entry of selectAll('item, entry', doc)) {
    const fields = entry.children.filter(isTag)
    const value = (name: string) => textContent(fields.find(el => el.name === name) ?? []).trim()
    const href = fields.find(el => el.name === 'link' && (!el.attribs.rel || el.attribs.rel === 'alternate'))?.attribs.href
    const url = canonical(href || value('link') || value('guid'), outlet)
    const stamp = dateOf(value('pubDate') || value('published') || value('dc:date') || value('updated'), outlet)
    const age = (now.getTime() - stamp) / 3_600_000
    if (!url || !Number.isFinite(age) || age < 0 || age > lifetime) continue
    const title = plain(value('title')).slice(0, 240)
    if (!title) continue
    const content = value('content:encoded') || value('content')
    const intro = excerpt(plain(value('description') || value('summary') || content), outlet.language)
    const photos = fields.filter(el =>
      ['media:content', 'media:thumbnail', 'enclosure', 'image'].includes(el.name)
        && !/^(video|audio)/.test(el.attribs.type || el.attribs.medium || ''),
    ).sort((a, b) => Number(b.attribs.width || 0) - Number(a.attribs.width || 0))
    articles.push({
      id: createHash('sha256').update(url).digest('hex').slice(0, 16),
      source: outlet.name, outlet, url, title, intro, publishedAt: new Date(stamp).toISOString(),
      photo: photos[0]?.attribs.url,
      feedHtml: outlet.feedBody ? content : undefined,
    })
  }
  return articles.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
}

export function distinct(articles: Candidate[]) {
  const urls = new Set<string>()
  const headlines = new Set<string>()
  return articles.filter(article => {
    const key = article.title.toLowerCase().replace(/[^\p{Letter}\p{Number}]/gu, '')
    if (urls.has(article.url) || headlines.has(key)) return false
    urls.add(article.url)
    headlines.add(key)
    return true
  })
}

export async function collect(now: Date, visibility: Edition['visibility']) {
  const selected = sources.filter(source => visibility === 'personal' || !source.privateOnly)
  const results = await mapLimit(selected, 6, async (outlet) => {
    try {
      const bytes = await download(outlet.feed, [new URL(outlet.feed).hostname, outlet.domain], 'feed')
      const items = parseFeed(bytes.toString(), outlet, now)
      if (!items.length) throw new Error('최근 기사 없음')
      return items.slice(0, outlet.limit ?? (outlet.section === 'news' ? 16 : 12))
    } catch (error) {
      console.warn(`수집 제외 · ${outlet.name} (${outlet.coverage}) · ${error}`)
      return []
    }
  })
  const pool = distinct(results.flat())
  console.log(`피드 ${results.filter(list => list.length).length}/${selected.length}개 · 중복 제거 후 ${pool.length}건`)
  for (const section of ['news', 'economy', 'focus']) {
    if (!pool.some(item => item.outlet.section === section)) throw new Error('발행 후보가 없는 면 · ' + section)
  }
  if (!pool.some(item => item.outlet.language !== 'ko') || !pool.some(item => item.outlet.language === 'ko')) {
    throw new Error('국내외 기사 수집이 불완전합니다.')
  }
  return pool
}
