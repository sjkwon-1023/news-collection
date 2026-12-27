import { z } from 'zod'
import type { EditorModel } from './ai.ts'
import { clean, type Candidate } from './feeds.ts'
import { editPrompt, translatePrompt } from './prompts.ts'
import type { Reading } from './read.ts'
import type { Pick } from './select.ts'
import type { SourceLink, Story } from './paper.ts'

const copy = z.object({
  title: z.string().min(5).max(48),
  summary: z.string().min(10).max(170),
})

function sourceLink({ source, publishedAt, url }: Candidate): SourceLink {
  return { source, publishedAt, url }
}

function relatedSources(pool: Candidate[], pick: Pick) {
  const seen = new Set([pool[pick.primary - 1].source])
  const links: SourceLink[] = []
  for (const n of pick.related) {
    const item = pool[n - 1]
    if (seen.has(item.source)) continue
    links.push(sourceLink(item))
    seen.add(item.source)
  }
  return links
}

export async function translate(model: EditorModel, article: Candidate, original: string[]) {
  const result: string[] = []
  for (let first = 0; first < original.length;) {
    let last = first + 1
    let size = original[first].length
    while (last < original.length && last - first < 20 && size + original[last].length < 5500) {
      size += original[last++].length
    }
    const paragraphs = original.slice(first, last)
    const response = await model.generate({
      name: 'translate_article', instructions: translatePrompt,
      input: { language: article.outlet.language, title: article.title, paragraphs },
      schema: z.object({ paragraphs: z.array(z.string().min(1)).length(paragraphs.length) }),
    })
    result.push(...response.paragraphs.map(clean))
    first = last
  }
  if (result.length !== original.length || result.some(p => !p) || !/[가-힣]/.test(result.join(''))) {
    throw new Error('한국어 번역 문단 검증 실패 · ' + article.source)
  }
  return result
}

export async function edit(model: EditorModel, pool: Candidate[], pick: Pick, reading: Reading, now: Date): Promise<Story> {
  const item = pool[pick.primary - 1]
  const language = item.outlet.language
  let body = reading.body
  let picture = reading.photo
  if (body && language !== 'ko') {
    const caption = picture && picture.caption !== item.source ? picture.caption : undefined
    const paragraphs = await translate(model, item, caption ? [...body.paragraphs, caption] : body.paragraphs)
    if (picture && caption) picture = { ...picture, originalCaption: caption, caption: paragraphs.pop()! }
    body = {
      format: body.format, original: body.paragraphs, originalTitle: item.title,
      paragraphs,
    }
  }
  const { title, summary } = await model.generate({
    name: 'edit_story', instructions: editPrompt, schema: copy,
    input: {
      issueTime: now.toISOString(), timeZone: 'Asia/Seoul', source: item.source, language,
      publishedAt: item.publishedAt, headline: item.title, intro: item.intro,
      format: body?.format, paragraphs: reading.body?.paragraphs, translation: body?.original ? body.paragraphs : undefined,
    },
  })
  if (![title, summary].every(t => /[가-힣]/.test(t))) throw new Error('한국어 기사 편집 실패 · ' + item.source)

  return {
    ...sourceLink(item), id: item.id, language, title: clean(title), summary: clean(summary),
    topic: clean(pick.topic), region: pick.region, section: pick.section,
    related: relatedSources(pool, pick), picture, body,
  }
}
