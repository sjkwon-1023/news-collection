import { sections, type Edition, type Section, type Story } from '../src/paper.ts'
import { icon, sunrise } from './icons.ts'

export const tabs = { front: '1면', ...sections, saved: '저장함' }
export const areas = { all: '전체', local: '국내', world: '해외' }
export type Route = { tab: keyof typeof tabs, area: keyof typeof areas, id?: string }
export type Images = Record<'seoul' | 'world' | 'economy' | 'technology', string>

type View = {
  edition: Edition
  images: Images
  saved: Map<string, Story>
  route: Route
  list: Story[]
}

export function escapeText(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

function date(time: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('ko-KR', { ...options, timeZone: 'Asia/Seoul' }).format(new Date(time))
}

function clock(time: string) {
  return date(time, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
}

function timestamp(time: string) {
  return date(time, { month: 'long', day: 'numeric' }) + ' ' + clock(time)
}

function saveButton(story: Story, saved: boolean, label = false) {
  const action = saved ? '저장 해제' : '저장'
  return `<button class="save" data-save="${escapeText(story.id)}" aria-label="${escapeText(story.title)} ${action}" aria-pressed="${saved}">
    ${icon('bookmark')}${label ? `<span>${action}</span>` : ''}
  </button>`
}

function masthead({ edition, saved, route }: View, article?: Story) {
  const { publishedAt } = edition
  const today = date(publishedAt, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })
  const issue = `<div class="issue">${sunrise()}<div><time datetime="${publishedAt}">${today}</time>
    <div class="issued">${clock(publishedAt)} 발행</div></div></div>`
  const savedButton = `<button data-tab="saved" aria-pressed="${route.tab === 'saved'}" aria-label="저장함">
    ${icon('bookmark')}<span>저장함</span>${saved.size ? `<b>${saved.size}</b>` : ''}</button>`
  return `<header class="mast${article ? ' compact' : ''}">
    ${article ? `<button class="back" data-back>${icon('back')}<span>${route.tab === 'saved' ? '저장함' : '지면으로'}</span></button>` : issue}
    <h1><a href="#front/all" data-home>아침신문</a></h1>
    <div class="tools">
      ${article ? saveButton(article, saved.has(article.id), true) : savedButton}
      <button data-settings aria-label="보기 설정" aria-haspopup="dialog">${icon('adjust')}<span>보기 설정</span></button>
    </div>
  </header>`
}

function navigation({ tab, area }: Route) {
  const links = Object.entries(tabs).filter(([key]) => key !== 'saved').map(([key, name]) =>
    `<button data-tab="${key}" aria-pressed="${tab === key}">${name}</button>`,
  ).join('')
  const filters = Object.entries(areas).map(([key, name]) =>
    `<button data-area="${key}" aria-pressed="${area === key}">${name}</button>`,
  ).join('')
  return `<div class="navigation"><nav aria-label="지면">${links}</nav>
    <div class="areas" role="group" aria-label="지역">${icon('globe')}${filters}</div>
  </div>`
}

export function visibleStories(edition: Edition, saved: Map<string, Story>, { tab, area }: Route) {
  const collection = tab === 'saved' ? [...saved.values()].reverse() : edition.stories
  const filtered = collection.filter(item =>
    (tab === 'front' || tab === 'saved' || item.section === tab) &&
    (area === 'all' || (item.region === '국내') === (area === 'local')),
  )
  if (tab !== 'front') return filtered

  const opening = filtered.filter((item, i) => filtered.findIndex(s => s.section === item.section) === i)
  const rest = filtered.filter(item => !opening.includes(item))
  opening.push(...rest.splice(0, 3 - opening.length))
  return [...opening, ...Object.keys(sections).flatMap(key => rest.filter(item => item.section === key))]
}

function artwork(story: Story, images: Images) {
  const key = story.section === 'focus' ? 'technology' : story.section === 'economy' ? 'economy'
    : story.region === '국내' ? 'seoul' : 'world'
  return { src: images[key], kind: 'illustration', caption: sections[story.section] + '면 AI 삽화' }
}

function picture(story: Story, images: Images, mode: 'tile' | 'lead' | 'reader' | 'original') {
  const reader = mode === 'reader' || mode === 'original'
  const photo = story.picture && (reader || story.picture.kind !== 'graphic') ? story.picture : artwork(story, images)
  const caption = escapeText(mode === 'original' && story.picture?.originalCaption || photo.caption)
  if (!photo.src.startsWith('data:image/webp;base64,')) return ''
  return `<figure class="picture ${escapeText(photo.kind)}">
    <img src="${escapeText(photo.src)}" alt="${caption}" ${mode === 'tile' ? 'loading="lazy"' : ''}>
    ${reader ? `<figcaption>${caption}</figcaption>` : photo.kind === 'illustration' ? '<figcaption>AI 삽화</figcaption>' : ''}
  </figure>`
}

function tag(story: Story, feature: boolean) {
  const category = feature ? `<span class="category">${sections[story.section]}</span>` : ''
  return `<div class="kicker">${category}<span>${escapeText(story.region)}</span><i></i><span>${escapeText(story.topic)}</span></div>`
}

function tile(story: Story, view: View, style: 'lead' | 'secondary' | 'standard' | 'feature' | 'row') {
  const { saved, route, edition, images } = view
  const main = style === 'lead'
  const featured = main || style === 'secondary'
  const image = main || style === 'feature' || (style === 'row' && story.picture)
    ? picture(story, images, main ? 'lead' : 'tile') : ''
  const href = '#' + [route.tab, route.area, story.id].join('/')
  const time = route.tab === 'saved' || date(story.publishedAt, { dateStyle: 'short' }) !== date(edition.publishedAt, { dateStyle: 'short' })
    ? timestamp(story.publishedAt) : clock(story.publishedAt)
  return `<article class="tile ${style}">
    ${image}
    <div class="copy">
      ${tag(story, featured || route.tab === 'saved')}
      <h3><a href="${escapeText(href)}" data-article="${escapeText(story.id)}">${escapeText(story.title)}</a></h3>
      <p>${escapeText(story.summary)}</p>
      <div class="meta"><span>${escapeText(story.source)}</span><time datetime="${escapeText(story.publishedAt)}">${time}</time>
      ${saveButton(story, saved.has(story.id))}</div>
    </div>
  </article>`
}

function sectionTitle(title: string, section?: Section) {
  return `<div class="section-line"><h2>${title}</h2><div></div>${section ?
    `<button data-tab="${section}" aria-label="${title} 전체 보기">전체 보기${icon('right')}</button>` : ''}</div>`
}

function grid(stories: Story[], view: View): string {
  const size = Math.min(stories.length === 6 ? 4 : 5, stories.length)
  const group = stories.slice(0, size)
  const cards = group.map((s, i) => tile(s, view, i === 0 && size !== 2 ? 'feature' : 'standard'))
  const rest = stories.length > size ? grid(stories.slice(size), view) : ''
  return `<div class="grid count-${size}">${cards.join('')}</div>${rest}`
}

function front(view: View) {
  const { list, route } = view
  if (!list.length) {
    const message = route.tab === 'saved' && !view.saved.size
      ? '기사의 책갈피를 누르면 이 기기에 저장됩니다.' : '이 지역에 해당하는 기사가 없습니다.'
    return `<div class="empty"><h2>${tabs[route.tab]}</h2><p>${message}</p><button data-home>1면으로</button></div>`
  }
  if (route.tab === 'saved') {
    return sectionTitle('저장함') + list.map(story => tile(story, view, 'row')).join('')
  }
  const [lead, ...rest] = list
  const side = rest.slice(0, 2)
  const remaining = rest.slice(2)
  const stack = side.map(story => tile(story, view, 'secondary')).join('')
  const opening = `<h2 class="sr-only">주요 기사</h2><section class="opening count-${1 + side.length}" aria-label="주요 기사">
    ${tile(lead, view, 'lead')}${stack ? `<div class="column">${stack}</div>` : ''}
  </section>`
  if (route.tab !== 'front') return opening + (remaining.length ? `<div class="more">${grid(remaining, view)}</div>` : '')
  const panels = (Object.keys(sections) as Section[]).map(section => {
    const articles = remaining.filter(story => story.section === section)
    if (!articles.length) return ''
    return `<section class="panel">${sectionTitle(sections[section], section)}${grid(articles, view)}</section>`
  })
  return opening + panels.join('')
}

export function newspaper(view: View) {
  return `${masthead(view)}${navigation(view.route)}
  <main id="content">${front(view)}</main>
  <footer class="colophon">
    <p>아침신문 <span>·</span> ${escapeText(view.edition.model)} 선별·요약·번역</p>
    <button data-top>맨 위로 ${icon('up')}</button>
  </footer>`
}

function sourceUrl(url: string, label: string) {
  return url.startsWith('https://') ? `<a href="${escapeText(url)}" target="_blank" rel="noreferrer">${escapeText(label)}${icon('open')}</a>` : ''
}

function articleStep(item: Story | undefined, direction: 'left' | 'right') {
  if (!item) return '<div></div>'
  const prev = direction === 'left'
  return `<button class="step" data-article="${escapeText(item.id)}">
    <span>${prev ? icon(direction) + '이전 기사' : '다음 기사' + icon(direction)}</span>
    <strong>${escapeText(item.title)}</strong>
  </button>`
}

export function reader(view: View, story: Story, original: boolean) {
  const index = view.list.findIndex(s => s.id === story.id)
  const { body } = story
  const version = body?.original ? `<div class="versions" role="group" aria-label="본문 언어">
    <button data-language="ko" aria-pressed="${!original}">AI 번역</button>
    <button data-language="original" aria-pressed="${original}">${story.language === 'zh' ? '중국어' : '영어'} 원문</button></div>` : ''
  const text = (original ? body?.original : body?.paragraphs) || []
  const source = sourceUrl(story.url, story.source + ' 원문 보기')
  const note = !body ? '이 지면에는 요약만 실렸습니다.' : body.format === 'excerpt' ? '제공된 기사 일부입니다.' :
    body.format === 'feed' ? '발행처가 RSS로 제공한 본문입니다.' : ''
  const heading = original && body?.originalTitle ? body.originalTitle : story.title
  const lang = original ? story.language : 'ko'
  return `${masthead(view, story)}
    <main class="reader" id="content">
      <article>
        ${tag(story, true)}
        <h2 lang="${lang}">${escapeText(heading)}</h2>
        <div class="dateline">${escapeText(story.source)}<span>·</span>
          <time datetime="${escapeText(story.publishedAt)}">${timestamp(story.publishedAt)}</time>${source}</div>
        ${original ? '' : `<p class="abstract">${escapeText(story.summary)}</p>`}
        ${picture(story, view.images, original ? 'original' : 'reader')}
        <div class="reading-bar">${version}${note ? `<span>${note}</span>` : ''}</div>
        <div class="body" lang="${lang}">${text.map(p => `<p>${escapeText(p)}</p>`).join('')}</div>
        <div class="links">${source}${story.related.map(item => sourceUrl(item.url, item.source + ' 관련 보도')).join('')}</div>
      </article>
      <div class="next-prev">${articleStep(view.list[index - 1], 'left')}${articleStep(view.list[index + 1], 'right')}</div>
      <button class="return" data-back>${icon('back')} ${view.route.tab === 'saved' ? '저장함' : '지면'}으로 돌아가기</button>
    </main>`
}
