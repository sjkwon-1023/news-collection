import { latest, saveEdition } from './build.ts'
import { generate } from './edition.ts'
import { openAI } from './openai.ts'

export async function publish(mode: 'personal' | 'public') {
  const model = openAI()
  const edition = await generate(model, mode, await latest(mode))
  await saveEdition(edition, mode)
}

if (import.meta.main) {
  await publish(process.argv.includes('--public') ? 'public' : 'personal')
}
