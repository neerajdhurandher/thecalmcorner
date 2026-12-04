import type { CollectionConfig } from 'payload'
import { integerField } from '../fields/common'

const noAccess = () => false

export const Carts: CollectionConfig = {
  slug: 'carts',
  admin: { hidden: true },
  access: {
    admin: noAccess,
    create: noAccess,
    read: noAccess,
    update: noAccess,
    delete: noAccess,
  },
  fields: [
    {
      name: 'sessionTokenHash',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { hidden: true },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'active',
      index: true,
      options: ['active', 'pending_payment', 'completed', 'expired'],
    },
    { name: 'expiresAt', type: 'date', required: true, index: true },
    { name: 'pincode', type: 'text' },
    { name: 'couponCode', type: 'text' },
    { name: 'giftEnabled', type: 'checkbox', defaultValue: false },
    { name: 'giftRecipient', type: 'text', maxLength: 100 },
    { name: 'giftMessage', type: 'textarea', maxLength: 200 },
    {
      name: 'items',
      type: 'array',
      fields: [
        {
          name: 'variant',
          type: 'relationship',
          relationTo: 'variants',
          required: true,
        },
        integerField('quantity', { required: true, min: 1, max: 20 }),
      ],
    },
  ],
}
