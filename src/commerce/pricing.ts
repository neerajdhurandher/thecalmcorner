import type { Variant } from '../payload-types'
import type { CouponResult, CartLine } from './coupons'

export const DEFAULT_GIFT_NOTE_PRICE_PAISE = 5_000
export const DEFAULT_SHIPPING_FEE_PAISE = 9_900
export const DEFAULT_FREE_SHIPPING_THRESHOLD_PAISE = 49_900

export type GiftNotePricing = {
  pricePaise: number
  chargePaise: number
  free: boolean
  freeUntil: string | null
}

export function resolveGiftNotePricing(
  settings: {
    pricePaise?: number | null
    freeEnabled?: boolean | null
    freeUntil?: string | null
  },
  now: Date = new Date(),
): GiftNotePricing {
  const pricePaise = settings.pricePaise ?? DEFAULT_GIFT_NOTE_PRICE_PAISE
  assertMoney(pricePaise, 'giftNotePricePaise')
  const freeUntil = settings.freeUntil ?? null
  const free =
    Boolean(settings.freeEnabled) &&
    (freeUntil == null || now.getTime() <= new Date(freeUntil).getTime())
  return {
    pricePaise,
    chargePaise: free ? 0 : pricePaise,
    free,
    freeUntil: free ? freeUntil : null,
  }
}

export type BundleDiscount =
  { type: 'percent'; value: number } | { type: 'fixed'; valuePaise: number }

export type BundleComponent = {
  unitPricePaise: number
  quantity: number
}

export type CartTotals = {
  subtotalPaise: number
  discountPaise: number
  shippingPaise: number
  giftNotePaise: number
  totalPaise: number
}

export function getVariantPrice(
  variant: Pick<Variant, 'pricePaise' | 'active'>,
): number {
  if (!variant.active) throw new TypeError('Variant is not available.')
  if (!Number.isSafeInteger(variant.pricePaise) || variant.pricePaise < 0) {
    throw new TypeError(
      'Variant price must be a non-negative whole number of paise.',
    )
  }
  return variant.pricePaise
}

export function calculateBundlePrice(
  components: readonly BundleComponent[],
  discount: BundleDiscount,
) {
  const subtotalPaise = components.reduce((subtotal, component) => {
    assertMoney(component.unitPricePaise, 'unitPricePaise')
    assertQuantity(component.quantity)
    const lineTotal = component.unitPricePaise * component.quantity
    if (
      !Number.isSafeInteger(lineTotal) ||
      !Number.isSafeInteger(subtotal + lineTotal)
    ) {
      throw new TypeError('Bundle subtotal exceeds the supported range.')
    }
    return subtotal + lineTotal
  }, 0)

  if (components.length === 0) {
    throw new TypeError('A bundle must contain at least one component.')
  }

  let discountPaise: number
  if (discount.type === 'percent') {
    if (
      !Number.isInteger(discount.value) ||
      discount.value < 0 ||
      discount.value > 100
    ) {
      throw new TypeError('Bundle percent discount must be between 0 and 100.')
    }
    discountPaise = Math.floor((subtotalPaise * discount.value) / 100)
  } else {
    assertMoney(discount.valuePaise, 'valuePaise')
    discountPaise = discount.valuePaise
  }

  discountPaise = Math.min(discountPaise, subtotalPaise)
  return {
    subtotalPaise,
    discountPaise,
    bundlePricePaise: subtotalPaise - discountPaise,
    savingsPaise: discountPaise,
  }
}

export function calculateCartTotals(
  lines: readonly CartLine[],
  options: {
    giftNote?: boolean
    giftNotePricePaise?: number
    coupon?: Extract<CouponResult, { valid: true }>
    shippingFeePaise?: number
    freeShippingThresholdPaise?: number
  } = {},
): CartTotals {
  const subtotalPaise = lines.reduce((subtotal, line) => {
    assertMoney(line.unitPricePaise, 'unitPricePaise')
    assertQuantity(line.quantity)
    const lineTotal = line.unitPricePaise * line.quantity
    if (
      !Number.isSafeInteger(lineTotal) ||
      !Number.isSafeInteger(subtotal + lineTotal)
    ) {
      throw new TypeError('Cart subtotal exceeds the supported range.')
    }
    return subtotal + lineTotal
  }, 0)

  const discountPaise = options.coupon?.discountPaise ?? 0
  if (
    !Number.isSafeInteger(discountPaise) ||
    discountPaise < 0 ||
    discountPaise > subtotalPaise
  ) {
    throw new TypeError('Coupon discount must be within the cart subtotal.')
  }

  const shippingFeePaise = options.shippingFeePaise ?? 0
  const freeShippingThresholdPaise = options.freeShippingThresholdPaise
  assertMoney(shippingFeePaise, 'shippingFeePaise')
  if (
    freeShippingThresholdPaise != null &&
    (!Number.isSafeInteger(freeShippingThresholdPaise) ||
      freeShippingThresholdPaise < 0)
  ) {
    throw new TypeError(
      'freeShippingThresholdPaise must be a non-negative whole number of paise.',
    )
  }
  const shippingPaise =
    freeShippingThresholdPaise != null &&
    subtotalPaise - discountPaise >= freeShippingThresholdPaise
      ? 0
      : shippingFeePaise
  const giftNotePricePaise =
    options.giftNotePricePaise ?? DEFAULT_GIFT_NOTE_PRICE_PAISE
  assertMoney(giftNotePricePaise, 'giftNotePricePaise')
  const giftNotePaise = options.giftNote ? giftNotePricePaise : 0
  return {
    subtotalPaise,
    discountPaise,
    shippingPaise,
    giftNotePaise,
    totalPaise: subtotalPaise - discountPaise + shippingPaise + giftNotePaise,
  }
}

function assertMoney(value: number, name: string) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${name} must be a non-negative whole number of paise.`)
  }
}

function assertQuantity(quantity: number) {
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new TypeError('Quantity must be a positive whole number.')
  }
}
