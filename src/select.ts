import { z } from 'zod'
import type { EditorModel } from './ai.ts'
import type { Candidate } from './feeds.ts'
import { regions, sections } from './paper.ts'
import { selectPrompt } from './prompts.ts'

const line = z.object({
  primary: z.number().int().positive(),
  related: z.array(z.number().int().positive()).max(2),
  section: z.enum(['news', 'economy', 'focus']),
  region: z.enum(regions),
  topic: z.string().min(1).max(12),
})
const lineup = z.object({ stories: z.array(line).min(13).max(18) })
export type Pick = z.infer<typeof line>

export function checkPicks(picks: Pick[], size: number) {
  const used = new Set<number>()
  for (const { primary, related } of picks) {
    for (const id of [primary, ...related]) {
      if (id < 1 || id > size) return '후보 목록에 없는 번호 ' + id
      if (used.has(id)) return '중복된 번호 ' + id
      used.add(id)
    }
  }
  for (const section of Object.keys(sections)) {
    const group = picks.filter(p => p.section === section)
    if (group.length < (section === 'economy' ? 3 : 4)) return section + ' 기사 부족'
    const minimum = section === 'news' ? 3 : 1
    const local = group.filter(p => p.region === '국내').length
    if (section !== 'focus' && Math.min(local, group.length - local) < minimum) {
      return section + ' 국내외 균형 부족'
    }
  }
}

export async function select(model: EditorModel, pool: Candidate[], now: Date, previousIssues: string[] = []) {
  const candidates = pool.map((article, i) => ({
    no: i + 1, source: article.source, coverage: article.outlet.coverage, section: article.outlet.section,
    language: article.outlet.language, publishedAt: article.publishedAt, title: article.title,
    intro: article.intro.slice(0, 150), hasReader: Boolean(article.outlet.paragraphs || article.feedHtml),
  }))
  let correction: string | undefined
  for (let attempt = 0; attempt < 2; attempt++) {
    const { stories } = await model.generate({
      name: 'select_stories', instructions: selectPrompt, schema: lineup,
      input: { issueTime: now.toISOString(), timeZone: 'Asia/Seoul', candidates, previousIssues, correction },
    })
    correction = checkPicks(stories, candidates.length)
    if (!correction) return stories
  }
  throw new Error('편집 결과 검증 실패 · ' + correction)
}
