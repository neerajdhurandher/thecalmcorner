import type { Endpoint, PayloadRequest } from 'payload'
import { hasRole } from '../access/roles'
import { MAX_CSV_BYTES } from '../lib/csv'
import type { ImportResult } from '../lib/importRunner'

const allowed = (req: PayloadRequest) => hasRole(req.user, ['owner', 'manager'])
const forbidden = () =>
  Response.json({ error: 'Not allowed.' }, { status: 403 })

export async function readCsvBody(
  body: ReadableStream<Uint8Array> | null | undefined,
): Promise<
  { status: 'ok'; text: string } | { status: 'empty' } | { status: 'too_large' }
> {
  if (!body) return { status: 'empty' }

  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let bytesRead = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytesRead += value.byteLength
      if (bytesRead > MAX_CSV_BYTES) {
        await reader.cancel()
        return { status: 'too_large' }
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  const bytes = new Uint8Array(bytesRead)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return { status: 'ok', text: new TextDecoder().decode(bytes) }
}

export function csvImportEndpoints(
  run: (
    req: PayloadRequest,
    text: string,
    apply: boolean,
  ) => Promise<ImportResult>,
  template: string,
  filename: string,
): Endpoint[] {
  return [
    {
      path: '/import',
      method: 'post',
      handler: async (req) => {
        if (!allowed(req)) return forbidden()
        const declared = Number(req.headers.get('content-length') ?? 0)
        if (declared > MAX_CSV_BYTES) {
          return Response.json({ error: 'File is too large.' }, { status: 413 })
        }
        const body = await readCsvBody(req.body)
        if (body.status === 'too_large') {
          return Response.json({ error: 'File is too large.' }, { status: 413 })
        }
        if (body.status === 'empty' || !body.text) {
          return Response.json(
            { error: 'Send the CSV as the request body.' },
            { status: 400 },
          )
        }
        const apply =
          new URL(req.url ?? 'http://localhost').searchParams.get('apply') ===
          'true'
        const result = await run(req, body.text, apply)
        return Response.json(result, { status: result.ok ? 200 : 422 })
      },
    },
    {
      path: '/import-template',
      method: 'get',
      handler: (req) =>
        allowed(req)
          ? new Response(template, {
              headers: {
                'content-type': 'text/csv; charset=utf-8',
                'content-disposition': `attachment; filename="${filename}"`,
              },
            })
          : forbidden(),
    },
  ]
}
