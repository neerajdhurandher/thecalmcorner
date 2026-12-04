import { createHash, randomBytes } from 'node:crypto'
import type { Payload, PayloadRequest } from 'payload'
import type { Cart, Product } from '../../payload-types'
import {
  calculateBundlePrice,
  calculateCartTotals,
  DEFAULT_FREE_SHIPPING_THRESHOLD_PAISE,
  DEFAULT_SHIPPING_FEE_PAISE,
  getVariantPrice,
  resolveGiftNotePricing,
  type GiftNotePricing,
} from '../pricing'
import {
  applyCoupon,
  couponToRule,
  findCouponByCode,
  type CartLine,
  type CouponResult,
} from '../coupons'

export const CART_COOKIE_NAME = 'tcc_cart'
export const ORDER_COOKIE_PREFIX = 'tcc_order_'
export const CART_LIFETIME_DAYS = 30
export const UNAVAILABLE_CART_MESSAGE =
  'Remove unavailable items from your bag before checking out.'

export type CartItemView = {
  variantId: number
  productId: number
  productTitle: string
  productType: Product['type']
  slug: string
  sku: string
  size?: string | null
  finish?: string | null
  scent?: string | null
  imageUrl?: string | null
  quantity: number
  unitPricePaise: number
  lineTotalPaise: number
  shippingClass: Product['shippingClass']
}

export type StockRequirement = { variantId: number; quantity: number }

export class CartItemUnavailable extends Error {
  constructor(readonly productTitle: string) {
    super(`${productTitle} is currently unavailable.`)
    this.name = 'CartItemUnavailable'
  }
}

export type CartSnapshot = {
  cart: Cart
  lines: CartLine[]
  itemViews: CartItemView[]
  unavailableItems: {
    variantId: number
    productTitle: string
    quantity: number
  }[]
  stockRequirements: StockRequirement[]
  coupon: Extract<CouponResult, { valid: true }> | undefined
  couponMessage?: string
  shippingFeePaise: number
  freeShippingThresholdPaise: number
  giftNote: GiftNotePricing
  totals: ReturnType<typeof calculateCartTotals>
}

export async function getGiftNotePricing(
  payload: Payload,
  req?: PayloadRequest,
): Promise<GiftNotePricing> {
  const settings = await payload.findGlobal({
    slug: 'gift-note-settings',
    req,
    overrideAccess: true,
  })
  return resolveGiftNotePricing(settings)
}

export function hashSecret(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

export function isCartAvailableForChanges(cart: Cart | null): cart is Cart {
  return (
    cart?.status === 'active' && new Date(cart.expiresAt).getTime() > Date.now()
  )
}

export function createCartToken() {
  return randomBytes(32).toString('base64url')
}

export function createOrderNumber() {
  return `TCC-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`
}

export async function findCartByToken(
  payload: Payload,
  token: string,
  req?: PayloadRequest,
) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null
  const { docs } = await payload.find({
    collection: 'carts',
    where: { sessionTokenHash: { equals: hashSecret(token) } },
    limit: 1,
    depth: 0,
    req,
    overrideAccess: true,
  })
  return docs[0] ?? null
}

export async function createCart(payload: Payload, token: string) {
  return payload.create({
    collection: 'carts',
    data: {
      sessionTokenHash: hashSecret(token),
      status: 'active',
      expiresAt: expiryDate(),
      items: [],
    },
    overrideAccess: true,
  })
}

async function findVariantProduct(
  payload: Payload,
  variantId: number,
  req?: PayloadRequest,
) {
  const variant = await payload.findByID({
    collection: 'variants',
    id: variantId,
    depth: 2,
    disableErrors: true,
    req,
    overrideAccess: true,
  })
  if (!variant?.product) return null
  const product =
    typeof variant.product === 'object'
      ? variant.product
      : await payload.findByID({
          collection: 'products',
          id: variant.product,
          depth: 1,
          disableErrors: true,
          req,
          overrideAccess: true,
        })
  return product ? { variant, product } : null
}

export async function resolveCartItem(
  payload: Payload,
  variantId: number,
  req?: PayloadRequest,
) {
  const item = await findVariantProduct(payload, variantId, req)
  if (!item) throw new CartItemUnavailable('This item')
  const { variant, product } = item
  if (!variant.active || product.status !== 'published') {
    throw new CartItemUnavailable(product.title)
  }
  const unitPricePaise = getVariantPrice(variant)
  if (product.type !== 'bundle') {
    return {
      ...item,
      unitPricePaise,
      requirements: [{ variantId, quantity: 1 }],
    }
  }

  const rejectBundle = (reason: string): never => {
    payload.logger.warn(
      { productId: product.id, variantId, reason },
      'Bundle unavailable for purchase',
    )
    throw new CartItemUnavailable(product.title)
  }
  const bundle = product.bundleConfig
  if (!bundle?.items?.length || bundle.discountValue == null) {
    return rejectBundle('Missing bundle components or discount')
  }
  const discountType = bundle.discountType ?? 'percent'
  const discountValue = bundle.discountValue
  if (
    !Number.isSafeInteger(discountValue) ||
    discountValue < 0 ||
    (discountType === 'percent' && discountValue > 100)
  ) {
    return rejectBundle('Invalid bundle discount')
  }

  const components = await Promise.all(
    bundle.items.map(async ({ variant: relation, quantity }) => {
      if (!relation || !Number.isSafeInteger(quantity) || quantity < 1) {
        return rejectBundle('Invalid bundle component')
      }
      const component = await findVariantProduct(
        payload,
        relationId(relation),
        req,
      )
      if (
        !component?.variant.active ||
        component.product.status !== 'published' ||
        component.product.type === 'bundle'
      ) {
        return rejectBundle(
          'Bundle component is unavailable or is itself a bundle',
        )
      }
      return {
        variantId: component.variant.id,
        unitPricePaise: getVariantPrice(component.variant),
        quantity,
      }
    }),
  )
  const price = calculateBundlePrice(
    components,
    discountType === 'fixed'
      ? { type: 'fixed', valuePaise: discountValue }
      : { type: 'percent', value: discountValue },
  )
  if (unitPricePaise !== price.bundlePricePaise) {
    return rejectBundle(
      `Expected variant price ${price.bundlePricePaise} paise`,
    )
  }
  return { ...item, unitPricePaise, requirements: components }
}

export async function getCartSnapshot(
  payload: Payload,
  cart: Cart,
  req?: PayloadRequest,
): Promise<CartSnapshot> {
  if (cart.status !== 'active') {
    throw new Error('This bag is not available for changes.')
  }
  if (new Date(cart.expiresAt).getTime() <= Date.now()) {
    throw new Error('This bag has expired. Add your items again.')
  }

  const normalizedItems = cart.items ?? []
  const details = await Promise.all(
    normalizedItems.map(async (line) => {
      const variantId = relationId(line.variant)
      const resolved = await resolveCartItem(payload, variantId, req).catch(
        (error: unknown) => {
          if (error instanceof CartItemUnavailable) return error
          throw error
        },
      )
      if (resolved instanceof CartItemUnavailable) {
        return {
          unavailable: true as const,
          variantId,
          productTitle: resolved.productTitle,
          quantity: line.quantity,
        }
      }
      const { variant, product, unitPricePaise, requirements } = resolved

      const productCollections = product.collections ?? []
      const collectionIds = productCollections.map((collection) =>
        String(relationId(collection)),
      )
      const cartLine: CartLine = {
        productId: String(product.id),
        collectionIds,
        unitPricePaise,
        quantity: line.quantity,
      }
      const itemView: CartItemView = {
        variantId: variant.id,
        productId: product.id,
        productTitle: product.title,
        productType: product.type,
        slug: product.slug,
        sku: variant.sku,
        size: variant.size,
        finish: variant.finish,
        scent: variant.scent,
        imageUrl:
          typeof product.images?.[0]?.image === 'object'
            ? product.images[0].image?.url
            : null,
        quantity: line.quantity,
        unitPricePaise,
        lineTotalPaise: unitPricePaise * line.quantity,
        shippingClass: product.shippingClass,
      }
      return {
        unavailable: false as const,
        cartLine,
        itemView,
        requirements: requirements.map((requirement) => ({
          variantId: requirement.variantId,
          quantity: requirement.quantity * line.quantity,
        })),
      }
    }),
  )
  const available = details.filter((detail) => !detail.unavailable)
  const unavailableItems = details.filter((detail) => detail.unavailable)
  const lines = available.map((detail) => detail.cartLine)
  const itemViews = available.map((detail) => detail.itemView)
  const stockRequirements = new Map<number, number>()
  for (const detail of available) {
    for (const requirement of detail.requirements) {
      stockRequirements.set(
        requirement.variantId,
        (stockRequirements.get(requirement.variantId) ?? 0) +
          requirement.quantity,
      )
    }
  }

  let coupon: Extract<CouponResult, { valid: true }> | undefined
  let couponMessage: string | undefined
  if (cart.couponCode && unavailableItems.length === 0) {
    const couponDoc = await findCouponByCode(payload, cart.couponCode, req)
    const result = applyCoupon(
      couponDoc,
      lines,
      { now: new Date() },
      cart.couponCode,
    )
    if (result.valid) {
      coupon = result
    } else {
      couponMessage = result.message
    }
  }

  const settings = await payload.findGlobal({
    slug: 'store-settings',
    req,
    overrideAccess: true,
  })
  const shippingFeePaise =
    settings.shippingFeePaise ?? DEFAULT_SHIPPING_FEE_PAISE
  const freeShippingThresholdPaise =
    settings.freeShippingThresholdPaise ?? DEFAULT_FREE_SHIPPING_THRESHOLD_PAISE
  const giftNote = await getGiftNotePricing(payload, req)
  const totals = calculateCartTotals(lines, {
    coupon,
    giftNote: Boolean(cart.giftEnabled),
    giftNotePricePaise: giftNote.chargePaise,
    shippingFeePaise,
    freeShippingThresholdPaise,
  })

  return {
    cart,
    lines,
    itemViews,
    unavailableItems,
    stockRequirements: [...stockRequirements].map(([variantId, quantity]) => ({
      variantId,
      quantity,
    })),
    coupon,
    couponMessage,
    shippingFeePaise,
    freeShippingThresholdPaise,
    giftNote,
    totals,
  }
}

export async function countCustomerCouponRedemptions(
  payload: Payload,
  couponId: number,
  email: string,
  req?: PayloadRequest,
) {
  const result = await payload.count({
    collection: 'orders',
    where: {
      and: [
        { coupon: { equals: couponId } },
        { email: { equals: email.toLowerCase() } },
        {
          status: {
            in: ['pending_payment', 'paid', 'processing', 'fulfilled'],
          },
        },
      ],
    },
    req,
    overrideAccess: true,
  })
  return result.totalDocs
}

export function relationId<T extends number | { id: number }>(
  value: T,
): number {
  return typeof value === 'number' ? value : value.id
}

export function expiryDate(minutes = 60 * 24 * CART_LIFETIME_DAYS) {
  return new Date(Date.now() + minutes * 60_000).toISOString()
}

export { couponToRule }
