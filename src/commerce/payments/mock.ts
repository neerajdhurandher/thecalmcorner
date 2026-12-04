import { randomUUID } from 'node:crypto'
import type {
  PaymentProvider,
  PaymentRefund,
  PaymentSession,
  PaymentWebhookResult,
} from './types'

type MockWebhookPayload = {
  eventId: string
  providerOrderId: string
  paymentId: string
  status: 'paid' | 'failed'
}

export class MockPaymentProvider implements PaymentProvider {
  private readonly sessions = new Map<string, PaymentSession>()
  private readonly creationKeys = new Map<string, PaymentSession>()
  private readonly webhookEvents = new Map<string, PaymentWebhookResult>()
  private readonly refunds = new Map<string, PaymentRefund>()
  private readonly refundedByOrder = new Map<string, number>()

  constructor() {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Mock payments must not be enabled in production.')
    }
  }

  async createPayment(input: {
    orderId: string
    amountPaise: number
    idempotencyKey: string
  }): Promise<PaymentSession> {
    this.assertAmount(input.amountPaise)
    this.assertRequired(input.orderId, 'orderId')
    this.assertRequired(input.idempotencyKey, 'idempotencyKey')
    const previous = this.creationKeys.get(input.idempotencyKey)
    if (previous) {
      if (
        previous.orderId !== input.orderId ||
        previous.amountPaise !== input.amountPaise
      ) {
        throw new TypeError(
          'Payment idempotency key was reused with different details.',
        )
      }
      return { ...previous }
    }
    const session: PaymentSession = {
      providerOrderId: `mock_order_${randomUUID()}`,
      orderId: input.orderId,
      amountPaise: input.amountPaise,
      status: 'pending',
    }
    this.sessions.set(session.providerOrderId, session)
    this.creationKeys.set(input.idempotencyKey, session)
    return { ...session }
  }

  async verifyPayment(input: {
    providerOrderId: string
    paymentId: string
  }): Promise<PaymentSession> {
    const session = this.getSession(input.providerOrderId)
    if (!session.paymentId || session.paymentId !== input.paymentId) {
      throw new Error('Payment could not be verified.')
    }
    return { ...session }
  }

  async handleWebhook(payload: unknown): Promise<PaymentWebhookResult> {
    const event = this.parseWebhook(payload)
    const previous = this.webhookEvents.get(event.eventId)
    if (previous) return { ...previous, duplicate: true }

    const session = this.getSession(event.providerOrderId)
    this.applyPaymentStatus(session, event.status, event.paymentId)
    const result: PaymentWebhookResult = {
      eventId: event.eventId,
      orderId: session.orderId,
      status: event.status,
      duplicate: false,
    }
    this.webhookEvents.set(event.eventId, result)
    return { ...result }
  }

  async refund(input: {
    providerOrderId: string
    amountPaise: number
    idempotencyKey: string
  }): Promise<PaymentRefund> {
    this.assertAmount(input.amountPaise)
    this.assertRequired(input.idempotencyKey, 'idempotencyKey')
    const session = this.getSession(input.providerOrderId)
    const previous = this.refunds.get(input.idempotencyKey)
    if (previous) {
      if (
        previous.providerOrderId !== input.providerOrderId ||
        previous.amountPaise !== input.amountPaise
      ) {
        throw new TypeError(
          'Refund idempotency key was reused with different details.',
        )
      }
      return { ...previous }
    }
    if (session.status !== 'paid' && session.status !== 'partially_refunded') {
      throw new Error('Only paid payments can be refunded.')
    }
    const refunded = this.refundedByOrder.get(input.providerOrderId) ?? 0
    if (refunded + input.amountPaise > session.amountPaise) {
      throw new TypeError('Refund amount exceeds the remaining paid amount.')
    }

    const refund: PaymentRefund = {
      refundId: `mock_refund_${randomUUID()}`,
      providerOrderId: input.providerOrderId,
      amountPaise: input.amountPaise,
    }
    const totalRefunded = refunded + input.amountPaise
    this.refundedByOrder.set(input.providerOrderId, totalRefunded)
    this.refunds.set(input.idempotencyKey, refund)
    session.status =
      totalRefunded === session.amountPaise ? 'refunded' : 'partially_refunded'
    return { ...refund }
  }

  simulatePayment(
    providerOrderId: string,
    status: 'paid' | 'failed',
    paymentId = `mock_payment_${randomUUID()}`,
  ) {
    const session = this.getSession(providerOrderId)
    this.applyPaymentStatus(session, status, paymentId)
    return { ...session }
  }

  private applyPaymentStatus(
    session: PaymentSession,
    status: 'paid' | 'failed',
    paymentId: string,
  ) {
    if (session.status !== 'pending') {
      if (session.status === status && session.paymentId === paymentId) return
      throw new Error(`Cannot change a ${session.status} payment to ${status}.`)
    }
    session.status = status
    session.paymentId = paymentId
  }

  private getSession(providerOrderId: string) {
    const session = this.sessions.get(providerOrderId)
    if (!session) throw new Error('Payment order was not found.')
    return session
  }

  private parseWebhook(payload: unknown): MockWebhookPayload {
    if (!isRecord(payload)) {
      throw new TypeError('Invalid mock payment webhook payload.')
    }
    if (
      typeof payload.eventId !== 'string' ||
      typeof payload.providerOrderId !== 'string' ||
      typeof payload.paymentId !== 'string' ||
      (payload.status !== 'paid' && payload.status !== 'failed')
    ) {
      throw new TypeError('Invalid mock payment webhook payload.')
    }
    return {
      eventId: payload.eventId,
      providerOrderId: payload.providerOrderId,
      paymentId: payload.paymentId,
      status: payload.status,
    }
  }

  private assertAmount(amountPaise: number) {
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      throw new TypeError(
        'Payment amount must be a positive whole number of paise.',
      )
    }
  }

  private assertRequired(value: string, name: string) {
    if (!value.trim()) throw new TypeError(`${name} is required.`)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
