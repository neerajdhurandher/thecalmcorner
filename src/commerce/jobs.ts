import type { TaskConfig } from 'payload'
import { releaseExpiredReservations } from './inventory/reservations'
import { formatPrice } from '../storefront/utils'

type ExpireReservationsTask = {
  input: Record<string, never>
  output: { releasedOrders: number }
}

type SendOrderConfirmationTask = {
  input: { orderId: number }
  output: { sent: boolean }
}

export const expireOrderReservationsTask: TaskConfig<ExpireReservationsTask> = {
  slug: 'expire-order-reservations',
  label: 'Expire pending order reservations',
  inputSchema: [],
  outputSchema: [{ name: 'releasedOrders', type: 'number' }],
  schedule: [{ cron: '* * * * *', queue: 'default' }],
  handler: async ({ req }) => ({
    output: {
      releasedOrders: await releaseExpiredReservations(req.payload),
    },
  }),
}

export const sendOrderConfirmationTask: TaskConfig<SendOrderConfirmationTask> =
  {
    slug: 'send-order-confirmation',
    label: 'Send order confirmation email',
    inputSchema: [{ name: 'orderId', type: 'number', required: true }],
    outputSchema: [{ name: 'sent', type: 'checkbox' }],
    retries: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 30_000 },
    },
    handler: async ({ input, req }) => {
      const order = await req.payload.findByID({
        collection: 'orders',
        id: input.orderId,
        depth: 0,
        overrideAccess: true,
      })
      if (order.paymentStatus !== 'paid') {
        throw new Error('Cannot send a confirmation for an unpaid order.')
      }
      if (order.confirmationEmailSentAt) {
        return { output: { sent: false } }
      }

      await req.payload.sendEmail({
        to: order.email,
        subject: `Order ${order.orderNumber} confirmed`,
        text: [
          `Hi ${order.recipient},`,
          '',
          `Thank you for your order ${order.orderNumber}.`,
          `Order total: ${formatPrice(order.totalPaise)}.`,
          '',
          'We will be in touch with delivery updates.',
        ].join('\n'),
      })
      await req.payload.update({
        collection: 'orders',
        id: order.id,
        data: { confirmationEmailSentAt: new Date().toISOString() },
        overrideAccess: true,
      })
      return { output: { sent: true } }
    },
  }
