'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  CheckoutError,
  cancelCheckoutOrder,
  getOrderForAccess,
  processMockPayment,
} from '../../../../../commerce/checkout'
import { ORDER_COOKIE_PREFIX } from '../../../../../commerce/cart/service'
import { releasePendingOrder } from '../../../../../commerce/inventory/reservations'
import { getMockPaymentProvider } from '../../../../../commerce/payments/runtime'
import { getStore } from '../../../../../storefront/catalog'

async function getAuthorizedOrder(orderNumber: string) {
  const cookieStore = await cookies()
  const token = cookieStore.get(`${ORDER_COOKIE_PREFIX}${orderNumber}`)?.value
  if (!token) return { payload: await getStore(), order: null }
  const payload = await getStore()
  const order = await getOrderForAccess(payload, orderNumber, token)
  return { payload, order }
}

export async function simulateMockPayment(formData: FormData) {
  const orderNumber = String(formData.get('orderNumber') ?? '')
  const outcome = formData.get('outcome')
  if (outcome !== 'paid' && outcome !== 'failed') {
    throw new TypeError('Invalid mock payment outcome.')
  }
  const { payload, order } = await getAuthorizedOrder(orderNumber)
  if (!order) throw new Error('Order could not be found.')
  if (order.status !== 'pending_payment' || !order.providerOrderId) {
    throw new CheckoutError(
      'This order is no longer awaiting payment.',
      'cart_unavailable',
    )
  }
  const provider = getMockPaymentProvider()
  const payment = provider.simulatePayment(
    order.providerOrderId,
    outcome,
    `mock_payment_${order.orderNumber}_${outcome}`,
  )
  await provider.handleWebhook({
    eventId: `mock_event_${order.orderNumber}_${outcome}`,
    providerOrderId: order.providerOrderId,
    paymentId: payment.paymentId,
    status: outcome,
  })
  if (outcome === 'paid') {
    const verifiedPayment = await provider.verifyPayment({
      providerOrderId: order.providerOrderId,
      paymentId: payment.paymentId!,
    })
    await processMockPayment(payload, order.id, verifiedPayment.paymentId!)
  } else {
    await releasePendingOrder(payload, order.id, 'payment_failed')
  }
  redirect(`/order/${order.orderNumber}/confirmation`)
}

export async function cancelPendingCheckout(formData: FormData) {
  const orderNumber = String(formData.get('orderNumber') ?? '')
  const { payload, order } = await getAuthorizedOrder(orderNumber)
  if (!order) throw new Error('Order could not be found.')
  await cancelCheckoutOrder(payload, order)
  redirect(`/order/${order.orderNumber}/confirmation`)
}
