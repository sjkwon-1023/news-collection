import type { EditorModel } from './ai.ts'
import { edit } from './edit.ts'
import { collect, type Candidate } from './feeds.ts'
import { mapLimit } from './network.ts'
import { morning, type Edition } from './paper.ts'
import { readArticle } from './read.ts'
import { select, type Pick } from './select.ts'

export async function compose(
  model: EditorModel, pool: Candidate[], picks: Pick[], now: Date, visibility: Edition['visibility'],
): Promise<Edition> {
  const stories = await mapLimit(picks, 4, async pick => {
    const article = pool[pick.primary - 1]
    const reading = visibility === 'personal' ? await readArticle(article) : {}
    return edit(model, pool, pick, reading, now)
  })
  const complete = stories.filter(s => s.body && s.body.format !== 'excerpt').length
  console.log(`선정 ${stories.length}건 · 본문 ${complete}건 · AI 본문 번역 ${stories.filter(s => s.body?.original).length}건`)
  return { publishedAt: now.toISOString(), model: model.model, visibility, stories }
}

export async function generate(model: EditorModel, visibility: Edition['visibility'], previous?: Edition) {
  const now = new Date()
  const pool = await collect(now, visibility)
  const last = previous && Date.parse(previous.publishedAt)
  const recent = last && last < morning(now) && now.getTime() - last < 48 * 3_600_000
  const picks = await select(model, pool, now, recent ? previous.stories.map(s => s.title) : [])
  return compose(model, pool, picks, now, visibility)
}
