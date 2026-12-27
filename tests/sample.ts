import type { Candidate } from '../src/feeds.ts'
import type { Edition, Region, Story } from '../src/paper.ts'
import type { Pick } from '../src/select.ts'
import type { Source } from '../src/sources.ts'

export const now = new Date('2026-12-28T06:00:00+09:00')

export const outlet: Source = {
  name: '테스트 신문', section: 'news', coverage: '국내', domain: 'example.org',
  feed: 'https://www.example.org/rss', language: 'ko', paragraphs: 'article > p',
}

export const candidate: Candidate = {
  id: 'abc', title: '시험용 기사', url: 'https://example.org/1',
  publishedAt: now.toISOString(), intro: '수집 검증용 소개문', outlet, source: outlet.name,
}

export function sample(): Edition {
  const regions: Region[] = ['국내', '미국', '유럽', '국내', '중국', '국내']
  const stories: Story[] = Array.from({ length: 18 }, (_, index) => {
    const region = regions[index % regions.length]
    const language = region === '국내' ? 'ko' : region === '중국' ? 'zh' : 'en'
    return {
      id: 'item-' + index, source: outlet.name, publishedAt: now.toISOString(),
      title: (index + 1) + '번째 지면 표시 검증용 기사 제목',
      summary: '같은 내용을 두 번 표시하지 않는지 살펴보는 시험 문장이다. 긴 문장도 전자잉크 화면 안에서 자연스럽게 줄이 바뀌어야 한다.',
      section: index < 8 ? 'news' : index < 12 ? 'economy' : 'focus', region, language,
      related: [], url: 'https://example.org/' + index, topic: '검증',
      body: {
        format: index === 2 ? 'excerpt' : 'article',
        paragraphs: Array.from({ length: 14 }, (_, n) => (n + 1) + '번째 문단은 글자 크기와 줄 간격을 확인하기 위한 문장이다. 원문에서 표시한 문단 순서를 유지한다.'),
        original: language === 'ko' ? undefined : Array(14).fill(language === 'en' ? 'An English paragraph.' : '中文段落。'),
        originalTitle: language === 'ko' ? undefined : language === 'en' ? 'English headline' : '中文标题',
      },
    }
  })
  return { model: 'test', publishedAt: now.toISOString(), visibility: 'personal', stories }
}

export function picks(): Pick[] {
  return sample().stories.map(({ section, region, topic }, i) => ({ primary: i + 1, related: [], region, topic, section }))
}
