import {
  commitTransaction,
  createLocalReq,
  initTransaction,
  killTransaction,
  type Payload,
  type PayloadRequest,
} from 'payload'
import { sql } from '@payloadcms/db-postgres'

type TransactionDb = { execute: (query: unknown) => Promise<unknown> }

export function getTransactionDb(req: PayloadRequest): TransactionDb {
  const adapter = req.payload.db as unknown as {
    drizzle: TransactionDb
    sessions: Record<string, { db: TransactionDb }>
  }
  return (
    (req.transactionID && adapter.sessions[String(req.transactionID)]?.db) ||
    adapter.drizzle
  )
}

export async function lockRow(
  req: PayloadRequest,
  table: 'carts' | 'orders' | 'coupons' | 'stock_levels',
  id: number,
) {
  await getTransactionDb(req).execute(
    sql`SELECT id FROM ${sql.raw(`"${table}"`)} WHERE id = ${id} FOR UPDATE`,
  )
}

export async function withPayloadTransaction<T>(
  payload: Payload,
  work: (req: PayloadRequest) => Promise<T>,
): Promise<T> {
  const req = await createLocalReq({}, payload)
  await initTransaction(req)
  try {
    const result = await work(req)
    await commitTransaction(req)
    return result
  } catch (error) {
    await killTransaction(req)
    throw error
  }
}
