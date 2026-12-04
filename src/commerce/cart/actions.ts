'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import type { Cart } from '../../payload-types'
import { getStore } from '../../storefront/catalog'
import { applyCoupon, findCouponByCode, normaliseCode } from '../coupons'
import {
  CART_COOKIE_NAME,
  CartItemUnavailable,
  createCart,
  createCartToken,
  expiryDate,
  findCartByToken,
  getCartSnapshot,
  relationId,
  resolveCartItem,
} from './service'
import { lockRow, withPayloadTransaction } from '../transactions'

export type CartActionState = { ok: boolean; message: string }

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 60 * 60 * 24 * 30,
}

async function getOrCreateCart() {
  const cookieStore = await cookies()
  const payload = await getStore()
  let token = cookieStore.get(CART_COOKIE_NAME)?.value
  let cart = token ? await findCartByToken(payload, token) : null
  if (
    !token ||
    !cart ||
    cart.status === 'expired' ||
    cart.status === 'completed' ||
    new Date(cart.expiresAt).getTime() <= Date.now()
  ) {
    if (cart && cart.status === 'active') {
      await payload.update({
        collection: 'carts',
        id: cart.id,
        data: { status: 'expired' },
        overrideAccess: true,
      })
    }
    token = createCartToken()
    cart = await createCart(payload, token)
    cookieStore.set(CART_COOKIE_NAME, token, cookieOptions)
  }
  if (cart.status !== 'active') {
    throw new Error('Your bag already has a checkout in progress.')
  }
  return { payload, token, cart }
}

function parsePositiveInteger(value: FormDataEntryValue | null, label: string) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new TypeError(`${label} must be a positive whole number.`)
  }
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed)) {
    throw new TypeError(`${label} is outside the supported range.`)
  }
  return parsed
}

async function mutateCart(
  work: (
    cart: Cart,
    update: (data: Partial<Cart>) => Promise<Cart>,
  ) => Promise<void>,
) {
  const { payload, cart: initialCart } = await getOrCreateCart()
  await withPayloadTransaction(payload, async (req) => {
    await lockRow(req, 'carts', initialCart.id)
    const cart = await payload.findByID({
      collection: 'carts',
      id: initialCart.id,
      depth: 0,
      req,
      overrideAccess: true,
    })
    if (cart.status !== 'active') {
      throw new Error('This bag can no longer be changed.')
    }
    const update = (data: Partial<Cart>) =>
      payload.update({
        collection: 'carts',
        id: cart.id,
        data: { ...data, expiresAt: expiryDate() },
        depth: 0,
        req,
        overrideAccess: true,
      })
    await work(cart, update)
  })
  revalidatePath('/cart')
  revalidatePath('/checkout')
}

export async function addToCart(
  _previous: CartActionState,
  formData: FormData,
): Promise<CartActionState> {
  const variantId = parsePositiveInteger(formData.get('variantId'), 'Variant')
  const quantity = parsePositiveInteger(
    formData.get('quantity') ?? '1',
    'Quantity',
  )
  if (quantity > 20) throw new TypeError('You can add up to 20 of an item.')

  const payload = await getStore()
  try {
    await resolveCartItem(payload, variantId)
  } catch (error) {
    if (error instanceof CartItemUnavailable) {
      return {
        ok: false,
        message: 'This product option is currently unavailable.',
      }
    }
    throw error
  }

  await mutateCart(async (cart, update) => {
    const items = (cart.items ?? []).map((item) => ({
      variant: relationId(item.variant),
      quantity: item.quantity,
    }))
    const existing = items.find((item) => item.variant === variantId)
    if (existing) {
      existing.quantity += quantity
      if (existing.quantity > 20) {
        throw new TypeError('You can add up to 20 of an item.')
      }
    } else {
      items.push({ variant: variantId, quantity })
    }
    await update({ items })
  })
  redirect('/cart')
}

export async function updateCartQuantity(formData: FormData) {
  const variantId = parsePositiveInteger(formData.get('variantId'), 'Variant')
  const quantity = parsePositiveInteger(formData.get('quantity'), 'Quantity')
  if (quantity > 20) throw new TypeError('You can add up to 20 of an item.')
  await mutateCart(async (cart, update) => {
    const items = (cart.items ?? []).map((item) => ({
      variant: relationId(item.variant),
      quantity: item.quantity,
    }))
    const target = items.find((item) => item.variant === variantId)
    if (!target) throw new Error('This item is not in your bag.')
    target.quantity = quantity
    await update({ items })
  })
}

export async function removeCartItem(formData: FormData) {
  const variantId = parsePositiveInteger(formData.get('variantId'), 'Variant')
  await mutateCart(async (cart, update) => {
    const items = (cart.items ?? [])
      .filter((item) => relationId(item.variant) !== variantId)
      .map((item) => ({
        variant: relationId(item.variant),
        quantity: item.quantity,
      }))
    await update({ items })
  })
}

export async function applyCartCoupon(
  _previous: CartActionState,
  formData: FormData,
): Promise<CartActionState> {
  const rawCode = formData.get('couponCode')
  if (typeof rawCode !== 'string' || rawCode.length > 32) {
    return { ok: false, message: 'Enter a valid coupon code.' }
  }
  const code = normaliseCode(rawCode)
  const { payload, cart } = await getOrCreateCart()
  if (!code) {
    await mutateCart(async (_currentCart, update) => {
      await update({ couponCode: null })
    })
    return { ok: true, message: 'Coupon removed.' }
  }

  const snapshot = await getCartSnapshot(payload, cart)
  if (snapshot.unavailableItems.length) {
    return {
      ok: false,
      message:
        'Remove unavailable items from your bag before applying a coupon.',
    }
  }
  const rule = await findCouponByCode(payload, code)
  const result = applyCoupon(rule, snapshot.lines, { now: new Date() }, code)
  if (!result.valid) return { ok: false, message: result.message }
  await mutateCart(async (_currentCart, update) => {
    await update({ couponCode: result.code })
  })
  return { ok: true, message: `${result.code} applied to your bag.` }
}

export async function updateCartGift(
  _previous: CartActionState,
  formData: FormData,
): Promise<CartActionState> {
  const enabled = formData.get('giftEnabled') === 'on'
  const recipient = String(formData.get('giftRecipient') ?? '').trim()
  const message = String(formData.get('giftMessage') ?? '').trim()
  if (enabled && !recipient) {
    return { ok: false, message: 'Add the gift recipient name.' }
  }
  if (recipient.length > 100 || message.length > 200) {
    return {
      ok: false,
      message:
        'Recipient names are limited to 100 and notes to 200 characters.',
    }
  }
  await mutateCart(async (_cart, update) => {
    await update({
      giftEnabled: enabled,
      giftRecipient: enabled ? recipient : null,
      giftMessage: enabled ? message : null,
    })
  })
  return {
    ok: true,
    message: enabled ? 'Gift note added to your order.' : 'Gift note removed.',
  }
}
