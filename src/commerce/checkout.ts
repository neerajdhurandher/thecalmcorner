import { randomBytes } from 'node:crypto'
import type { Payload } from 'payload'
import type { Order } from '../payload-types'
import { checkDeliveryEligibility } from './delivery-rules'
import { applyCoupon, couponToRule, findCouponByCode } from './coupons'
import {
  countCustomerCouponRedemptions,
  createOrderNumber,
  expiryDate,
  getCartSnapshot,
  hashSecret,
  relationId,
  UNAVAILABLE_CART_MESSAGE,
} from './cart/service'
import {
  calculateCartTotals,
  DEFAULT_FREE_SHIPPING_THRESHOLD_PAISE,
  DEFAULT_SHIPPING_FEE_PAISE,
} from './pricing'
import { reserveStock, releasePendingOrder } from './inventory/reservations'
import { getMockPaymentProvider } from './payments/runtime'
import { lockRow, withPayloadTransaction } from './transactions'

const RESERVATION_MINUTES = 30

export type CheckoutAddress = {
  email: string
  recipient: string
  phone: string
  addressLine1: string
  addressLine2?: string
  city: string
  state: string
  pincode: string
}

export class CheckoutError extends Error {
  constructor(
    message: string,
    readonly code:
      | 'cart_unavailable'
      | 'empty_cart'
      | 'item_unavailable'
      | 'delivery_unavailable'
      | 'coupon_invalid'
      | 'out_of_stock'
      | 'payment_unavailable',
  ) {
    super(message)
    this.name = 'CheckoutError'
  }
}

export type CheckoutResult = {
  orderNumber: string
  accessToken: string
  orderId: number
  paymentRequired: boolean
  paymentStatus: Order['paymentStatus']
}

export async function createCheckout(
  payload: Payload,
  cartToken: string,
  address: CheckoutAddress,
): Promise<CheckoutResult> {
  if (process.env.NODE_ENV === 'production') {
    throw new CheckoutError(
      'Online checkout is not available until a payment gateway is configured.',
      'payment_unavailable',
    )
  }
  const cartHash = hashSecret(cartToken)
  const accessToken = randomBytes(32).toString('base64url')
  const orderNumber = createOrderNumber()

  const created = await withPayloadTransaction(payload, async (req) => {
    const { docs } = await payload.find({
      collection: 'carts',
      where: { sessionTokenHash: { equals: cartHash } },
      limit: 1,
      depth: 0,
      req,
      overrideAccess: true,
    })
    const initialCart = docs[0]
    if (!initialCart) {
      throw new CheckoutError(
        'Your bag could not be found.',
        'cart_unavailable',
      )
    }
    await lockRow(req, 'carts', initialCart.id)
    const cart = await payload.findByID({
      collection: 'carts',
      id: initialCart.id,
      depth: 0,
      req,
      overrideAccess: true,
    })
    if (
      cart.status !== 'active' ||
      new Date(cart.expiresAt).getTime() <= Date.now()
    ) {
      throw new CheckoutError(
        'Your bag has expired or already has a checkout in progress.',
        'cart_unavailable',
      )
    }

    const snapshot = await getCartSnapshot(payload, cart, req)
    if (snapshot.unavailableItems.length > 0) {
      throw new CheckoutError(UNAVAILABLE_CART_MESSAGE, 'item_unavailable')
    }
    if (snapshot.lines.length === 0) {
      throw new CheckoutError(
        'Add an item to your bag before checking out.',
        'empty_cart',
      )
    }

    const livePlantItems = snapshot.itemViews.filter(
      (item) => item.shippingClass === 'live_plant_bengaluru',
    )
    let livePlantPincodeEnabled = false
    if (livePlantItems.length > 0) {
      const { docs: serviceable } = await payload.find({
        collection: 'serviceable-pincodes',
        where: {
          and: [
            { pincode: { equals: address.pincode } },
            { enabled: { equals: true } },
          ],
        },
        limit: 1,
        depth: 0,
        req,
        overrideAccess: true,
      })
      livePlantPincodeEnabled = serviceable.length > 0
    }
    const delivery = checkDeliveryEligibility(
      address.pincode,
      snapshot.itemViews.map(({ productTitle, shippingClass }) => ({
        title: productTitle,
        shippingClass,
      })),
      livePlantPincodeEnabled,
    )
    if (!delivery.ok) {
      throw new CheckoutError(delivery.message, 'delivery_unavailable')
    }

    await reserveStock(req, snapshot.stockRequirements)

    let couponId: number | undefined
    let couponCode: string | undefined
    let couponDiscount = 0
    let couponLineDiscounts: number[] = []
    if (cart.couponCode) {
      const foundCoupon = await findCouponByCode(payload, cart.couponCode, req)
      if (!foundCoupon) {
        throw new CheckoutError(
          'This coupon is no longer available. Remove it and try again.',
          'coupon_invalid',
        )
      }
      const { docs: couponDocs } = await payload.find({
        collection: 'coupons',
        where: { code: { equals: foundCoupon.code } },
        limit: 1,
        depth: 0,
        req,
        overrideAccess: true,
      })
      const coupon = couponDocs[0]
      if (!coupon) {
        throw new CheckoutError(
          'This coupon is no longer available.',
          'coupon_invalid',
        )
      }
      await lockRow(req, 'coupons', coupon.id)
      const latestCoupon = await payload.findByID({
        collection: 'coupons',
        id: coupon.id,
        depth: 0,
        req,
        overrideAccess: true,
      })
      const customerRedemptions = await countCustomerCouponRedemptions(
        payload,
        latestCoupon.id,
        address.email,
        req,
      )
      const result = applyCoupon(
        couponToRule(latestCoupon),
        snapshot.lines,
        { now: new Date(), customerRedemptions },
        cart.couponCode,
      )
      if (!result.valid) {
        throw new CheckoutError(result.message, 'coupon_invalid')
      }
      couponId = latestCoupon.id
      couponCode = result.code
      couponDiscount = result.discountPaise
      couponLineDiscounts = result.lineDiscountsPaise
      await payload.update({
        collection: 'coupons',
        id: latestCoupon.id,
        data: { usedCount: (latestCoupon.usedCount ?? 0) + 1 },
        req,
        overrideAccess: true,
      })
    }

    const settings = await payload.findGlobal({
      slug: 'store-settings',
      req,
      overrideAccess: true,
    })
    const totals = calculateCartTotals(snapshot.lines, {
      giftNote: Boolean(cart.giftEnabled),
      giftNotePricePaise: snapshot.giftNote.chargePaise,
      ...(couponDiscount > 0
        ? {
            coupon: {
              valid: true as const,
              code: couponCode ?? '',
              discountPaise: couponDiscount,
              eligibleSubtotalPaise: 0,
              lineDiscountsPaise: couponLineDiscounts,
            },
          }
        : {}),
      shippingFeePaise: settings.shippingFeePaise ?? DEFAULT_SHIPPING_FEE_PAISE,
      freeShippingThresholdPaise:
        settings.freeShippingThresholdPaise ??
        DEFAULT_FREE_SHIPPING_THRESHOLD_PAISE,
    })

    const createdAt = new Date()
    const noPaymentRequired = totals.totalPaise === 0
    const order = await payload.create({
      collection: 'orders',
      data: {
        orderNumber,
        accessTokenHash: hashSecret(accessToken),
        cart: cart.id,
        status: noPaymentRequired ? 'paid' : 'pending_payment',
        paymentStatus: noPaymentRequired ? 'paid' : 'pending',
        paymentProvider: 'mock',
        idempotencyKey: `checkout_${randomBytes(24).toString('hex')}`,
        email: address.email.toLowerCase(),
        recipient: address.recipient,
        phone: address.phone,
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2 || null,
        city: address.city,
        state: address.state,
        pincode: address.pincode,
        items: snapshot.itemViews.map((item, index) => ({
          variant: item.variantId,
          productTitle: item.productTitle,
          sku: item.sku,
          quantity: item.quantity,
          unitPricePaise: item.unitPricePaise,
          lineDiscountPaise: couponLineDiscounts[index] ?? 0,
        })),
        stockReservations: snapshot.stockRequirements.map((item) => ({
          variant: item.variantId,
          quantity: item.quantity,
        })),
        subtotalPaise: totals.subtotalPaise,
        discountPaise: totals.discountPaise,
        shippingPaise: totals.shippingPaise,
        giftNotePaise: totals.giftNotePaise,
        giftNoteRegularPaise: cart.giftEnabled
          ? snapshot.giftNote.pricePaise
          : 0,
        totalPaise: totals.totalPaise,
        couponCode,
        coupon: couponId,
        couponCounted: Boolean(couponId),
        giftEnabled: Boolean(cart.giftEnabled),
        giftRecipient: cart.giftEnabled ? cart.giftRecipient : null,
        giftMessage: cart.giftEnabled ? cart.giftMessage : null,
        reservationExpiresAt: expiryDate(RESERVATION_MINUTES),
        paidAt: noPaymentRequired ? createdAt.toISOString() : null,
      },
      req,
      overrideAccess: true,
    })
    if (noPaymentRequired) {
      await payload.jobs.queue({
        task: 'send-order-confirmation',
        input: { orderId: order.id },
        req,
        overrideAccess: true,
      })
    }
    await payload.update({
      collection: 'carts',
      id: cart.id,
      data: {
        status: noPaymentRequired ? 'completed' : 'pending_payment',
        pincode: address.pincode,
      },
      req,
      overrideAccess: true,
    })
    return {
      order,
      paymentRequired: !noPaymentRequired,
    }
  })

  if (created.paymentRequired) {
    try {
      const provider = getMockPaymentProvider()
      const payment = await provider.createPayment({
        orderId: created.order.orderNumber,
        amountPaise: created.order.totalPaise,
        idempotencyKey: created.order.idempotencyKey,
      })
      await payload.update({
        collection: 'orders',
        id: created.order.id,
        data: { providerOrderId: payment.providerOrderId },
        overrideAccess: true,
      })
    } catch (error) {
      await releasePendingOrder(payload, created.order.id, 'payment_failed')
      throw error
    }
  }

  return {
    orderNumber: created.order.orderNumber,
    accessToken,
    orderId: created.order.id,
    paymentRequired: created.paymentRequired,
    paymentStatus: created.order.paymentStatus,
  }
}

export async function getOrderForAccess(
  payload: Payload,
  orderNumber: string,
  accessToken: string,
) {
  if (
    !/^TCC-[A-Z0-9-]{8,40}$/.test(orderNumber) ||
    !/^[A-Za-z0-9_-]{43}$/.test(accessToken)
  ) {
    return null
  }
  const { docs } = await payload.find({
    collection: 'orders',
    where: {
      and: [
        { orderNumber: { equals: orderNumber } },
        { accessTokenHash: { equals: hashSecret(accessToken) } },
      ],
    },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })
  return docs[0] ?? null
}

export async function processMockPayment(
  payload: Payload,
  orderId: number,
  paymentId: string,
) {
  const result = await withPayloadTransaction(payload, async (req) => {
    await lockRow(req, 'orders', orderId)
    const order = await payload.findByID({
      collection: 'orders',
      id: orderId,
      depth: 0,
      req,
      overrideAccess: true,
    })
    if (order.status === 'paid' && order.paymentId === paymentId) {
      return { order, changed: false }
    }
    if (order.status !== 'pending_payment') {
      throw new CheckoutError(
        'This order is no longer awaiting payment.',
        'cart_unavailable',
      )
    }
    const updated = await payload.update({
      collection: 'orders',
      id: order.id,
      data: {
        status: 'paid',
        paymentStatus: 'paid',
        paymentId,
        paidAt: new Date().toISOString(),
      },
      req,
      overrideAccess: true,
    })
    await payload.jobs.queue({
      task: 'send-order-confirmation',
      input: { orderId: updated.id },
      req,
      overrideAccess: true,
    })
    await payload.update({
      collection: 'carts',
      id: relationId(order.cart),
      data: { status: 'completed' },
      req,
      overrideAccess: true,
    })
    return { order: updated, changed: true }
  })
  return result
}

export async function cancelCheckoutOrder(payload: Payload, order: Order) {
  if (order.status !== 'pending_payment') {
    throw new CheckoutError(
      'Only unpaid orders can be cancelled from checkout.',
      'cart_unavailable',
    )
  }
  return releasePendingOrder(payload, order.id, 'cancelled')
}
