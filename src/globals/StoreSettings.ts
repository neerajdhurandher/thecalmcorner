import type { GlobalConfig } from 'payload'
import { manageGlobals } from '../access/roles'
import { paiseField } from '../fields/common'
import { writeAudit } from '../hooks/audit'

export const StoreSettings: GlobalConfig = {
  slug: 'store-settings',
  access: { read: () => true, update: manageGlobals },
  fields: [
    {
      name: 'storeName',
      type: 'text',
      required: true,
      defaultValue: 'The Calm Corner',
    },
    { name: 'announcement', type: 'text' },
    paiseField('shippingFeePaise', {
      required: true,
      defaultValue: 9900,
      admin: {
        description:
          'Flat shipping fee in paise (default ₹99); waived at or above the free-shipping threshold.',
      },
    }),
    paiseField('freeShippingThresholdPaise', {
      required: true,
      defaultValue: 49900,
      admin: {
        description:
          'Cart subtotal in paise that qualifies for free shipping (default ₹499).',
      },
    }),
  ],
  hooks: {
    afterChange: [
      async ({ doc, req }) => {
        await writeAudit(req, 'update', 'store-settings', doc.id)
        return doc
      },
    ],
  },
}
