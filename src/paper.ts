export const sections = { news: '종합', economy: '경제', focus: '관심 분야' } as const
export type Section = keyof typeof sections
export type Language = 'ko' | 'en' | 'zh'
export const regions = ['국내', '미국', '유럽', '중국', '아시아', '중동', '아프리카', '미주', '오세아니아', '국제'] as const
export type Region = typeof regions[number]

export type SourceLink = {
  source: string
  url: string
  publishedAt: string
}

export type Picture = {
  src: string
  caption: string
  originalCaption?: string
  kind: 'photo' | 'graphic' | 'illustration'
}

export type Story = SourceLink & {
  id: string
  section: Section
  region: Region
  topic: string
  title: string
  summary: string
  language: Language
  related: SourceLink[]
  picture?: Picture
  body?: {
    format: 'article' | 'feed' | 'excerpt'
    paragraphs: string[]
    originalTitle?: string
    original?: string[]
  }
}

export type Edition = {
  publishedAt: string
  model: string
  visibility: 'personal' | 'public'
  stories: Story[]
}

export function seoulDate(date: Date) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date)
}

export function morning(now: Date) {
  const today = Date.parse(seoulDate(now) + 'T06:00:00+09:00')
  return now.getTime() < today ? today - 86_400_000 : today
}
