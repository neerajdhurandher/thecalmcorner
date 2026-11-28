'use server'

import { checkDelivery, getProduct } from '../../../storefront/catalog'

export async function checkProductDelivery(
  _previous: { message: string; ok: boolean },
  formData: FormData,
) {
  const slug = formData.get('product')
  const pincode = formData.get('pincode')
  if (typeof slug !== 'string' || typeof pincode !== 'string') {
    return { ok: false, message: 'Enter a valid product and PIN code.' }
  }
  const product = await getProduct(slug)
  if (!product)
    return { ok: false, message: 'This product is no longer available.' }
  return checkDelivery(pincode.trim(), product.shippingClass)
}
