import { describe, expect, it } from 'vitest'
import { formatPrice, parseCatalogFilters } from '../src/storefront/utils'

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
