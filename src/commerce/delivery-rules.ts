import { PINCODE_PATTERN, type ShippingClass } from '../catalog/rules'

export type DeliveryItem = {
  title: string
  shippingClass: ShippingClass
}

export type DeliveryResult =
  | { ok: true; message: string }
  | {
      ok: false
      reason: 'invalid_pincode' | 'empty_cart' | 'live_plant_unavailable'
      message: string
    }

export function checkDeliveryEligibility(
  pincode: string,
  items: readonly DeliveryItem[],
  livePlantPincodeEnabled: boolean,
): DeliveryResult {
  if (!PINCODE_PATTERN.test(pincode)) {
    return {
      ok: false,
      reason: 'invalid_pincode',
      message: 'Enter a valid 6-digit Indian PIN code.',
    }
  }
  if (items.length === 0) {
    return {
      ok: false,
      reason: 'empty_cart',
      message: 'Add an item to your bag before checking delivery.',
    }
  }
  if (
    items.some((item) => item.shippingClass === 'live_plant_bengaluru') &&
    !livePlantPincodeEnabled
  ) {
    return {
      ok: false,
      reason: 'live_plant_unavailable',
      message:
        'Live plant delivery is not currently available for this PIN code.',
    }
  }
  return {
    ok: true,
    message: items.some((item) => item.shippingClass === 'live_plant_bengaluru')
      ? 'Live plant delivery is available for this PIN code.'
      : 'This order is eligible for PAN-India delivery.',
  }
}
