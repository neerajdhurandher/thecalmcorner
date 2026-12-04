import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProductOptions } from '../src/components/storefront/ProductOptions'

const state = vi.hoisted(() => ({
  pincode: '560001',
  delivery: {
    ok: true,
    message: 'Same-day or next-day delivery.',
    pincode: '560001',
  },
  pending: false,
}))

vi.mock('../src/app/(storefront)/products/actions', () => ({
  checkProductDelivery: vi.fn(),
}))

vi.mock('react', async (importOriginal) => {
  const react = await importOriginal<typeof import('react')>()
  return {
    ...react,
    useActionState: () => [state.delivery, () => {}, state.pending],
    useState: (initial: unknown) =>
      react.useState(typeof initial === 'string' ? state.pincode : initial),
  }
})

const render = () =>
  renderToStaticMarkup(
    createElement(ProductOptions, { slug: 'golden-pothos', variants: [] }),
  )

describe('product PIN delivery feedback', () => {
  beforeEach(() => {
    state.pincode = '560001'
    state.delivery = {
      ok: true,
      message: 'Same-day or next-day delivery.',
      pincode: '560001',
    }
    state.pending = false
  })

  it('shows a success border, check icon and positive delivery message', () => {
    const markup = render()
    expect(markup).toContain('data-state="success"')
    expect(markup).toContain('m8 12 3 3 5-6')
    expect(markup).toContain('Good news! We deliver to your PIN code.')
    expect(markup).toContain('Same-day or next-day delivery.')
    expect(markup).toContain('aria-describedby="delivery-message"')
    expect(markup).not.toContain('aria-invalid="true"')
  })

  it('shows an error border, cross icon and unavailable message', () => {
    state.delivery = {
      ok: false,
      message:
        'Live plant delivery is not currently available for this PIN code.',
      pincode: '560001',
    }
    const markup = render()
    expect(markup).toContain('data-state="error"')
    expect(markup).toContain('m9 9 6 6m0-6-6 6')
    expect(markup).toContain('Sorry, delivery is unavailable.')
    expect(markup).toContain(state.delivery.message)
    expect(markup).toContain('aria-invalid="true"')
  })

  it.each(['edited', 'pending', 'unchecked'])(
    'hides stale feedback when the field is %s',
    (scenario) => {
      if (scenario === 'edited') state.pincode = '110001'
      if (scenario === 'pending') state.pending = true
      if (scenario === 'unchecked') state.delivery.message = ''
      const markup = render()
      expect(markup).not.toContain('data-state=')
      expect(markup).not.toContain('class="delivery-indicator"')
      expect(markup).not.toContain('Good news!')
      expect(markup).toContain('role="status"')
    },
  )
})
