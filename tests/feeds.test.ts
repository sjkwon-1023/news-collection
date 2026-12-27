import assert from 'node:assert/strict'
import test from 'node:test'
import { distinct, parseFeed } from '../src/feeds.ts'
import { allowedUrl, mapLimit } from '../src/network.ts'
import { extract, readArticle } from '../src/read.ts'
import { candidate, now, outlet } from './sample.ts'

test('RSS의 날짜와 미디어를 읽고 광고 태그·추적 매개변수만 제거한다', () => {
  const xml = `<rss><channel><item>
    <title><![CDATA[시험 &amp; 검증]]></title>
    <link>https://www.example.org/article?id=38&amp;utm_medium=feed#share</link>
    <description><![CDATA[<script>광고</script><p>하나</p><p>둘</p>]]></description>
    <media:content width="120" url="small"/><media:content width="650" url="large"/>
    <pubDate>2026-12-28 05:59:00</pubDate>
    </item></channel></rss>`
  const [item] = parseFeed(xml, outlet, now)
  assert.equal(item.url, 'https://www.example.org/article?id=38')
  assert.equal(item.title, '시험 & 검증')
  assert.equal(item.intro, '하나 둘')
  assert.equal(item.photo, 'large')
  assert.equal(item.publishedAt, '2026-12-27T20:59:00.000Z')
})

test('Atom의 대체 링크와 발행 시각을 우선하며 본문을 보존한다', () => {
  const feed = `<feed><entry><title>테스트</title>
  <link rel="self" href="https://example.org/feed"/>
  <link rel="alternate" href="https://example.org/content"/>
  <published>2026-12-27T09:20:00+09:00</published>
  <updated>2026-12-28T01:00:00+09:00</updated>
  <content type="html">&lt;div&gt;기술 뉴스&lt;/div&gt;</content></entry></feed>`
  const [item] = parseFeed(feed, { ...outlet, feedBody: true }, now)
  assert.equal(item.url, 'https://example.org/content')
  assert.equal(item.publishedAt, '2026-12-27T00:20:00.000Z')
  assert.equal(item.intro, '기술 뉴스')
  assert.equal(item.feedHtml, '<div>기술 뉴스</div>')
})

test('미래·무날짜·오래된 기사를 거르고 기술면은 일주일까지 읽는다', () => {
  const xml = ['2026-12-29T01:00Z', '', '2026-12-25T10:00Z', '2026-12-11T10:00Z', '2026-12-27T15:00Z']
    .map((date, i) => `<item><title>뉴스 ${i}</title><link>https://example.org/${i}</link><dc:date>${date}</dc:date></item>`).join('')
  assert.deepEqual(parseFeed(xml, outlet, now).map(it => it.title), ['뉴스 4'])
  assert.deepEqual(parseFeed(xml, { ...outlet, section: 'focus' }, now).map(it => it.title), ['뉴스 4', '뉴스 2'])
})

test('URL 또는 제목이 같은 기사는 한 번만 싣는다', () => {
  const articles = [candidate, { ...candidate, title: '다른 제목' }, { ...candidate, url: 'https://example.org/b', title: '시험용, 기사!' }]
  assert.deepEqual(distinct(articles), [candidate])
})

test('언론사에 속하는 HTTPS 주소와 상대 경로만 허용한다', () => {
  const hosts = ['example.org']
  assert.equal(allowedUrl('/img/a.jpg', hosts, candidate.url), 'https://example.org/img/a.jpg')
  assert.equal(allowedUrl('http://img.example.org/a.jpg', hosts), 'https://img.example.org/a.jpg')
  for (const url of ['https://wrongexample.org', 'https://example.org.bad.test', 'https://user@example.org', 'https://example.org:8090/', 'file:///tmp/image.png', 'data:text/html,bad', 'javascript:void(0)', 'https://127.0.0.1']) {
    assert.equal(allowedUrl(url, hosts), undefined)
  }
})

test('기사 본문에 메뉴·광고·사진 설명이 섞이지 않는다', () => {
  const paragraph = '독자가 읽을 기사 본문에 해당하는 긴 문장이다. '.repeat(6).trim()
  const html = `<article><p>${paragraph}</p><p class="ad">중간 광고</p>
    <figure><img src="/photo.jpg"><figcaption>사진 설명</figcaption></figure>
    <p>마지막 문장<br><br>새로운 문단</p><aside><p>다른 뉴스</p></aside></article>`
  const { body, photo, caption } = extract(html, candidate, false)
  assert.equal(body?.format, 'article')
  assert.deepEqual(body?.paragraphs, [paragraph, '마지막 문장', '새로운 문단'])
  assert.equal(photo, '/photo.jpg')
  assert.equal(caption, '사진 설명')
})

test('짧게 잘린 피드와 로고만 제공된 경우를 구분한다', () => {
  const html = `<meta property="og:image" content="https://example.org/logo.jpg"><p>${'발췌한 일부 문장입니다. '.repeat(14)}</p>…`
  const result = extract(html, candidate, true)
  assert.equal(result.body?.format, 'excerpt')
  assert.equal(result.photo, undefined)
})

test('외신 발췌문에서 잘린 숫자는 번역에 넘기지 않고 온전한 문장만 남긴다', async () => {
  const from = { ...outlet, language: 'en' as const, paragraphs: undefined }
  const feed = (description: string) => `<item><title>Report</title><link>https://example.org/news</link>
    <pubDate>2026-12-27T12:00:00Z</pubDate><description>${description}</description></item>`
  const [item] = parseFeed(feed('Two teams were selected. One received 21.3 million (US$...'), from, now)
  assert.equal(item.intro, 'Two teams were selected.')
  assert.deepEqual((await readArticle(item)).body?.paragraphs, ['Two teams were selected.'])
  const [incomplete] = parseFeed(feed('One team received 21.3 million (US$...'), from, now)
  assert.equal((await readArticle(incomplete)).body, undefined)
  const [chinese] = parseFeed(feed('今天下雪了。预计超过13…'), { ...from, language: 'zh' }, now)
  assert.equal(chinese.intro, '今天下雪了。')
})

test('병렬 처리에서도 순위를 유지하고 실패를 호출자에게 전달한다', async () => {
  let active = 0
  const data = await mapLimit([3, 1, 2], 2, async n => {
    active++
    assert.ok(active <= 2)
    await new Promise(resolve => setTimeout(resolve, n))
    active--
    return n
  })
  assert.deepEqual(data, [3, 1, 2])
  await assert.rejects(mapLimit([0, 1], 1, async () => { throw new Error('중단') }), /중단/)
})
