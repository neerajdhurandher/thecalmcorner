import type { Payload, PayloadRequest } from 'payload'
import { applyAdjustment, stockFigures } from './stock'
import { ensureStockLevel } from './adjust'
import { lockRow, withPayloadTransaction } from '../transactions'

export class ReservationError extends Error {
  constructor(
    message: string,
    readonly code: 'out_of_stock' | 'invalid_transition' | 'invariant',
  ) {
    super(message)
    this.name = 'ReservationError'
  }
}

export async function reserveStock(
  req: PayloadRequest,
  requirements: readonly { variantId: number; quantity: number }[],
) {
  const payload = req.payload
  for (const requirement of [...requirements].sort(
    (a, b) => a.variantId - b.variantId,
  )) {
    if (
      !Number.isSafeInteger(requirement.quantity) ||
      requirement.quantity < 1
    ) {
      throw new TypeError('Reservation quantity must be a positive integer.')
    }
    const level = await ensureStockLevel(req, requirement.variantId)
    await lockRow(req, 'stock_levels', level.id)
    const current = await payload.findByID({
      collection: 'stock-levels',
      id: level.id,
      depth: 0,
      req,
      overrideAccess: true,
    })
    if (current.available < requirement.quantity) {
      throw new ReservationError(
        `Only ${current.available} of this item are currently available.`,
        'out_of_stock',
      )
    }
    const figures = stockFigures(
      {
        onHand: current.onHand,
        reserved: current.reserved + requirement.quantity,
      },
      current.lowStockThreshold,
    )
    await payload.update({
      collection: 'stock-levels',
      id: level.id,
      data: figures,
      depth: 0,
      req,
      overrideAccess: true,
    })
  }
}

export async function releaseStock(
  req: PayloadRequest,
  requirements: readonly {
    variant: number | { id: number }
    quantity: number
  }[],
) {
  const payload = req.payload
  const sorted = [...requirements].sort(
    (a, b) => relationId(a.variant) - relationId(b.variant),
  )
  for (const requirement of sorted) {
    const variantId = relationId(requirement.variant)
    const level = await getStockLevel(req, variantId)
    await lockRow(req, 'stock_levels', level.id)
    const current = await payload.findByID({
      collection: 'stock-levels',
      id: level.id,
      depth: 0,
      req,
      overrideAccess: true,
    })
    if (current.reserved < requirement.quantity) {
      throw new ReservationError(
        'The order reservation does not match the inventory record.',
        'invariant',
      )
    }
    await payload.update({
      collection: 'stock-levels',
      id: level.id,
      data: stockFigures(
        {
          onHand: current.onHand,
          reserved: current.reserved - requirement.quantity,
        },
        current.lowStockThreshold,
      ),
      depth: 0,
      req,
      overrideAccess: true,
    })
  }
}

export async function consumeStock(
  req: PayloadRequest,
  requirements: readonly {
    variant: number | { id: number }
    quantity: number
  }[],
) {
  const payload = req.payload
  const sorted = [...requirements].sort(
    (a, b) => relationId(a.variant) - relationId(b.variant),
  )
  for (const requirement of sorted) {
    const variantId = relationId(requirement.variant)
    const level = await getStockLevel(req, variantId)
    await lockRow(req, 'stock_levels', level.id)
    const current = await payload.findByID({
      collection: 'stock-levels',
      id: level.id,
      depth: 0,
      req,
      overrideAccess: true,
    })
    if (
      current.reserved < requirement.quantity ||
      current.onHand < requirement.quantity
    ) {
      throw new ReservationError(
        'The order reservation does not match the inventory record.',
        'invariant',
      )
    }
    const next = applyAdjustment(
      {
        onHand: current.onHand,
        reserved: current.reserved - requirement.quantity,
      },
      -requirement.quantity,
    )
    await payload.update({
      collection: 'stock-levels',
      id: level.id,
      data: stockFigures(next, current.lowStockThreshold),
      depth: 0,
      req,
      overrideAccess: true,
    })
  }
}

export async function releasePendingOrder(
  payload: Payload,
  orderId: number,
  resolution: 'cancelled' | 'payment_failed',
) {
  return withPayloadTransaction(payload, async (req) => {
    await lockRow(req, 'orders', orderId)
    const order = await payload.findByID({
      collection: 'orders',
      id: orderId,
      depth: 0,
      req,
      overrideAccess: true,
    })
    if (order.status !== 'pending_payment') return false

    await releaseStock(req, order.stockReservations ?? [])
    if (order.couponCounted && order.coupon) {
      const couponId = relationId(order.coupon)
      await lockRow(req, 'coupons', couponId)
      const coupon = await payload.findByID({
        collection: 'coupons',
        id: couponId,
        depth: 0,
        req,
        overrideAccess: true,
      })
      if ((coupon.usedCount ?? 0) < 1) {
        throw new ReservationError(
          'Coupon usage count is inconsistent with this order.',
          'invariant',
        )
      }
      await payload.update({
        collection: 'coupons',
        id: couponId,
        data: { usedCount: (coupon.usedCount ?? 0) - 1 },
        req,
        overrideAccess: true,
      })
    }

    await payload.update({
      collection: 'orders',
      id: order.id,
      data: {
        status: resolution,
        paymentStatus: resolution === 'payment_failed' ? 'failed' : 'pending',
        couponCounted: false,
        cancelledAt:
          resolution === 'cancelled' ? new Date().toISOString() : null,
      },
      req,
      overrideAccess: true,
    })
    const cartId = relationId(order.cart)
    await payload.update({
      collection: 'carts',
      id: cartId,
      data: { status: 'active' },
      req,
      overrideAccess: true,
    })
    return true
  })
}

export async function fulfillOrder(payload: Payload, orderId: number) {
  return withPayloadTransaction(payload, async (req) => {
    await lockRow(req, 'orders', orderId)
    const order = await payload.findByID({
      collection: 'orders',
      id: orderId,
      depth: 0,
      req,
      overrideAccess: true,
    })
    if (order.status === 'fulfilled') return order
    if (order.paymentStatus !== 'paid' || order.status !== 'paid') {
      throw new ReservationError(
        'Only paid orders can be fulfilled.',
        'invalid_transition',
      )
    }
    await consumeStock(req, order.stockReservations ?? [])
    return payload.update({
      collection: 'orders',
      id: orderId,
      data: { status: 'fulfilled' },
      req,
      overrideAccess: true,
    })
  })
}

export async function releaseExpiredReservations(payload: Payload) {
  const { docs } = await payload.find({
    collection: 'orders',
    where: {
      and: [
        { status: { equals: 'pending_payment' } },
        { reservationExpiresAt: { less_than_equal: new Date().toISOString() } },
      ],
    },
    limit: 100,
    depth: 0,
    overrideAccess: true,
  })
  let released = 0
  for (const order of docs) {
    if (await releasePendingOrder(payload, order.id, 'payment_failed')) {
      released += 1
    }
  }
  return released
}

async function getStockLevel(req: PayloadRequest, variantId: number) {
  const result = await req.payload.find({
    collection: 'stock-levels',
    where: { variant: { equals: variantId } },
    limit: 1,
    depth: 0,
    req,
    overrideAccess: true,
  })
  const level = result.docs[0]
  if (!level) {
    throw new ReservationError(
      'Reserved inventory could not be found.',
      'invariant',
    )
  }
  return level
}

function relationId(value: number | { id: number }) {
  return typeof value === 'number' ? value : value.id
}
