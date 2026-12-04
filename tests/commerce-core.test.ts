import { beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_GIFT_NOTE_PRICE_PAISE,
  calculateBundlePrice,
  calculateCartTotals,
  checkDeliveryEligibility,
  getVariantPrice,
  MockPaymentProvider,
  resolveGiftNotePricing,
  type CartLine,
} from '../src/commerce'

describe('commerce pricing', () => {
  const lines: CartLine[] = [
    { productId: '1', unitPricePaise: 49900, quantity: 2 },
    { productId: '2', unitPricePaise: 10000, quantity: 1 },
  ]

  it('calculates cart, coupon and gift-note totals in paise', () => {
    const coupon = {
      valid: true as const,
      code: 'WELCOME10',
      discountPaise: 10980,
      eligibleSubtotalPaise: 109800,
      lineDiscountsPaise: [9980, 1000],
    }
    expect(calculateCartTotals(lines, { coupon, giftNote: true })).toEqual({
      subtotalPaise: 109800,
      discountPaise: 10980,
      shippingPaise: 0,
      giftNotePaise: DEFAULT_GIFT_NOTE_PRICE_PAISE,
      totalPaise: 103820,
    })
  })

  it('charges the gift-note price unless a free offer is active', () => {
    const now = new Date('2026-12-04T12:00:00Z')
    expect(resolveGiftNotePricing({}, now)).toEqual({
      pricePaise: 5000,
      chargePaise: 5000,
      free: false,
      freeUntil: null,
    })
    expect(
      resolveGiftNotePricing({ pricePaise: 9900, freeEnabled: true }, now),
    ).toMatchObject({ pricePaise: 9900, chargePaise: 0, free: true })
    const offer = { pricePaise: 9900, freeEnabled: true }
    expect(
      resolveGiftNotePricing(
        { ...offer, freeUntil: '2026-12-04T12:00:00.000Z' },
        now,
      ),
    ).toMatchObject({ chargePaise: 0, freeUntil: '2026-12-04T12:00:00.000Z' })
    expect(
      resolveGiftNotePricing(
        { ...offer, freeUntil: '2026-12-04T11:59:59.000Z' },
        now,
      ),
    ).toMatchObject({ chargePaise: 9900, free: false, freeUntil: null })
    expect(
      calculateCartTotals(lines, { giftNote: true, giftNotePricePaise: 0 }),
    ).toMatchObject({ giftNotePaise: 0, totalPaise: 109800 })
  })

  it('charges shipping below the discounted free-shipping threshold', () => {
    expect(
      calculateCartTotals(
        [{ productId: '1', unitPricePaise: 49900, quantity: 1 }],
        {
          coupon: {
            valid: true,
            code: 'SAVE10',
            discountPaise: 1000,
            eligibleSubtotalPaise: 49900,
            lineDiscountsPaise: [1000],
          },
          shippingFeePaise: 9900,
          freeShippingThresholdPaise: 49900,
        },
      ),
    ).toMatchObject({
      shippingPaise: 9900,
      totalPaise: 58800,
    })
    expect(
      calculateCartTotals(
        [{ productId: '1', unitPricePaise: 49900, quantity: 1 }],
        { shippingFeePaise: 9900, freeShippingThresholdPaise: 49900 },
      ).shippingPaise,
    ).toBe(0)
  })

  it('calculates bundle savings and caps a fixed discount at the subtotal', () => {
    const components = [
      { unitPricePaise: 25000, quantity: 1 },
      { unitPricePaise: 12000, quantity: 2 },
    ]
    expect(
      calculateBundlePrice(components, { type: 'percent', value: 10 }),
    ).toEqual({
      subtotalPaise: 49000,
      discountPaise: 4900,
      bundlePricePaise: 44100,
      savingsPaise: 4900,
    })
    expect(
      calculateBundlePrice(components, {
        type: 'fixed',
        valuePaise: 60000,
      }).bundlePricePaise,
    ).toBe(0)
  })

  it('rejects invalid prices, quantities and discounts', () => {
    expect(() =>
      calculateCartTotals([
        { productId: '1', unitPricePaise: 1.5, quantity: 1 },
      ]),
    ).toThrow(TypeError)
    expect(() =>
      calculateBundlePrice([{ unitPricePaise: 100, quantity: 0 }], {
        type: 'percent',
        value: 10,
      }),
    ).toThrow(TypeError)
    expect(() =>
      calculateBundlePrice([{ unitPricePaise: 100, quantity: 1 }], {
        type: 'percent',
        value: 101,
      }),
    ).toThrow(TypeError)
    expect(() => getVariantPrice({ pricePaise: 100, active: false })).toThrow(
      /not available/,
    )
  })
})

describe('delivery eligibility', () => {
  const livePlant = {
    title: 'Golden pothos',
    shippingClass: 'live_plant_bengaluru' as const,
  }
  const candle = {
    title: 'Soy candle',
    shippingClass: 'candle_protective' as const,
  }

  it('allows PAN-India items for a valid PIN and live plants only on listed PINs', () => {
    expect(checkDeliveryEligibility('110001', [candle], false).ok).toBe(true)
    expect(
      checkDeliveryEligibility('560001', [livePlant, candle], true).ok,
    ).toBe(true)
    expect(
      checkDeliveryEligibility('110001', [livePlant, candle], false),
    ).toMatchObject({ ok: false, reason: 'live_plant_unavailable' })
  })

  it('rejects invalid PINs and empty carts', () => {
    expect(checkDeliveryEligibility('012345', [candle], false)).toMatchObject({
      ok: false,
      reason: 'invalid_pincode',
    })
    expect(checkDeliveryEligibility('110001', [], false)).toMatchObject({
      ok: false,
      reason: 'empty_cart',
    })
  })
})

describe('mock payment provider', () => {
  let provider: MockPaymentProvider

  beforeEach(() => {
    provider = new MockPaymentProvider()
  })

  it('does not reuse persisted provider order IDs after a restart', async () => {
    const first = await provider.createPayment({
      orderId: 'order-before-restart',
      amountPaise: 10000,
      idempotencyKey: 'checkout-before-restart',
    })
    const second = await new MockPaymentProvider().createPayment({
      orderId: 'order-after-restart',
      amountPaise: 10000,
      idempotencyKey: 'checkout-after-restart',
    })
    expect(second.providerOrderId).not.toBe(first.providerOrderId)
  })

  it('creates idempotent payments, verifies a completed payment and handles webhook retries', async () => {
    const input = {
      orderId: 'order-1',
      amountPaise: 120000,
      idempotencyKey: 'checkout-1',
    }
    const created = await provider.createPayment(input)
    expect(await provider.createPayment(input)).toEqual(created)

    provider.simulatePayment(created.providerOrderId, 'paid', 'payment-1')
    expect(
      await provider.verifyPayment({
        providerOrderId: created.providerOrderId,
        paymentId: 'payment-1',
      }),
    ).toMatchObject({ status: 'paid', orderId: 'order-1' })

    const webhook = {
      eventId: 'event-1',
      providerOrderId: created.providerOrderId,
      paymentId: 'payment-1',
      status: 'paid',
    }
    await expect(provider.handleWebhook(webhook)).resolves.toMatchObject({
      orderId: 'order-1',
      duplicate: false,
    })
    await expect(provider.handleWebhook(webhook)).resolves.toMatchObject({
      orderId: 'order-1',
      duplicate: true,
    })
  })

  it('supports bounded, idempotent refunds and prevents over-refunding', async () => {
    const created = await provider.createPayment({
      orderId: 'order-2',
      amountPaise: 10000,
      idempotencyKey: 'checkout-2',
    })
    provider.simulatePayment(created.providerOrderId, 'paid', 'payment-2')
    const refund = {
      providerOrderId: created.providerOrderId,
      amountPaise: 4000,
      idempotencyKey: 'refund-1',
    }
    expect(await provider.refund(refund)).toEqual(await provider.refund(refund))
    await expect(
      provider.refund({
        providerOrderId: created.providerOrderId,
        amountPaise: 7000,
        idempotencyKey: 'refund-2',
      }),
    ).rejects.toThrow(/exceeds/)
  })
})
