import { randomBytes } from 'node:crypto'
import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { isIPv4 } from 'node:net'
import { networkInterfaces } from 'node:os'
import { parseArgs } from 'node:util'
import { latest, outputPath, saveEdition } from './build.ts'
import { openAI } from './openai.ts'
import { morning } from './paper.ts'
import { publish } from './publish.ts'

function schedule() {
  const next = morning(new Date()) + 86_400_000
  setTimeout(async () => {
    try {
      await publish('personal')
    } catch (error) {
      console.error('아침 지면 발행 실패 · 이전 지면을 유지합니다.', error)
    } finally {
      schedule()
    }
  }, next - Date.now())
}

export function isPrivateAddress(address: string) {
  return isIPv4(address) && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(address)
}

async function tabletPath() {
  const path = '.cache/tablet-id'
  try {
    const id = await readFile(path, 'utf8')
    if (!/^[a-f0-9]{32}$/.test(id)) throw new Error('태블릿 주소 파일을 확인해 주세요.')
    return '/' + id + '/'
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    const id = randomBytes(16).toString('hex')
    await mkdir('.cache', { recursive: true })
    await writeFile(path, id, { mode: 0o600, flag: 'wx' })
    return '/' + id + '/'
  }
}

export function preview(path: string, base = '/') {
  return createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('Referrer-Policy', 'no-referrer')
    response.setHeader('X-Frame-Options', 'DENY')
    if (!['GET', 'HEAD'].includes(request.method || '') || ![base, base + 'index.html'].includes(request.url || '')) {
      response.writeHead(404).end()
      return
    }
    try {
      const page = await readFile(path)
      response.setHeader('Content-Type', 'text/html; charset=utf-8')
      response.setHeader('Content-Length', page.length)
      response.end(page)
    } catch (error) {
      console.error('지면 열기 실패', error)
      response.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }).end('지면을 읽을 수 없습니다.')
    }
  })
}

if (import.meta.main) {
  const { values } = parseArgs({ options: {
    daily: { type: 'boolean' }, public: { type: 'boolean' }, tablet: { type: 'string' },
  } })
  const { daily, tablet } = values
  if (tablet !== undefined && (!isPrivateAddress(tablet) ||
    !Object.values(networkInterfaces()).flat().some(item => item?.address === tablet))) {
    throw new Error('--tablet에는 이 컴퓨터에 할당된 사설 IPv4 주소를 입력해 주세요.')
  }
  const mode = !daily && values.public ? 'public' : 'personal'
  const path = outputPath(mode)
  if (daily) {
    openAI()
    const existing = await latest(mode)
    if (!existing || Date.parse(existing.publishedAt) < morning(new Date())) await publish(mode)
    else await saveEdition(existing, mode)
    schedule()
  }
  await access(path).catch(() => { throw new Error('지면 파일이 없습니다. 먼저 npm run edition으로 발행해 주세요.') })
  const port = Number(process.env.PORT || 4173)
  const host = tablet || '127.0.0.1'
  const base = tablet ? await tabletPath() : '/'
  preview(path, base).listen(port, host, () => {
    console.log(`아침신문 · http://${host}:${port}${base}` + (daily ? ' · 매일 한국 시간 06시 수집 시작' : ''))
  })
}
