import { beforeEach, describe, expect, it, vi } from 'vitest'
import { beginCheckout } from '../src/app/(storefront)/checkout/actions'
import { CheckoutError } from '../src/commerce/checkout'

const mocks = vi.hoisted(() => ({
  cookies: vi.fn(),
  createCheckout: vi.fn(),
  getStore: vi.fn(),
}))

vi.mock('next/headers', () => ({ cookies: mocks.cookies }))
vi.mock('../src/storefront/catalog', () => ({ getStore: mocks.getStore }))
vi.mock('../src/commerce/checkout', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/commerce/checkout')>()),
  createCheckout: mocks.createCheckout,
}))

const address = {
  email: 'customer@example.test',
  recipient: 'Test customer',
  phone: '+919000000000',
  addressLine1: '1 Test Lane',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560001',
}

function submit(fields: Record<string, string>) {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.set(name, value)
  return beginCheckout({ message: '' }, form)
}

describe('checkout field validation', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.cookies.mockResolvedValue({ get: () => ({ value: 'test-cart' }) })
    mocks.getStore.mockResolvedValue({})
  })

  it('returns every missing required field without starting checkout', async () => {
    const result = await submit({})

    expect(Object.keys(result.fieldErrors ?? {})).toEqual(Object.keys(address))
    expect(mocks.cookies).not.toHaveBeenCalled()
    expect(mocks.createCheckout).not.toHaveBeenCalled()
  })

  it('reports invalid formats, whitespace-only names and oversize optional details', async () => {
    const result = await submit({
      ...address,
      email: 'invalid@',
      recipient: '  ',
      phone: '12345',
      addressLine2: 'a'.repeat(201),
      pincode: '060001',
    })

    expect(result.fieldErrors).toEqual({
      email: ['Enter a valid email address.'],
      recipient: ['Enter your full name.'],
      phone: ['Enter 10 to 15 digits, with an optional leading +.'],
      addressLine2: ['Use 200 characters or fewer.'],
      pincode: ['Enter a valid 6-digit Indian PIN code.'],
    })
    expect(mocks.createCheckout).not.toHaveBeenCalled()
  })

  it('passes valid trimmed details to checkout and reports unsupported delivery under PIN code', async () => {
    const message =
      'Live plant delivery is not currently available for this PIN code.'
    mocks.createCheckout.mockRejectedValue(
      new CheckoutError(message, 'delivery_unavailable'),
    )

    const result = await submit({
      ...address,
      recipient: ' Test customer ',
      pincode: ' 560001 ',
    })

    expect(mocks.createCheckout).toHaveBeenCalledWith({}, 'test-cart', address)
    expect(result.fieldErrors).toEqual({ pincode: [message] })
  })
})
