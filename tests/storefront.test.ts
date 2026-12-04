import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { QuantityForm } from '../src/components/storefront/CartControls'
import { ProductCard } from '../src/components/storefront/ProductCard'
import type { Product } from '../src/payload-types'
import { formatPrice, parseCatalogFilters } from '../src/storefront/utils'

vi.mock('../src/commerce/cart/actions', () => ({
  applyCartCoupon: vi.fn(),
  updateCartGift: vi.fn(),
  updateCartQuantity: vi.fn(),
}))

describe('cart quantity controls', () => {
  it.each([
    { quantity: 1, disabledLabel: 'Decrease', next: 2 },
    { quantity: 20, disabledLabel: 'Increase', next: 19 },
  ])(
    'does not allow stepping outside the limit at $quantity',
    ({ quantity, disabledLabel, next }) => {
      const markup = renderToStaticMarkup(
        createElement(QuantityForm, {
          variantId: 7,
          quantity,
          productTitle: 'Calm Fern',
        }),
      )
      const buttons = markup.match(/<button\b[^>]+>/g) ?? []
      const disabled = buttons.filter((button) =>
        button.includes('disabled=""'),
      )
      expect(disabled).toHaveLength(1)
      expect(disabled[0]).toContain(
        `aria-label="${disabledLabel} quantity for Calm Fern"`,
      )
      const enabled = buttons.find((button) => !button.includes('disabled=""'))
      expect(enabled).toContain('name="quantity"')
      expect(enabled).toContain(`value="${next}"`)
    },
  )
})

describe('storefront catalog inputs', () => {
  it('converts displayed rupee filters to paise and retains valid facets', () => {
    expect(
      parseCatalogFilters({
        type: 'live_plant',
        minPrice: '499',
        maxPrice: '1000',
        light: ['low_light', 'invalid'],
        petSafe: 'true',
        sort: 'price_asc',
        page: '2',
      }),
    ).toMatchObject({
      type: 'live_plant',
      minPricePaise: 49900,
      maxPricePaise: 100000,
      light: ['low_light'],
      petSafe: true,
      sort: 'price_asc',
      page: 2,
    })
  })

  it('ignores malformed inputs and caps page numbers', () => {
    expect(
      parseCatalogFilters({ type: 'other', minPrice: '-1', page: '9999' }),
    ).toMatchObject({
      type: undefined,
      minPricePaise: undefined,
      page: 1000,
    })
    expect(formatPrice(49950)).toBe('₹499.50')
  })
})

describe('featured product view link', () => {
  const product: Product = {
    id: 1,
    title: 'Calm Fern',
    slug: 'calm-fern',
    type: 'live_plant',
    status: 'published',
    shippingClass: 'live_plant_bengaluru',
    minPricePaise: 45000,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }

  it('links to the product after its price', () => {
    const markup = renderToStaticMarkup(
      createElement(ProductCard, { product, showViewButton: true }),
    )
    const viewLink = markup.match(/<a\b[^>]*>View<\/a>/)?.[0] ?? ''

    expect(viewLink).toContain('href="/products/calm-fern"')
    expect(viewLink).toContain('aria-label="View Calm Fern details"')
    expect(markup).toContain('₹450')
    expect(markup.indexOf('₹450')).toBeLessThan(markup.indexOf(viewLink))
  })

  it('keeps the view link available when there is no price', () => {
    const markup = renderToStaticMarkup(
      createElement(ProductCard, {
        product: { ...product, minPricePaise: null },
        showViewButton: true,
      }),
    )

    expect(markup).toContain('aria-label="View Calm Fern details"')
    expect(markup).not.toContain('class="price"')
  })

  it('does not add the button to other product cards', () => {
    const markup = renderToStaticMarkup(createElement(ProductCard, { product }))

    expect(markup).not.toContain('class="button product-card-view"')
    expect(markup).toContain('₹450')
  })
})
