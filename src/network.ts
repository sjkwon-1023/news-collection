import robotsParser from 'robots-parser'

const agent = 'MorningPaper'
const rules = new Map<string, { expires: number, policy: Promise<ReturnType<typeof robotsParser>> }>()

export function allowedUrl(raw: string | undefined, domains: string[], base?: string) {
  if (!raw || !URL.canParse(raw, base)) return
  const url = new URL(raw, base)
  if (url.username || url.password || url.port || !['http:', 'https:'].includes(url.protocol)) return
  if (!domains.some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain))) return
  url.protocol = 'https:'
  url.hash = ''
  return url.toString()
}

async function readPolicy(path: string) {
  const response = await request(path)
  if (response.status === 404 || response.status === 410) {
    await response.body?.cancel()
    return robotsParser(path, '')
  }
  const bytes = await read(response, 1024 * 1024)
  return robotsParser(path, bytes.toString())
}

async function canRead(url: string) {
  const path = new URL('/robots.txt', url).href
  let entry = rules.get(path)
  if (!entry || entry.expires <= Date.now()) {
    entry = { expires: Date.now() + 3_600_000, policy: readPolicy(path) }
    rules.set(path, entry)
  }
  return (await entry.policy).isAllowed(url, agent) === true
}

function request(url: string) {
  return fetch(url, {
    headers: { 'User-Agent': agent + '/1.0 (+https://github.com/sjkwon-1023/news-collection)' },
    redirect: 'manual', signal: AbortSignal.timeout(15_000),
  })
}

async function read(response: Response, limit: number) {
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error('HTTP ' + response.status)
  }
  const chunks: Uint8Array[] = []
  let length = 0
  for await (const chunk of response.body) {
    length += chunk.byteLength
    if (length > limit) throw new Error('응답 크기 초과')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export async function download(url: string, domains: string[], kind: 'feed' | 'article' | 'photo') {
  let current = allowedUrl(url, domains)
  for (let hop = 0; current && hop <= 4; hop++) {
    if (kind === 'article' && !await canRead(current)) throw new Error('본문 수집 비허용')
    const response = await request(current)
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel()
      current = allowedUrl(response.headers.get('location') ?? '', domains, current)
      continue
    }
    if (kind === 'photo' && !/^image\/(jpeg|png|webp|avif|gif)\b/i.test(response.headers.get('content-type') ?? '')) {
      await response.body?.cancel()
      throw new Error('이미지 응답 아님')
    }
    return read(response, (kind === 'photo' ? 10 : 5) * 1024 * 1024)
  }
  throw new Error('허용하지 않은 주소 또는 리디렉션')
}

export async function mapLimit<T, R>(input: T[], limit: number, work: (value: T, index: number) => Promise<R>) {
  const output: R[] = []
  let next = 0
  let stopped = false
  async function worker() {
    while (!stopped && next < input.length) {
      const index = next++
      try {
        output[index] = await work(input[index], index)
      } catch (error) {
        stopped = true
        throw error
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, input.length) }, worker))
  return output
}
