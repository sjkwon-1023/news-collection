import type { z } from 'zod'

export type Assignment<T> = {
  name: string
  instructions: string
  input: unknown
  schema: z.ZodType<T>
}

export interface EditorModel {
  model: string
  generate<T>(task: Assignment<T>): Promise<T>
}
