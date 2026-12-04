import { getPayload } from 'payload'
import { cache } from 'react'
import { checkDeliveryEligibility } from '../commerce/delivery-rules'
import config from '../payload.config'
import type { Product } from '../payload-types'
import { findProducts, type CatalogFilters } from '../search/products'

export const getStore = cache(async () => getPayload({ config }))

export const getProduct = cache(async (slug: string) => {
  const payload = await getStore()
  const { docs } = await payload.find({
    collection: 'products',
    where: {
      and: [{ slug: { equals: slug } }, { status: { equals: 'published' } }],
    },
    limit: 1,
    depth: 2,
    overrideAccess: false,
  })
  return docs[0] ?? null
})

export async function getVariants(productId: number) {
  const payload = await getStore()
  const { docs } = await payload.find({
    collection: 'variants',
    where: {
      and: [{ product: { equals: productId } }, { active: { equals: true } }],
    },
    pagination: false,
    depth: 0,
    overrideAccess: false,
  })
  return docs
}

export const getCollection = cache(async (slug: string) => {
  const payload = await getStore()
  const { docs } = await payload.find({
    collection: 'product-collections',
    where: {
      and: [{ slug: { equals: slug } }, { status: { equals: 'published' } }],
    },
    limit: 1,
    depth: 1,
    overrideAccess: false,
  })
  return docs[0] ?? null
})

export const getPage = cache(async (slug: string) => {
  const payload = await getStore()
  const { docs } = await payload.find({
    collection: 'pages',
    where: {
      and: [{ slug: { equals: slug } }, { status: { equals: 'published' } }],
    },
    limit: 1,
    depth: 1,
    overrideAccess: false,
  })
  return docs[0] ?? null
})

export const getJournalPost = cache(async (slug: string) => {
  const payload = await getStore()
  const { docs } = await payload.find({
    collection: 'journal-posts',
    where: {
      and: [{ slug: { equals: slug } }, { status: { equals: 'published' } }],
    },
    limit: 1,
    depth: 1,
    overrideAccess: false,
  })
  return docs[0] ?? null
})

export const getCareGuide = cache(async (slug: string) => {
  const payload = await getStore()
  const { docs } = await payload.find({
    collection: 'care-guides',
    where: {
      and: [{ slug: { equals: slug } }, { status: { equals: 'published' } }],
    },
    limit: 1,
    depth: 1,
    overrideAccess: false,
  })
  return docs[0] ?? null
})

export async function getProducts(filters: CatalogFilters = {}) {
  return findProducts(await getStore(), filters)
}

export async function checkDelivery(
  pincode: string,
  shippingClass: Product['shippingClass'],
) {
  const items = [{ title: 'Product', shippingClass }]
  const initialCheck = checkDeliveryEligibility(pincode, items, false)
  if (!initialCheck.ok && initialCheck.reason !== 'live_plant_unavailable') {
    return initialCheck
  }
  if (shippingClass !== 'live_plant_bengaluru') {
    return checkDeliveryEligibility(pincode, items, false)
  }
  const payload = await getStore()
  const { docs } = await payload.find({
    collection: 'serviceable-pincodes',
    where: {
      and: [{ pincode: { equals: pincode } }, { enabled: { equals: true } }],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const eligibility = checkDeliveryEligibility(pincode, items, Boolean(docs[0]))
  if (!eligibility.ok) return eligibility
  const { etaMinDays, etaMaxDays } = docs[0]
  const eta =
    etaMinDays === 0 && etaMaxDays === 1
      ? 'Same-day or next-day delivery.'
      : etaMinDays != null && etaMaxDays != null
        ? `Estimated delivery: ${etaMinDays}–${etaMaxDays} days.`
        : 'Delivery is available.'
  return { ok: true, message: eta }
}
