// Public paths for site images in public/images/. Originals live in assets/images/.
// Product photos are managed in Payload Media, not here.
export const siteImages = {
  brand: {
    logo: '/images/brand/logo.png',
  },
  home: {
    collections: {
      greenEdit: '/images/home/collection-green-edit.webp',
      glowEdit: '/images/home/collection-glow-edit.webp',
      artificialBotanicals:
        '/images/home/collection-artificial-botanicals.webp',
      calmDuo: '/images/home/collection-calm-duo.webp',
    },
    philosophyBanner: '/images/home/philosophy-banner.webp',
  },
} as const
