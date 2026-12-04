import { formatPrice } from '../../storefront/utils'

export function WaivablePrice({
  chargePaise,
  regularPaise,
  as: Tag = 'dd',
}: {
  chargePaise: number
  regularPaise: number
  as?: 'dd' | 'span'
}) {
  return (
    <Tag className="shipping-value">
      {chargePaise ? (
        formatPrice(chargePaise)
      ) : (
        <>
          {regularPaise > 0 && <del>{formatPrice(regularPaise)}</del>}
          <span>Free</span>
        </>
      )}
    </Tag>
  )
}

export function ShippingValue({
  shippingPaise,
  shippingFeePaise,
}: {
  shippingPaise: number
  shippingFeePaise: number
}) {
  return (
    <WaivablePrice
      chargePaise={shippingPaise}
      regularPaise={shippingFeePaise}
    />
  )
}
