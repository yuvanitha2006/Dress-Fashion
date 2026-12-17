import type { ApiProduct } from '../lib/api'

export type CollectionSlug = 'full-sleeve' | 'half-sleeve'
export type ProductColor = { name: string; hex: string }
export type ProductVariant = { id: string; sku: string; size: string; colour: string; price: number; original_price: number | null; stock_quantity: number }

export type Product = {
  id: string
  slug: string
  collection: CollectionSlug | null
  name: string
  category: string
  description: string
  price: number
  originalPrice: number | null
  tag?: string
  image: string
  gallery: string[]
  sizes: string[]
  colors: ProductColor[]
  variants: ProductVariant[]
  stock: number
  popularity: number
}

const colorSwatches: Record<string, string> = {
  black: '#272725', charcoal: '#484944', grey: '#85847f', gray: '#85847f', white: '#f1efe9',
  ecru: '#ded8ca', stone: '#aaa293', olive: '#68694f', navy: '#353e4a', blue: '#4b657b',
  brown: '#725746', rust: '#ad624d', red: '#a94c42', green: '#66745f', cream: '#e8dfcb',
}

export function toStoreProduct(product: ApiProduct): Product {
  const variants = product.variants.filter(variant => variant.is_active).map(variant => ({ ...variant, price: Number(variant.price) }))
  const gallery = [...product.images].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.position - b.position).map(image => image.image_url)
  const colours = [...new Set(variants.map(variant => variant.colour))]
  const collection = product.collection_slug === 'full-sleeve' || product.collection_slug === 'half-sleeve' ? product.collection_slug : null
  return {
    id: product.id,
    slug: product.slug,
    collection,
    name: product.name,
    category: product.category.name,
    description: product.description,
    price: variants.length ? Math.min(...variants.map(variant => variant.price)) : 0,
    originalPrice: variants.length ? (variants.find(variant => variant.price === Math.min(...variants.map(item => item.price)))?.original_price ?? null) : null,
    ...(product.is_new_arrival ? { tag: 'NEW ARRIVAL' } : product.is_best_seller ? { tag: 'BESTSELLER' } : product.is_featured ? { tag: 'FEATURED' } : {}),
    image: gallery[0] ?? '',
    gallery,
    sizes: [...new Set(variants.filter(variant => variant.stock_quantity > 0).map(variant => variant.size))],
    colors: colours.map(name => ({ name, hex: colorSwatches[name.toLowerCase()] ?? '#aaa69a' })),
    variants,
    stock: variants.reduce((sum, variant) => sum + variant.stock_quantity, 0),
    popularity: product.popularity,
  }
}

export const sizeGuide = {
  columns: ['SIZE', 'CHEST', 'SHOULDER', 'LENGTH'],
  rows: [['S', '36–38', '16.5', '27'], ['M', '38–40', '17.5', '28'], ['L', '40–42', '18.5', '29'], ['XL', '42–44', '19.5', '30'], ['XXL', '44–46', '20.5', '31']],
}
