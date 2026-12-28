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
  paging: { name: '읽기 방식', values: { auto: '자동', off: '스크롤', on: '페이지' } },
}
type Setting = keyof typeof choices
const settings: Record<Setting, string> = { size: 'regular', font: 'serif', pictures: 'show', paging: 'auto' }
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
  pager.hidden = settings.paging === 'off' || (settings.paging === 'auto' && !tablet.matches)
  document.documentElement.dataset.paging = pager.hidden ? 'off' : 'on'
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
  currentPage = 0
  document.title = (article?.title || tabs[route.tab]) + ' · 아침신문'
  updatePager()
}

function rememberPosition() {
  history.replaceState({ ...history.state, y: scrollY, page: currentPage }, '')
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

const tablet = matchMedia('(min-width: 701px) and (max-width: 1366px)')
let currentPage = 0

function updatePager(index = currentPage) {
  if (pager.hidden) {
    currentPage = 0
    return
  }
  const total = Math.max(1, Math.round(root.scrollWidth / root.clientWidth))
  currentPage = Math.max(0, Math.min(index, total - 1))
  root.scrollLeft = currentPage * root.getBoundingClientRect().width
  pager.querySelector<HTMLElement>('[data-back]')!.hidden = !article
  pager.querySelector<HTMLElement>('[data-top]')!.hidden = Boolean(article)
  pager.querySelector('output')!.textContent = (currentPage + 1) + ' / ' + total
  pager.querySelector<HTMLButtonElement>('[data-page="-1"]')!.disabled = currentPage === 0
  pager.querySelector<HTMLButtonElement>('[data-page="1"]')!.disabled = currentPage === total - 1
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
    const bar = root.querySelector('.reading-bar')
    if (pager.hidden) bar?.scrollIntoView({ block: 'start' })
    else if (bar) updatePager(Math.floor((bar.getBoundingClientRect().left - root.getBoundingClientRect().left + 1) / root.getBoundingClientRect().width))
    root.querySelector<HTMLElement>('[data-language][aria-pressed="true"]')?.focus({ preventScroll: true })
  }
  if (data.page) updatePager(currentPage + Number(data.page))
  if ('top' in data) {
    if (pager.hidden) window.scrollTo(0, 0)
    else updatePager(0)
  }
})

window.addEventListener('popstate', () => {
  original = false
  render()
  updatePager(history.state?.page || 0)
  window.scrollTo(0, history.state?.y || 0)
  if (history.state?.y) {
    const links = [...root.querySelectorAll<HTMLElement>('[data-article]')]
    links.find(el => el.getBoundingClientRect().top >= 0)?.focus({ preventScroll: true })
  }
})

window.addEventListener('keydown', event => {
  if (panel.open || event.ctrlKey || event.altKey || event.metaKey) return
  if (event.key === 'Escape' && article) goBack()
  if (pager.hidden) return
  if (['PageDown', 'PageUp', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
    event.preventDefault()
    updatePager(currentPage + (['PageDown', 'ArrowRight'].includes(event.key) ? 1 : -1))
  }
})

history.scrollRestoration = 'manual'
pager.innerHTML = `<button data-page="-1">${icon('left')} 이전 화면</button><button data-top>첫 쪽</button><button data-back>목록</button><output></output><button data-page="1">다음 화면 ${icon('right')}</button>`
tablet.addEventListener('change', configure)
window.addEventListener('resize', () => updatePager())
root.addEventListener('focusin', event => {
  if (pager.hidden || !(event.target instanceof HTMLElement) || event.target === root) return
  const x = event.target.getBoundingClientRect().left - root.getBoundingClientRect().left + root.scrollLeft
  updatePager(Math.floor((x + 1) / root.getBoundingClientRect().width))
})
loadPreferences()
configure()
render()
document.fonts.ready.then(() => updatePager())
