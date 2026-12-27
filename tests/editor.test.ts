import assert from 'node:assert/strict'
import test from 'node:test'
import type { Assignment, EditorModel } from '../src/ai.ts'
import { outputPath, page, saveEdition } from '../src/build.ts'
import { edit, translate } from '../src/edit.ts'
import { openAI } from '../src/openai.ts'
import { morning } from '../src/paper.ts'
import { isPrivateAddress } from '../src/preview.ts'
import { checkPicks, select } from '../src/select.ts'
import { visibleStories } from '../web/view.ts'
import { candidate, now, outlet, picks, sample } from './sample.ts'

function modelFor(answer: (name: string, data: unknown) => unknown): EditorModel {
  return {
    model: 'test',
    async generate<T>({ name, input, schema }: Assignment<T>) {
      return schema.parse(answer(name, input))
    },
  }
}

test('키가 없으면 수집 전에 멈추며 모델은 설정으로 바꿀 수 있다', () => {
  assert.throws(() => openAI({}), /OPENAI_API_KEY/)
  assert.throws(() => openAI({ OPENAI_API_KEY: ' ' }), /OPENAI_API_KEY/)
  assert.equal(openAI({ OPENAI_API_KEY: 'test' }).model, 'gpt-6-luna')
  assert.equal(openAI({ OPENAI_API_KEY: 'test', NEWS_MODEL: 'configured' }).model, 'configured')
})

test('태블릿 미리보기는 명시적으로 입력한 사설 IPv4 주소만 허용한다', () => {
  for (const ip of ['10.0.5.23', '192.168.1.4', '172.16.0.1', '172.31.255.7']) assert.ok(isPrivateAddress(ip))
  for (const ip of ['0.0.0.0', '::', '8.8.8.8', '192.168.0.300', '172.15.1.2', '172.32.0.1', '10.example.org']) {
    assert.equal(isPrivateAddress(ip), false)
  }
})

test('발행일은 실행 호스트와 관계없이 한국 시각 06시에 바뀐다', () => {
  assert.equal(morning(new Date('2026-12-31T20:59:59Z')), Date.parse('2026-12-31T06:00:00+09:00'))
  assert.equal(morning(new Date('2026-12-31T21:00:00Z')), Date.parse('2027-01-01T06:00:00+09:00'))
  assert.equal(morning(new Date('2027-01-01T10:00:00Z')), Date.parse('2027-01-01T06:00:00+09:00'))
})

test('선정 기사와 관련 보도의 범위·중복·면별 국내외 비율을 확인한다', () => {
  assert.equal(checkPicks(picks(), 18), undefined)
  const invalid = picks()
  invalid[2].related = [20]
  assert.match(checkPicks(invalid, 18)!, /목록에 없는/)
  invalid[2].related = [1]
  assert.match(checkPicks(invalid, 18)!, /중복/)
  assert.match(checkPicks(picks().map(p => ({ ...p, region: '국내' })), 18)!, /균형/)
  assert.match(checkPicks(picks().filter(p => p.section !== 'focus'), 18)!, /focus/)
})

test('응답에 잘못된 번호가 있으면 한 번만 다시 편집하며 오류가 반복되면 중단한다', async () => {
  const pool = Array(18).fill(candidate)
  const invalid = picks()
  invalid[1].primary = 88
  let tries = 0
  const model = modelFor((_, data) => {
    tries++
    return { stories: (data as { correction?: string }).correction ? picks() : invalid }
  })
  assert.deepEqual(await select(model, pool, now), picks())
  assert.equal(tries, 2)
  await assert.rejects(select(modelFor(() => ({ stories: invalid })), pool, now), /검증 실패/)
})

test('외신은 번역을 먼저 마치고 제목과 요약에 같은 번역문을 사용한다', async () => {
  const foreign = { ...candidate, outlet: { ...outlet, language: 'zh' as const }, title: '卫星发射' }
  const story = await edit(modelFor((name, data) => {
    if (name === 'translate_article') return { paragraphs: ['위성을 쏘아 올렸다.', '발사장 사진'] }
    assert.deepEqual((data as { translation: string[] }).translation, ['위성을 쏘아 올렸다.'])
    return { title: '위성 발사 확인', summary: '인공위성을 쏘아 올렸다.' }
  }), [foreign, candidate, { ...candidate, source: '별도 매체' }],
  { ...picks()[0], related: [2, 3] }, {
    body: { format: 'article', paragraphs: ['发射了卫星。'] },
    photo: { src: 'data:image/webp;base64,', kind: 'photo', caption: '发射场照片' },
  }, now)
  assert.equal(story.picture?.caption, '발사장 사진')
  assert.equal(story.picture?.originalCaption, '发射场照片')
  assert.deepEqual(story.body?.original, ['发射了卫星。'])
  assert.deepEqual(story.body?.paragraphs, ['위성을 쏘아 올렸다.'])
  assert.deepEqual(story.related.map(s => s.source), ['별도 매체'])
})

test('번역 문단이 누락되거나 원문을 그대로 반환하면 발행할 수 없다', async () => {
  const bad = modelFor(() => ({ paragraphs: ['Only one'] }))
  await assert.rejects(translate(bad, candidate, ['One', 'Two']))
  await assert.rejects(translate(bad, candidate, ['One']), /한국어 번역/)
})

test('첫 화면의 세 기사와 상세보기 순서는 필터를 적용한 지면과 같다', () => {
  const edition = sample()
  const front = visibleStories(edition, new Map(), { tab: 'front', area: 'all' })
  assert.equal(front.length, 18)
  assert.equal(new Set(front.map(s => s.id)).size, 18)
  assert.deepEqual(front.slice(0, 3).map(s => s.section), ['news', 'economy', 'focus'])
  const foreign = visibleStories(edition, new Map(), { tab: 'front', area: 'world' })
  assert.ok(foreign.every(s => s.region !== '국내'))
  const local = visibleStories(edition, new Map(), { tab: 'economy', area: 'local' })
  assert.ok(local.length && local.every(s => s.region === '국내' && s.section === 'economy'))
})

test('개인용 파일과 공개용 파일이 분리되고 공개 빌드는 원문과 사진을 거부한다', async () => {
  const edition = sample()
  assert.equal(outputPath('public'), 'dist/index.html')
  assert.ok(!outputPath('personal').startsWith('dist/'))
  await assert.rejects(saveEdition(edition, 'public'), /일치하지/)
  edition.visibility = 'public'
  await assert.rejects(page(edition), /공개 지면/)
  for (const story of edition.stories) delete story.body
  edition.stories[0].picture = { kind: 'photo', src: 'data:image/webp;base64,', caption: '출처' }
  await assert.rejects(page(edition), /외부 사진/)
  await assert.rejects(page({ ...edition, stories: [] }), /기사가 없습니다/)
})
