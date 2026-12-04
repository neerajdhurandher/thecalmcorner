export type PaymentStatus =
  'pending' | 'paid' | 'failed' | 'partially_refunded' | 'refunded'

export type PaymentSession = {
  providerOrderId: string
  orderId: string
  amountPaise: number
  status: PaymentStatus
  paymentId?: string
}

export type PaymentWebhookResult = {
  eventId: string
  orderId: string
  status: 'paid' | 'failed'
  duplicate: boolean
}

export type PaymentRefund = {
  refundId: string
  providerOrderId: string
  amountPaise: number
}

export interface PaymentProvider {
  createPayment(input: {
    orderId: string
    amountPaise: number
    idempotencyKey: string
  }): Promise<PaymentSession>
  verifyPayment(input: {
    providerOrderId: string
    paymentId: string
  }): Promise<PaymentSession>
  handleWebhook(payload: unknown): Promise<PaymentWebhookResult>
  refund(input: {
    providerOrderId: string
    amountPaise: number
    idempotencyKey: string
  }): Promise<PaymentRefund>
}
