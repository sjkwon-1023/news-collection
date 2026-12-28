import { expect, test } from '@playwright/test'
import axe from 'axe-core'
import { once } from 'node:events'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { page as build } from '../src/build.ts'
import { preview } from '../src/preview.ts'
import { pictureKind } from '../src/read.ts'
import { sample } from './sample.ts'

declare global {
  interface Window { axe: typeof axe }
}

let directory: string
let url: string

test.beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'morning-paper-'))
  const file = join(directory, '아침신문.html')
  const issue = sample()
  const graphic = await sharp({ create: { width: 360, height: 120, channels: 3, background: 'white' } }).webp().toBuffer()
  issue.stories[0].picture = {
    kind: await pictureKind(graphic), src: 'data:image/webp;base64,' + graphic.toString('base64'), caption: '기사 도표',
  }
  issue.stories[1].picture = { ...issue.stories[0].picture, originalCaption: 'Chart' }
  issue.stories[0].body!.paragraphs[1] = '■ 거리 10∼20㎞, 무게 30㎏'
  issue.stories[0].body!.paragraphs[2] = '</script><script>window.unexpected = true</script>'
  await writeFile(file, await build(issue))
  url = pathToFileURL(file).href
})

test.afterAll(async () => {
  if (directory) await rm(directory, { recursive: true, force: true })
})

test.beforeEach(async ({ page }) => {
  await page.goto(url)
  await page.evaluate(() => document.fonts.ready)
})

test('인터넷 연결 없이 모든 면·이미지·한글 글꼴이 보인다', async ({ page }) => {
  const external: string[] = []
  page.on('request', request => {
    if (/^https?:/.test(request.url())) external.push(request.url())
  })
  await page.reload()
  await expect(page.locator('.tile')).toHaveCount(18)
  await expect(page.locator('.opening .category')).toHaveText(['종합', '경제', '관심 분야'])
  await expect(page.locator('.panel h2')).toHaveText(['종합', '경제', '관심 분야'])
  await page.evaluate(async () => {
    await Promise.all([...document.images].map(img => {
      img.loading = 'eager'
      return img.decode()
    }))
    await document.fonts.ready
  })
  expect(await page.evaluate(() => document.fonts.check('900 48px "Paper Serif"', '아침신문'))).toBe(true)
  for (const symbol of '㎞㎏∼■') {
    const count = await page.evaluate(async char => (await document.fonts.load('400 20px "Paper Symbols"', char)).length, symbol)
    expect(count, symbol).toBeGreaterThan(0)
  }
  expect(external).toEqual([])
  await expect(page.locator('.lead .illustration figcaption')).toHaveText('AI 삽화')
  await page.locator('.lead h3 a').click()
  await expect(page.locator('.graphic figcaption')).toHaveText('기사 도표')
  await expect(page.locator('.body p').nth(2)).toHaveText('</script><script>window.unexpected = true</script>')
  expect(await page.evaluate(() => 'unexpected' in window)).toBe(false)
})

test('태블릿 주소에서는 해당 지면만 내려받고 연결을 끊고도 열 수 있다', async ({ page, context, request }) => {
  const file = fileURLToPath(url)
  const server = preview(file, '/reader/').listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('미리보기 주소 없음')
    const host = 'http://127.0.0.1:' + address.port
    for (const path of ['/', '/index.html', '/.env', '/reader/.env', '/reader/.cache/personal.json']) {
      expect((await request.get(host + path)).status()).toBe(404)
    }
    expect((await request.post(host + '/reader/')).status()).toBe(404)
    const head = await request.head(host + '/reader/index.html')
    expect(head.status()).toBe(200)
    expect(head.headers()['cache-control']).toBe('no-store')
    await context.setOffline(false)
    await page.goto(host + '/reader/')
    await page.getByRole('button', { name: '보기 설정' }).click()
    const pending = page.waitForEvent('download')
    await page.getByRole('link', { name: '이 지면 내려받기' }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe('아침신문.html')
    const local = join(directory, '내려받은 지면.html')
    await download.saveAs(local)
    expect((await readFile(file)).equals(await readFile(local))).toBe(true)
    await context.setOffline(true)
    await page.goto(pathToFileURL(local).href)
    await expect(page.locator('.tile')).toHaveCount(18)
    await page.getByRole('button', { name: '보기 설정' }).click()
    await expect(page.locator('a[download]')).toHaveCount(0)
  } finally {
    server.close()
  }
})

test('면과 지역을 함께 거르고 기사에서 이전 위치로 돌아간다', async ({ page }) => {
  await page.getByRole('button', { name: '경제', exact: true }).click()
  await expect(page.locator('.tile')).toHaveCount(4)
  await page.getByRole('button', { name: '해외' }).click()
  await expect(page.locator('.tile')).toHaveCount(2)
  await expect(page.locator('.kicker')).not.toContainText(['국내', '국내'])
  await page.getByRole('button', { name: '1면', exact: true }).click()
  await expect(page.locator('.tile')).toHaveCount(9)
  await page.getByRole('button', { name: '전체', exact: true }).click()
  await page.getByRole('button', { name: '보기 설정' }).click()
  await page.getByRole('button', { name: '스크롤' }).click()
  await page.getByRole('button', { name: '완료' }).click()
  const target = page.locator('[data-article="item-15"]')
  await target.scrollIntoViewIfNeeded()
  const y = await page.evaluate(() => window.scrollY)
  expect(y).toBeGreaterThan(0)
  await target.click()
  await expect(page.locator('.reader h2')).toContainText('16번째')
  await page.getByRole('button', { name: /다음 기사/ }).click()
  await expect(page.locator('.reader h2')).toContainText('17번째')
  await page.locator('header [data-back]').click()
  await expect(page.locator('.tile')).toHaveCount(18)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(y, 0)
})

test('외신은 번역으로 열리고 영어·중국어 원문과 전환할 수 있다', async ({ page }) => {
  for (const [id, language, body] of [['1', '영어', 'An English paragraph.'], ['4', '중국어', '中文段落。']]) {
    await page.locator('[data-article="item-' + id + '"]').click()
    await expect(page.locator('.body')).toHaveAttribute('lang', 'ko')
    await page.getByRole('button', { name: language + ' 원문' }).click()
    await expect(page.locator('.body p').first()).toHaveText(body)
    if (id === '1') await expect(page.locator('figcaption')).toHaveText('Chart')
    await page.getByRole('button', { name: 'AI 번역' }).click()
    if (id === '1') await expect(page.locator('figcaption')).toHaveText('기사 도표')
    await expect(page.locator('.body p').first()).toContainText('1번째 문단')
    await page.goBack()
  }
  await page.locator('[data-article="item-2"]').click()
  await expect(page.locator('.reading-bar')).toContainText('기사 일부')
  await expect(page.locator('.dateline a')).toHaveAttribute('href', 'https://example.org/2')
})

test('저장한 기사는 새로 열어도 남고 저장함에서 지울 수 있다', async ({ page }) => {
  await page.locator('.lead [data-save]').click()
  await expect(page.locator('.tools b')).toHaveText('1')
  await page.reload()
  await page.getByRole('button', { name: '저장함' }).click()
  await expect(page.locator('.tile')).toHaveCount(1)
  await page.locator('.row [data-save]').click()
  await expect(page.locator('.empty')).toBeVisible()
  await page.locator('.empty button').click()
  await expect(page.locator('.lead [data-save]')).toHaveAttribute('aria-pressed', 'false')
})

test('태블릿에서 지면과 본문을 쪽 단위로 넘기고 읽던 지면으로 돌아온다', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  const pager = page.locator('#pager')
  const number = pager.locator('output')
  await pager.getByText('다음 화면').click()
  await expect(number).toHaveText(/^2 \/ /)
  const link = page.locator('[data-article]').filter({ visible: true })
  const index = await link.evaluateAll(links => links.findIndex(el => {
    const { left, right } = el.getBoundingClientRect()
    return left >= 0 && right <= innerWidth
  }))
  expect(index).toBeGreaterThan(0)
  await link.nth(index).click()
  await expect(page.locator('.reader')).toBeVisible()
  await expect(number).toHaveText(/^1 \/ /)
  await page.keyboard.press('ArrowRight')
  await expect(number).toHaveText(/^2 \/ /)
  await expect(page.locator('#root')).toHaveJSProperty('scrollTop', 0)
  await pager.getByText('목록').click()
  await expect(number).toHaveText(/^2 \/ /)
  await expect(link.nth(index)).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(1024)
})

test('사진 없이 큰 글자로 바꾸고 버튼과 키로 화면 단위로 넘긴다', async ({ page }) => {
  const first = page.locator('.lead h3')
  const size = () => first.evaluate(el => parseFloat(getComputedStyle(el).fontSize))
  const before = await size()
  await page.getByRole('button', { name: '보기 설정' }).click()
  for (const name of ['아주 크게', '고딕', '글만 보기', '페이지', '완료']) {
    await page.getByRole('button', { name, exact: true }).click()
  }
  expect(await size()).toBeGreaterThan(before)
  await expect(page.locator('img:visible')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('img:visible')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-font', 'sans')
  await page.getByRole('button', { name: '다음 화면' }).click()
  await expect(page.locator('#pager output')).toHaveText(/^2 \/ /)
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await page.keyboard.press('PageUp')
  await expect(page.locator('#pager output')).toHaveText(/^1 \/ /)
  await page.locator('.lead h3 a').click()
  await expect(page.locator('img:visible')).toHaveCount(0)
})

test('모바일·10인치 세로와 가로·큰 화면에서 글이 옆으로 잘리지 않는다', async ({ page }) => {
  for (const width of [320, 390, 700, 720, 768, 820, 960, 1024, 1200, 1404, 1600]) {
    await page.setViewportSize({ width, height: Math.round(width * 1.333) })
    const overflow = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('body, .tile, .tile h3, .meta, .tools, .navigation, .grid')]
      .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className || el.tagName))
    expect(overflow, String(width)).toEqual([])
  }
})

test('지면과 기사에 자동 검사로 찾을 수 있는 접근성 위반이 없다', async ({ page }) => {
  await page.evaluate(axe.source)
  for (const view of ['front', 'reader', 'settings']) {
    if (view === 'reader') await page.locator('.lead h3 a').click()
    if (view === 'settings') await page.getByRole('button', { name: '보기 설정' }).click()
    const issues = await page.evaluate(async () => {
      const result = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })
      return result.violations.map(v => ({ id: v.id, selector: v.nodes[0].target, why: v.nodes[0].failureSummary }))
    })
    expect(issues, view).toEqual([])
  }
})
