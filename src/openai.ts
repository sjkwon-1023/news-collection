import { setTimeout as delay } from 'node:timers/promises'
import { z } from 'zod'
import type { Assignment, EditorModel } from './ai.ts'

type ResponseData = {
  status: string
  error?: { code?: string }
  incomplete_details?: { reason: string }
  output?: { type: string, content?: { type: string, text?: string }[] }[]
}

export function openAI(env: NodeJS.ProcessEnv = process.env): EditorModel {
  const key = env.OPENAI_API_KEY?.trim()
  if (!key) throw new Error('OPENAI_API_KEY를 설정해야 지면을 발행할 수 있습니다.')
  const model = env.NEWS_MODEL?.trim() || 'gpt-6-luna'

  return {
    model,
    async generate<T>({ name, instructions, input, schema }: Assignment<T>) {
      const { $schema, ...format } = z.toJSONSchema(schema, { target: 'draft-7' })
      const body = JSON.stringify({
        model, store: false, instructions, input: JSON.stringify(input),
        text: { format: { type: 'json_schema', name, schema: format, strict: true } },
      })
      for (let attempt = 0; ; attempt++) {
        const response = await fetch('https://api.openai.com/v1/responses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          body, signal: AbortSignal.timeout(180_000),
        })
        if (attempt < 2 && [429, 500, 502, 503, 504].includes(response.status)) {
          await response.body?.cancel()
          await delay(Math.min(30, Number(response.headers.get('retry-after')) || 2 ** (attempt + 1)) * 1000)
          continue
        }
        if (!response.headers.get('content-type')?.includes('application/json')) {
          throw new Error(`OpenAI ${name} · HTTP ${response.status} · 잘못된 응답 형식`)
        }
        const result: ResponseData = await response.json()
        if (!response.ok || result.status !== 'completed') {
          const reason = result.error?.code || result.incomplete_details?.reason || result.status
          throw new Error(`OpenAI ${name} · HTTP ${response.status} · ${reason}`)
        }
        const text = result.output?.find(item => item.type === 'message')?.content
          ?.find(part => part.type === 'output_text')?.text
        if (!text) throw new Error(`OpenAI ${name} · 구조화된 응답이 없습니다.`)
        return schema.parse(JSON.parse(text))
      }
    },
  }
}
