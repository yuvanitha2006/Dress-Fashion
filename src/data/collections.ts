import type { CollectionSlug } from './products'

export type CollectionInfo = {
  slug: CollectionSlug
  title: string
  subtitle: string
  description: string
  image: string
}

export const collections: Record<CollectionSlug, CollectionInfo> = {
  'full-sleeve': {
    slug: 'full-sleeve',
    title: 'Full Sleeve',
    subtitle: 'The considered layer',
    description: 'Easy layers, considered fits and everyday pieces made to move with you.',
    image: '/images/full-sleeve-editorial.png',
  },
  'half-sleeve': {
    slug: 'half-sleeve',
    title: 'Half Sleeve',
    subtitle: 'The off-duty edit',
    description: 'Soft cotton, relaxed shapes and a lighter way to get dressed.',
    image: '/images/half-sleeve-editorial.png',
  },
}
