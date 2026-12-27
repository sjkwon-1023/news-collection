import type { Edition, Story } from '../src/paper.ts'
import { icon } from './icons.ts'
import { areas, newspaper, reader, tabs, visibleStories, type Images, type Route } from './view.ts'

const { edition, images }: { edition: Edition, images: Images } = JSON.parse(document.querySelector('#paper')!.textContent!)
const root = document.querySelector<HTMLElement>('#root')!
const panel = document.querySelector<HTMLDialogElement>('#options')!
const pager = document.querySelector<HTMLElement>('#pager')!
const status = document.querySelector<HTMLElement>('#status')!
const key = 'morning-paper/' + edition.visibility + '/'
const choices = {
  size: { name: '글자 크기', values: { small: '작게', regular: '보통', large: '크게', largest: '아주 크게' } },
  font: { name: '글꼴', values: { serif: '명조', sans: '고딕' } },
  pictures: { name: '이미지', values: { show: '사진과 글', hide: '글만 보기' } },
  paging: { name: '화면 넘김 버튼', values: { off: '숨기기', on: '표시하기' } },
}
type Setting = keyof typeof choices
const settings: Record<Setting, string> = { size: 'regular', font: 'serif', pictures: 'show', paging: 'off' }
const saved = new Map<string, Story>()
let route: Route
let original = false
let article: Story | undefined

function storageWarning() {
  status.textContent = '이 브라우저에서는 변경 내용을 지금 열린 화면에만 보관합니다.'
}

function loadPreferences() {
  try {
    const stored = JSON.parse(localStorage.getItem(key + 'settings') || '{}')
    for (const field of Object.keys(choices) as Setting[]) {
      if (Object.keys(choices[field].values).includes(stored[field])) settings[field] = stored[field]
    }
    const records: Story[] = JSON.parse(localStorage.getItem(key + 'saved') || '[]')
    for (const story of records) {
      const current = edition.stories.find(s => s.id === story.id)
      saved.set(story.id, current || story)
    }
  } catch {
    storageWarning()
  }
}

function persist(id: string, data: unknown) {
  try {
    localStorage.setItem(key + id, JSON.stringify(data))
  } catch {
    storageWarning()
  }
}

function configure() {
  for (const [k, value] of Object.entries(settings)) document.documentElement.dataset[k] = value
  pager.hidden = settings.paging !== 'on'
  panel.querySelectorAll('button[data-setting]').forEach(button => {
    const field = button.getAttribute('data-setting') as Setting
    button.setAttribute('aria-pressed', String(settings[field] === button.getAttribute('data-value')))
  })
  updatePager()
}

function showSettings() {
  const groups = Object.entries(choices).map(([k, { name, values }]) => {
    const buttons = Object.entries(values).map(([v, t]) =>
      `<button data-setting="${k}" data-value="${v}">${t}</button>`,
    ).join('')
    return `<fieldset><legend>${name}</legend><div>${buttons}</div></fieldset>`
  })
  const download = location.protocol === 'file:' ? '' :
    '<a class="download" href="./" download="아침신문.html">이 지면 내려받기</a>'
  panel.innerHTML = `<div class="dialog-head"><h2 id="options-title">보기 설정</h2>
    <button data-close aria-label="닫기">${icon('close')}</button></div>
    ${groups.join('')}${download}<button class="done" data-close>완료</button>`
  configure()
  panel.showModal()
}

function parseRoute(): Route {
  const [tab, area, id] = location.hash.slice(1).split('/')
  return {
    tab: Object.keys(tabs).includes(tab) ? tab as Route['tab'] : 'front',
    area: Object.keys(areas).includes(area) ? area as Route['area'] : 'all',
    id,
  }
}

function render() {
  route = parseRoute()
  const list = visibleStories(edition, saved, route)
  article = route.id ? list.find(s => s.id === route.id) || edition.stories.find(s => s.id === route.id) : undefined
  const view = { route, edition, images, saved, list }
  root.innerHTML = article ? reader(view, article, original) : newspaper(view)
  document.title = (article?.title || tabs[route.tab]) + ' · 아침신문'
  updatePager()
}

function rememberPosition() {
  history.replaceState({ ...history.state, y: scrollY }, '')
}

function navigate(next: Route) {
  rememberPosition()
  const hash = '#' + [next.tab, next.area, next.id].filter(Boolean).join('/')
  if (article && next.id) history.replaceState(history.state, '', hash)
  else if (hash !== location.hash) history.pushState({ fromPaper: Boolean(next.id) }, '', hash)
  original = false
  render()
  window.scrollTo(0, 0)
  root.focus({ preventScroll: true })
}

function goBack() {
  if (history.state?.fromPaper) history.back()
  else navigate({ ...route, id: undefined })
}

function toggleSave(button: HTMLButtonElement) {
  const id = button.dataset.save!
  const story = edition.stories.find(item => item.id === id) || saved.get(id) || article
  if (!story) return
  if (saved.has(id)) saved.delete(id)
  else saved.set(id, story)
  persist('saved', [...saved.values()].map(({ picture, ...text }) => text))
  if (!article && route.tab === 'saved') {
    render()
    return
  }
  const active = saved.has(id)
  const action = active ? '저장 해제' : '저장'
  button.setAttribute('aria-pressed', String(active))
  button.setAttribute('aria-label', story.title + ' ' + action)
  const label = button.querySelector('span')
  if (label) label.textContent = action
  const library = root.querySelector('button[data-tab="saved"]')
  if (library) {
    library.querySelector('b')?.remove()
    if (saved.size) {
      const count = document.createElement('b')
      count.textContent = String(saved.size)
      library.append(count)
    }
  }
}

function pageStep() {
  return Math.max(100, innerHeight - pager.offsetHeight - 44)
}

function updatePager() {
  if (pager.hidden) return
  const end = Math.max(0, document.documentElement.scrollHeight - innerHeight)
  const total = Math.ceil(end / pageStep()) + 1
  const current = scrollY >= end - 1 ? total : Math.floor(scrollY / pageStep() + 0.5) + 1
  pager.querySelector('output')!.textContent = current + ' / ' + total
  pager.querySelector<HTMLButtonElement>('[data-page="-1"]')!.disabled = scrollY < 1
  pager.querySelector<HTMLButtonElement>('[data-page="1"]')!.disabled = scrollY >= end - 1
}

document.addEventListener('click', event => {
  if (!(event.target instanceof Element)) return
  const trigger = event.target.closest<HTMLElement>('button, a')
  if (!trigger || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  const data = trigger.dataset
  if (trigger.matches('a') && !data.article && !('home' in data)) return
  event.preventDefault()
  if (data.article) navigate({ ...route, id: data.article })
  if ('back' in data) goBack()
  if ('home' in data) navigate({ tab: 'front', area: 'all' })
  if (data.tab) navigate({ tab: data.tab as Route['tab'], area: data.tab === 'saved' ? 'all' : route.area })
  if (data.area) navigate({ tab: route.tab, area: data.area as Route['area'] })
  if (data.save) toggleSave(trigger as HTMLButtonElement)
  if ('settings' in data) showSettings()
  if ('close' in data) panel.close()
  if (data.setting) {
    settings[data.setting as Setting] = data.value!
    persist('settings', settings)
    configure()
  }
  if (data.language) {
    original = data.language === 'original'
    render()
    root.querySelector('.reading-bar')?.scrollIntoView({ block: 'start' })
    root.querySelector<HTMLElement>('[data-language][aria-pressed="true"]')?.focus({ preventScroll: true })
  }
  if (data.page) window.scrollBy(0, pageStep() * Number(data.page))
  if ('top' in data) window.scrollTo(0, 0)
})

window.addEventListener('popstate', () => {
  original = false
  render()
  window.scrollTo(0, history.state?.y || 0)
  if (history.state?.y) {
    const links = [...root.querySelectorAll<HTMLElement>('[data-article]')]
    links.find(el => el.getBoundingClientRect().top >= 0)?.focus({ preventScroll: true })
  }
})

window.addEventListener('keydown', event => {
  if (panel.open || event.ctrlKey || event.altKey || event.metaKey) return
  if (event.key === 'Escape' && article) goBack()
  if (event.key === 'PageDown' || event.key === 'PageUp') {
    event.preventDefault()
    window.scrollBy(0, pageStep() * (event.key === 'PageDown' ? 1 : -1))
  }
})

history.scrollRestoration = 'manual'
pager.innerHTML = `<button data-page="-1">${icon('up')} 이전 화면</button><output></output><button data-page="1">다음 화면 ${icon('down')}</button>`
window.addEventListener('scroll', updatePager, { passive: true })
window.addEventListener('resize', updatePager)
loadPreferences()
configure()
render()
document.fonts.ready.then(updatePager)
