import { selectAll, selectOne } from 'css-select'
import { Text, type AnyNode, type Element } from 'domhandler'
import { append, removeElement, textContent } from 'domutils'
import { parseDocument } from 'htmlparser2'
import sharp from 'sharp'
import { clean, cutOff, type Candidate } from './feeds.ts'
import { allowedUrl, download } from './network.ts'
import type { Picture, Story } from './paper.ts'

export type Reading = {
  body?: Story['body']
  photo?: Picture
}

const noise = /^(?:\S+@\S+|저작권자|무단 전재|제보는|관련 기사|사진 확대|이미지 확대하기|영문 기사 보기|ⓒ|©|The post .+ appeared first on|Read more[: ]|Continue reading|Advertisement|Sign up for|Follow .+ on (?:Twitter|X)\b)/i

export function extract(html: string, candidate: Candidate, fromFeed: boolean) {
  const doc = parseDocument(html)
  const remove = (selector: string) => selectAll(selector, doc).forEach(removeElement)
  remove('script, style, noscript, nav, aside, footer, iframe, form, .advertisement, .ad, .copyright, .byline, .reporter, .subscribe, .related-articles')
  const gallery = selectAll<AnyNode, Element>(
    '.story-news figure, #articleBody figure, .news_cnt_detail_wrap figure, article figure, .entry-content figure, .left_zw img', doc,
  )
  let photo: string | undefined
  let caption = ''
  for (const figure of gallery) {
    const image = figure.name === 'img' ? figure : selectOne('img', figure)
    const src = image?.attribs.src
    if (!src || /\/reporter\/|logo|avatar|\.svg/i.test(src)) continue
    photo = src
    caption = clean(textContent(selectOne('figcaption', figure) ?? [])).replace(/^Image caption,\s*/, '').slice(0, 220)
    break
  }
  const cover = selectOne<AnyNode, Element>('meta[property="og:image"]', doc)?.attribs.content
  if (!photo && cover && !/Khan_CI|facebook[_-]|default[-_]|logo/i.test(cover)) photo = cover
  if (!photo && fromFeed) photo = selectOne<AnyNode, Element>('img', doc)?.attribs.src
  remove('figure, figcaption, table, .image-area, .photo, .caption, .adrs, .txt-copyright, .code-block, .mid_title')
  for (const node of selectAll('p, br', doc)) append(node, new Text('\n\n'))
  const selector = fromFeed ? 'p, li:not(:has(p)), h2, h3' : candidate.outlet.paragraphs!
  const blocks = selectAll(selector, doc).flatMap(node => textContent(node).split(/\n\s*\n/))
  const paragraphs = blocks.map(block => clean(block).replace(/(기자)\s+\S+@\S+$/, '$1'))
    .filter(text => text && !noise.test(text))
  const unique = paragraphs.filter((text, i) => text !== paragraphs[i - 1] && text !== candidate.title)
  let length = 0
  const limited: string[] = []
  for (const text of unique) {
    if (length + text.length > 30_000 || limited.length >= 160) break
    length += text.length
    limited.push(text)
  }
  const shortened = limited.length < unique.length || (fromFeed && /…\s*$/.test(html))
    || (limited.length === 1 && length < 350)
  const format = shortened ? 'excerpt' : fromFeed ? 'feed' : 'article'
  const body: Story['body'] = length >= 150 && limited.length > 0 ? { paragraphs: limited, format } : undefined
  return { body, photo, caption }
}

export async function pictureKind(data: Buffer) {
  // 단색 배경이 넓은 도표와 화면 캡처는 좁은 지면 칸에서 자르면 숫자나 글자가 사라진다.
  const { entropy } = await sharp(data).stats()
  return entropy < 3 ? 'graphic' : 'photo'
}

async function getPhoto(candidate: Candidate, raw?: string, caption?: string): Promise<Picture | undefined> {
  const domains = [candidate.outlet.domain, ...candidate.outlet.images ?? []]
  const page = allowedUrl(raw, domains, candidate.url)
  const feed = allowedUrl(candidate.photo, domains, candidate.url)
  for (const url of new Set([page, feed])) {
    if (!url) continue
    try {
      const buffer = await download(url, domains, 'photo')
      const image = sharp(buffer, { limitInputPixels: 36_000_000 })
      const { width, height } = await image.metadata()
      if (width < 230 || height < 120 || width / height > 4) continue
      const data = await image.rotate().resize({ width: 1100, height: 1050, fit: 'inside', withoutEnlargement: true })
        .greyscale().webp({ quality: 81 }).toBuffer()
      return {
        kind: await pictureKind(data), src: 'data:image/webp;base64,' + data.toString('base64'),
        caption: url === page && caption ? caption : candidate.source,
      }
    } catch (error) {
      console.warn(`사진 제외 · ${candidate.source} · ${error}`)
    }
  }
}

export async function readArticle(candidate: Candidate): Promise<Reading> {
  let result: ReturnType<typeof extract> | undefined
  if (candidate.feedHtml) {
    result = extract(candidate.feedHtml, candidate, true)
  } else if (candidate.outlet.paragraphs) {
    try {
      const bytes = await download(candidate.url, [candidate.outlet.domain], 'article')
      result = extract(bytes.toString(), candidate, false)
    } catch (error) {
      console.warn(`본문 제외 · ${candidate.source} · ${error}`)
    }
  }
  const photo = await getPhoto(candidate, result?.photo, result?.caption)
  if (result?.body) return { body: result.body, photo }
  const body = candidate.intro && !cutOff.test(candidate.intro)
    ? { format: 'excerpt' as const, paragraphs: [candidate.intro] } : undefined
  return { body, photo }
}
