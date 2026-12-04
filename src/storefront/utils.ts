import type { Media, Product, Variant } from '../payload-types'
import type { CatalogFilters } from '../search/products'
import { LIGHT_LEVELS, PRODUCT_TYPES } from '../catalog/rules'

export const formatPrice = (paise: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100)

export function productImage(product: Product): Media | null {
  const image = product.images?.[0]?.image
  return image && typeof image === 'object' && image.url ? image : null
}

export const label = (value: string) => value.replace(/_/g, ' ')

export const collectionLabel: Record<Product['type'], string> = {
  live_plant: 'The Green Edit',
  artificial_plant: 'Artificial Botanicals',
  candle: 'The Glow Edit',
  bundle: 'The Calm Duo',
}

export function variantDescription(
  variant: Pick<Variant, 'size' | 'finish' | 'scent' | 'sku'>,
) {
  return (
    [variant.size, variant.finish, variant.scent].filter(Boolean).join(' · ') ||
    variant.sku
  )
}

type SearchParams = Record<string, string | string[] | undefined>

export function parseCatalogFilters(params: SearchParams): CatalogFilters {
  const first = (name: string) => {
    const value = params[name]
    return Array.isArray(value) ? value[0] : value
  }
  const list = (name: string) => {
    const value = params[name]
    return (Array.isArray(value) ? value : value ? [value] : []).slice(0, 10)
  }
  const number = (name: string) => {
    const value = first(name)
    if (!value || !/^\d{1,9}$/.test(value)) return undefined
    const result = Number(value)
    return Number.isSafeInteger(result) ? result : undefined
  }
  const type = first('type')
  const sort = first('sort')
  const fulfilment = first('fulfilment')
  const minPrice = number('minPrice')
  const maxPrice = number('maxPrice')
  return {
    q: first('q')?.slice(0, 100),
    type: PRODUCT_TYPES.find((item) => item === type),
    fulfilment:
      fulfilment === 'bengaluru_same_day' || fulfilment === 'pan_india'
        ? fulfilment
        : undefined,
    light: list('light').filter((item) =>
      LIGHT_LEVELS.some((value) => value === item),
    ),
    petSafe: first('petSafe') === 'true' ? true : undefined,
    aroma: list('aroma').map((item) => item.slice(0, 100)),
    finish: list('finish').map((item) => item.slice(0, 100)),
    minPricePaise: minPrice != null ? minPrice * 100 : undefined,
    maxPricePaise: maxPrice != null ? maxPrice * 100 : undefined,
    sort:
      sort === 'price_asc' ||
      sort === 'price_desc' ||
      sort === 'relevance' ||
      sort === 'newest'
        ? sort
        : undefined,
    page: Math.min(number('page') || 1, 1000),
    limit: 12,
  }
}
