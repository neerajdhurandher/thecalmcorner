import type { GlobalConfig } from 'payload'
import { manageGlobals } from '../access/roles'
import { DEFAULT_GIFT_NOTE_PRICE_PAISE } from '../commerce/pricing'
import { paiseField } from '../fields/common'
import { writeAudit } from '../hooks/audit'

export const GiftNoteSettings: GlobalConfig = {
  slug: 'gift-note-settings',
  label: 'Gift Note',
  admin: {
    group: 'Sales',
    description:
      'Price and free-offer settings for the handwritten seed-paper gift note shown in the cart.',
  },
  access: { read: () => true, update: manageGlobals },
  fields: [
    paiseField('pricePaise', {
      label: 'Gift note price',
      required: true,
      defaultValue: DEFAULT_GIFT_NOTE_PRICE_PAISE,
      admin: {
        description:
          'Price in paise (₹1 = 100 paise); default 5000 for ₹50. Shown struck through while the note is free.',
      },
    }),
    {
      name: 'freeEnabled',
      label: 'Offer the gift note for free',
      type: 'checkbox',
      defaultValue: false,
    },
    {
      name: 'freeUntil',
      label: 'Free until',
      type: 'date',
      admin: {
        condition: (_, siblingData) => Boolean(siblingData?.freeEnabled),
        date: { pickerAppearance: 'dayAndTime' },
        description:
          'The note is free up to this date and time. Leave empty to keep it free until the option is switched off.',
      },
    },
  ],
  hooks: {
    afterChange: [
      async ({ doc, req }) => {
        await writeAudit(req, 'update', 'gift-note-settings', doc.id)
        return doc
      },
    ],
  },
}
