import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { build, transform } from 'esbuild'
import subsetFont from 'subset-font'
import type { Edition } from './paper.ts'

type Visibility = Edition['visibility']

export function outputPath(mode: Visibility) {
  return mode === 'personal' ? 'offline/아침신문.html' : 'dist/index.html'
}

export async function latest(mode: Visibility): Promise<Edition | undefined> {
  try {
    return JSON.parse(await readFile(`.cache/${mode}.json`, 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw error
  }
}

async function replace(path: string, data: string) {
  await mkdir(dirname(path), { recursive: true })
  const temporary = path + '.' + process.pid + '.tmp'
  await writeFile(temporary, data, { mode: 0o600 })
  await rename(temporary, path)
}

const fontRoot = 'node_modules/@fontsource-variable/'
const mathRoot = 'node_modules/@fontsource/noto-sans-math'

async function face(name: string, path: string, text: string, range: string) {
  const file = await subsetFont(await readFile(path), text, { targetFormat: 'woff2' })
  return `@font-face{font-family:"${name}";font-weight:200 900;src:url(data:font/woff2;base64,${file.toString('base64')}) format("woff2");unicode-range:${range}}`
}

async function symbols(chars: string) {
  // Fontsource의 한글 통합 파일에는 ㎏, ㎞ 같은 단위 글자가 없다. 글꼴별 문자표에서 필요한 조각만 찾는다.
  const missing = new Set([...chars].filter(c => !/[\x00-\xff\u2013\u2014\u2018-\u201a\u201c-\u201e\u2026\u3131-\u318e\uac00-\ud7a3]/.test(c))
    .map(c => c.codePointAt(0)!))
  const rules = []
  for (const dir of [mathRoot, fontRoot + 'noto-sans-sc', fontRoot + 'noto-sans-kr']) {
    if (!missing.size) break
    const css = await readFile(dir + '/index.css', 'utf8')
    for (const [, file, range] of css.matchAll(/url\(\.\/files\/([\w.-]+)\)[^}]*?unicode-range:\s*([^;]+);/g)) {
      const selected = []
      for (const [, start, end] of range.matchAll(/U\+([\dA-F]+)(?:-([\dA-F]+))?/gi)) {
        const last = parseInt(end || start, 16)
        for (let n = parseInt(start, 16); n <= last; n++) {
          if (!missing.delete(n)) continue
          if (n >= 0x3400 && n <= 0x9fff && file.includes('chinese-simplified')) continue
          selected.push(n)
        }
      }
      if (!selected.length) continue
      const text = String.fromCodePoint(...selected)
      const codes = selected.map(n => 'U+' + n.toString(16)).join(',')
      rules.push(await face('Paper Symbols', dir + '/files/' + file, text, codes))
    }
  }
  return rules
}

async function typefaces(content: string) {
  const families = [
    ['Paper Serif', 'noto-serif-kr', 'korean', 'U+3131-318E,U+3200-327B,U+AC00-D7A3'],
    ['Paper Serif', 'noto-serif-kr', 'latin', 'U+0-FF,U+2000-206F,U+20AC,U+2190-21FF'],
    ['Paper Sans', 'noto-sans-kr', 'korean', 'U+3131-318E,U+3200-327B,U+AC00-D7A3'],
    ['Paper Sans', 'noto-sans-kr', 'latin', 'U+0-FF,U+2000-206F,U+20AC,U+2190-21FF'],
    ['Paper Han', 'noto-sans-sc', 'chinese-simplified', 'U+3000-303F,U+3400-9FFF,U+FF00-FFEF'],
  ]
  const chars = [...new Set(content + '년월일화수목금토요일시분오전후0123456789')].join('')
  const rules = await symbols(chars)
  for (const [name, family, group, range] of families) {
    if (name === 'Paper Han' && !/[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/.test(chars)) continue
    const path = `${fontRoot}${family}/files/${family}-${group}-wght-normal.woff2`
    rules.push(await face(name, path, chars, range))
  }
  return rules.join('\n')
}

function protect(data: unknown) {
  return JSON.stringify(data).replaceAll('<', '\\u003c')
}

function digest(text: string) {
  return createHash('sha256').update(text).digest('base64')
}

export async function page(edition: Edition) {
  if (!edition.stories.length) throw new Error('발행할 기사가 없습니다.')
  if (edition.visibility === 'public' && edition.stories.some(s => s.body || s.picture)) {
    throw new Error('공개 지면에 원문이나 외부 사진을 포함할 수 없습니다.')
  }

  const bundle = await build({
    entryPoints: ['web/main.ts'], bundle: true, charset: 'utf8', minify: true, write: false,
    target: 'chrome90', format: 'iife',
  })
  const script = bundle.outputFiles[0].text
  const css = await transform(await readFile('web/paper.css', 'utf8'), { loader: 'css', minify: true, target: 'chrome90' })
  const text = JSON.stringify(edition, (key, value) => key === 'src' ? undefined : value)
  const styles = await typefaces(script + text) + css.code
  const images: Record<string, string> = {}
  for (const key of ['seoul', 'world', 'economy', 'technology']) {
    images[key] = 'data:image/webp;base64,' + (await readFile('assets/' + key + '.webp')).toString('base64')
  }
  const fonts = [fontRoot + 'noto-serif-kr', fontRoot + 'noto-sans-kr', fontRoot + 'noto-sans-sc', mathRoot]
  const licenses = await Promise.all(fonts.map(dir => readFile(dir + '/LICENSE', 'utf8')))
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; font-src data:; img-src data:; script-src 'sha256-${digest(script)}'; style-src 'sha256-${digest(styles)}'">
<meta name="referrer" content="no-referrer">
<title>아침신문</title>
<style>${styles}</style>
</head>
<body>
<noscript>아침신문의 지면과 기사 보기를 사용하려면 자바스크립트를 켜 주세요.</noscript>
<div id="status" role="status"></div>
<div id="root" tabindex="-1"></div>
<dialog id="options" aria-labelledby="options-title"></dialog>
<div id="pager" hidden></div>
<script type="application/json" id="paper">${protect({ edition, images })}</script>
<script type="application/json" id="font-licenses">${protect(licenses)}</script>
<script>${script}</script>
</body>
</html>`
}

export async function saveEdition(edition: Edition, mode: Visibility) {
  if (edition.visibility !== mode) throw new Error('지면과 출력 대상이 일치하지 않습니다.')
  const html = await page(edition)
  const path = outputPath(mode)
  await replace(path, html)
  await replace(`.cache/${mode}.json`, JSON.stringify(edition))
  console.log(`발행 완료 · ${path} · ${(Buffer.byteLength(html) / 1e6).toFixed(2)} MB`)
}

if (import.meta.main) {
  const mode = process.argv.includes('--public') ? 'public' : 'personal'
  const edition = await latest(mode)
  if (!edition) throw new Error('저장된 지면이 없습니다. 먼저 npm run edition으로 발행해 주세요.')
  await saveEdition(edition, mode)
}
