export type User = {
  id: string
  full_name: string
  email: string
  mobile: string
  role: 'customer' | 'admin'
  is_active: boolean
}

export type Address = {
  id: string
  label: string
  full_name: string
  mobile: string
  house_number: string
  street: string
  area: string
  city: string
  state: string
  pin_code: string
  delivery_instructions: string | null
  is_default: boolean
}

export type Order = {
  id: string
  order_number: string
  status: string
  subtotal: number
  delivery_charge: number
  discount_amount: number
  total: number
  created_at: string
  items: { id: string; product_name: string; variant_sku: string | null; size: string | null; colour: string | null; quantity: number; unit_price: number }[]
}

export type Category = {
  id: string
  parent_id: string | null
  name: string
  slug: string
  description: string | null
  is_active: boolean
}

export type ApiVariant = {
  id: string
  sku: string
  size: string
  colour: string
  price: number
  original_price: number | null
  stock_quantity: number
  is_active: boolean
}

export type ApiImage = {
  id: string
  variant_id: string | null
  image_url: string
  alt_text: string | null
  position: number
  is_primary: boolean
}

export type ApiProduct = {
  id: string
  category_id: string
  category: Category
  collection_slug: string | null
  name: string
  slug: string
  description: string
  is_active: boolean
  is_featured: boolean
  is_new_arrival: boolean
  is_best_seller: boolean
  popularity: number
  variants: ApiVariant[]
  images: ApiImage[]
}

export type ProductPage = {
  items: ApiProduct[]
  pagination: { page: number; page_size: number; total: number; pages: number }
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message)
    this.name = 'ApiError'
  }
}

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8001/api/v1').replace(/\/$/, '')
let accessToken: string | null = null
let refreshPromise: Promise<User> | null = null

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new ApiError(`The server returned an invalid ${field}.`, 502, 'invalid_response')
  return value
}

function parseUser(value: unknown): User {
  if (!isRecord(value) || (value.role !== 'customer' && value.role !== 'admin') || typeof value.is_active !== 'boolean') {
    throw new ApiError('The server returned an invalid customer profile.', 502, 'invalid_response')
  }
  return {
    id: requiredString(value.id, 'user id'),
    full_name: requiredString(value.full_name, 'user name'),
    email: requiredString(value.email, 'email'),
    mobile: requiredString(value.mobile, 'mobile number'),
    role: value.role,
    is_active: value.is_active,
  }
}

function parseCategory(value: unknown): Category {
  if (!isRecord(value) || typeof value.is_active !== 'boolean') throw new ApiError('The server returned an invalid category.', 502, 'invalid_response')
  return {
    id: requiredString(value.id, 'category id'),
    parent_id: value.parent_id == null ? null : requiredString(value.parent_id, 'category parent id'),
    name: requiredString(value.name, 'category name'),
    slug: requiredString(value.slug, 'category slug'),
    description: value.description == null ? null : requiredString(value.description, 'category description'),
    is_active: value.is_active,
  }
}

function parseVariant(value: unknown): ApiVariant {
  if (!isRecord(value) || typeof value.price !== 'number' && typeof value.price !== 'string' || typeof value.stock_quantity !== 'number' || typeof value.is_active !== 'boolean') {
    throw new ApiError('The server returned an invalid product variant.', 502, 'invalid_response')
  }
  return {
    id: requiredString(value.id, 'variant id'), sku: requiredString(value.sku, 'SKU'),
    size: requiredString(value.size, 'size'), colour: requiredString(value.colour, 'colour'),
    price: Number(value.price), original_price: value.original_price == null ? null : Number(value.original_price),
    stock_quantity: value.stock_quantity, is_active: value.is_active,
  }
}

function parseImage(value: unknown): ApiImage {
  if (!isRecord(value) || typeof value.position !== 'number' || typeof value.is_primary !== 'boolean') throw new ApiError('The server returned an invalid product image.', 502, 'invalid_response')
  return {
    id: requiredString(value.id, 'image id'), variant_id: value.variant_id == null ? null : requiredString(value.variant_id, 'image variant id'),
    image_url: requiredString(value.image_url, 'image URL'), alt_text: value.alt_text == null ? null : requiredString(value.alt_text, 'image alt text'),
    position: value.position, is_primary: value.is_primary,
  }
}

function parseProduct(value: unknown): ApiProduct {
  if (!isRecord(value) || !Array.isArray(value.variants) || !Array.isArray(value.images) || typeof value.is_active !== 'boolean' || typeof value.is_featured !== 'boolean' || typeof value.is_new_arrival !== 'boolean' || typeof value.is_best_seller !== 'boolean' || typeof value.popularity !== 'number') {
    throw new ApiError('The server returned an invalid product.', 502, 'invalid_response')
  }
  return {
    id: requiredString(value.id, 'product id'), category_id: requiredString(value.category_id, 'product category id'),
    category: parseCategory(value.category), collection_slug: value.collection_slug == null ? null : requiredString(value.collection_slug, 'collection slug'),
    name: requiredString(value.name, 'product name'), slug: requiredString(value.slug, 'product slug'),
    description: requiredString(value.description, 'product description'), is_active: value.is_active,
    is_featured: value.is_featured, is_new_arrival: value.is_new_arrival, is_best_seller: value.is_best_seller,
    popularity: value.popularity, variants: value.variants.map(parseVariant), images: value.images.map(parseImage),
  }
}

function parseAddress(value: unknown): Address {
  if (!isRecord(value) || typeof value.is_default !== 'boolean') throw new ApiError('The server returned an invalid address.', 502, 'invalid_response')
  const fields = ['id', 'label', 'full_name', 'mobile', 'house_number', 'street', 'area', 'city', 'state', 'pin_code'] as const
  const parsed = Object.fromEntries(fields.map(field => [field, requiredString(value[field], field)])) as Pick<Address, typeof fields[number]>
  return { ...parsed, delivery_instructions: value.delivery_instructions == null ? null : requiredString(value.delivery_instructions, 'delivery instructions'), is_default: value.is_default }
}

function parseOrder(value: unknown): Order {
  if (!isRecord(value) || !Array.isArray(value.items)) throw new ApiError('The server returned an invalid order.', 502, 'invalid_response')
  const amount = (field: string) => {
    const raw = value[field]
    if (typeof raw !== 'number' && typeof raw !== 'string') throw new ApiError('The server returned an invalid order amount.', 502, 'invalid_response')
    return Number(raw)
  }
  return {
    id: requiredString(value.id, 'order id'), order_number: requiredString(value.order_number, 'order number'),
    status: requiredString(value.status, 'order status'), subtotal: amount('subtotal'), delivery_charge: amount('delivery_charge'),
    discount_amount: amount('discount_amount'), total: amount('total'), created_at: requiredString(value.created_at, 'order date'),
    items: value.items.map(item => {
      if (!isRecord(item) || typeof item.quantity !== 'number') throw new ApiError('The server returned invalid order items.', 502, 'invalid_response')
      const raw = item.unit_price
      if (typeof raw !== 'number' && typeof raw !== 'string') throw new ApiError('The server returned an invalid order price.', 502, 'invalid_response')
      return {
        id: requiredString(item.id, 'order item id'), product_name: requiredString(item.product_name, 'order item name'),
        variant_sku: item.variant_sku == null ? null : requiredString(item.variant_sku, 'SKU'),
        size: item.size == null ? null : requiredString(item.size, 'size'), colour: item.colour == null ? null : requiredString(item.colour, 'colour'),
        quantity: item.quantity, unit_price: Number(raw),
      }
    }),
  }
}

async function rawRequest(path: string, init: RequestInit = {}, token: string | null = accessToken): Promise<unknown> {
  const headers = new Headers(init.headers)
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  headers.set('Accept', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  let response: Response
  try {
    response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers, credentials: 'include' })
  } catch {
    throw new ApiError('Stillform could not reach the service. Check that the API is running and try again.', 0, 'service_unavailable')
  }
  const body: unknown = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const error = isRecord(body) && isRecord(body.error) ? body.error : null
    const message = error && typeof error.message === 'string' ? error.message : response.status >= 500
      ? 'The service could not complete that request. Please try again.'
      : 'That request could not be completed. Please check your details and try again.'
    throw new ApiError(message, response.status, error && typeof error.code === 'string' ? error.code : undefined)
  }
  return body
}

function parseAuthResponse(value: unknown): { access_token: string; user: User } {
  if (!isRecord(value)) throw new ApiError('The server returned an invalid sign-in response.', 502, 'invalid_response')
  const token = requiredString(value.access_token, 'access token')
  accessToken = token
  return { access_token: token, user: parseUser(value.user) }
}

async function refreshAccessToken(): Promise<User> {
  if (refreshPromise) return refreshPromise
  refreshPromise = (async () => {
    const result = parseAuthResponse(await rawRequest('/auth/refresh', { method: 'POST', headers: { 'X-Storefront-Request': 'refresh-v1' } }, null))
    return result.user
  })()
  try {
    return await refreshPromise
  } catch (error) {
    accessToken = null
    window.dispatchEvent(new CustomEvent('stillform:auth-expired'))
    throw error
  } finally {
    refreshPromise = null
  }
}

async function request(path: string, init: RequestInit = {}): Promise<unknown> {
  try {
    return await rawRequest(path, init)
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || !accessToken || path === '/auth/refresh' || path.startsWith('/auth/login') || path.startsWith('/auth/register')) throw error
    await refreshAccessToken()
    return rawRequest(path, init)
  }
}

export const authApi = {
  async login(identifier: string, password: string, remember: boolean): Promise<User> {
    const result = parseAuthResponse(await rawRequest('/auth/login', { method: 'POST', body: JSON.stringify({ identifier, password, remember }) }, null))
    return result.user
  },
  async register(payload: { full_name: string; email: string; mobile: string; password: string }): Promise<User> {
    const result = parseAuthResponse(await rawRequest('/auth/register', { method: 'POST', body: JSON.stringify(payload) }, null))
    return result.user
  },
  async restore(): Promise<User> {
    const user = await refreshAccessToken()
    return parseUser(await request('/auth/me')) || user
  },
  async logout(): Promise<void> {
    await request('/auth/logout', { method: 'POST' })
    accessToken = null
  },
  clearAccessToken() { accessToken = null },
  async requestReset(identifier: string): Promise<void> {
    await rawRequest('/auth/password/reset-request', { method: 'POST', body: JSON.stringify({ identifier }) }, null)
  },
  async resetPassword(token: string, newPassword: string): Promise<void> {
    await rawRequest('/auth/password/reset', { method: 'POST', body: JSON.stringify({ token, new_password: newPassword }) }, null)
  },
}

export const customerApi = {
  async getProfile(): Promise<User> { return parseUser(await request('/users/me')) },
  async updateProfile(payload: Pick<User, 'full_name' | 'email' | 'mobile'>): Promise<User> {
    return parseUser(await request('/users/me', { method: 'PATCH', body: JSON.stringify(payload) }))
  },
  async listAddresses(): Promise<Address[]> {
    const value = await request('/addresses')
    if (!Array.isArray(value)) throw new ApiError('The server returned invalid saved addresses.', 502, 'invalid_response')
    return value.map(parseAddress)
  },
  async createAddress(payload: Omit<Address, 'id'>): Promise<Address> {
    return parseAddress(await request('/addresses', { method: 'POST', body: JSON.stringify(payload) }))
  },
  async updateAddress(id: string, payload: Partial<Omit<Address, 'id'>>): Promise<Address> {
    return parseAddress(await request(`/addresses/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }))
  },
  async deleteAddress(id: string): Promise<void> {
    await request(`/addresses/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },
  async listOrders(): Promise<Order[]> {
    const value = await request('/orders/me')
    if (!Array.isArray(value)) throw new ApiError('The server returned invalid orders.', 502, 'invalid_response')
    return value.map(parseOrder)
  },
}

export type ProductQuery = {
  collection?: string
  category?: string
  size?: string
  colour?: string
  min_price?: number
  max_price?: number
  sort?: 'newest' | 'popular' | 'price_asc' | 'price_desc'
  tag?: 'new_arrival' | 'best_seller' | 'featured'
  page?: number
  page_size?: number
}

export const catalogApi = {
  async listCategories(): Promise<Category[]> {
    const value = await request('/categories')
    if (!Array.isArray(value)) throw new ApiError('The server returned invalid categories.', 502, 'invalid_response')
    return value.map(parseCategory)
  },
  async listProducts(query: ProductQuery = {}): Promise<ProductPage> {
    const params = new URLSearchParams()
    Object.entries(query).forEach(([key, value]) => { if (value !== undefined && value !== '') params.set(key, String(value)) })
    const value = await request(`/products${params.size ? `?${params.toString()}` : ''}`)
    if (!isRecord(value) || !Array.isArray(value.items) || !isRecord(value.pagination)) throw new ApiError('The server returned an invalid product list.', 502, 'invalid_response')
    const page = value.pagination
    if (typeof page.page !== 'number' || typeof page.page_size !== 'number' || typeof page.total !== 'number' || typeof page.pages !== 'number') throw new ApiError('The server returned invalid pagination data.', 502, 'invalid_response')
    return { items: value.items.map(parseProduct), pagination: { page: page.page, page_size: page.page_size, total: page.total, pages: page.pages } }
  },
  async getProduct(slug: string): Promise<ApiProduct> { return parseProduct(await request(`/products/${encodeURIComponent(slug)}`)) },
}

export type ShoppingLine = { id: string; variant_id: string; product_id: string; name: string; slug: string; image_url: string | null; size: string; colour: string; quantity: number; price: number; original_price: number | null; stock_quantity: number; is_available: boolean; unavailable_reason: string | null }
export type ShoppingCart = { items: ShoppingLine[]; subtotal: number; savings: number; total: number; item_count: number }
export type WishlistProduct = { id: string; product_id: string; name: string; slug: string; image_url: string | null; is_available: boolean; variants: ApiVariant[] }

function parseShoppingLine(value: unknown): ShoppingLine {
  if (!isRecord(value) || typeof value.quantity !== 'number' || typeof value.stock_quantity !== 'number' || typeof value.is_available !== 'boolean') throw new ApiError('The server returned invalid cart data.', 502, 'invalid_response')
  const amount = (field: string): number => { const raw = value[field]; if (typeof raw !== 'number' && typeof raw !== 'string') throw new ApiError('The server returned invalid cart pricing.', 502, 'invalid_response'); return Number(raw) }
  return { id: requiredString(value.id, 'cart item id'), variant_id: requiredString(value.variant_id, 'variant id'), product_id: requiredString(value.product_id, 'product id'), name: requiredString(value.name, 'product name'), slug: requiredString(value.slug, 'product slug'), image_url: value.image_url == null ? null : requiredString(value.image_url, 'product image'), size: requiredString(value.size, 'size'), colour: requiredString(value.colour, 'colour'), quantity: value.quantity, price: amount('price'), original_price: value.original_price == null ? null : amount('original_price'), stock_quantity: value.stock_quantity, is_available: value.is_available, unavailable_reason: value.unavailable_reason == null ? null : requiredString(value.unavailable_reason, 'availability') }
}

function parseShoppingCart(value: unknown): ShoppingCart {
  if (!isRecord(value) || !Array.isArray(value.items) || typeof value.item_count !== 'number') throw new ApiError('The server returned invalid cart data.', 502, 'invalid_response')
  const amount = (field: string) => { const raw = value[field]; if (typeof raw !== 'number' && typeof raw !== 'string') throw new ApiError('The server returned invalid cart totals.', 502, 'invalid_response'); return Number(raw) }
  return { items: value.items.map(parseShoppingLine), subtotal: amount('subtotal'), savings: amount('savings'), total: amount('total'), item_count: value.item_count }
}

function parseWishlist(value: unknown): WishlistProduct[] {
  if (!isRecord(value) || !Array.isArray(value.items)) throw new ApiError('The server returned invalid wishlist data.', 502, 'invalid_response')
  return value.items.map(item => {
    if (!isRecord(item) || typeof item.is_available !== 'boolean' || !Array.isArray(item.variants)) throw new ApiError('The server returned invalid wishlist product data.', 502, 'invalid_response')
    return { id: requiredString(item.id, 'wishlist item id'), product_id: requiredString(item.product_id ?? item.id, 'product id'), name: requiredString(item.name, 'product name'), slug: requiredString(item.slug, 'product slug'), image_url: item.image_url == null ? null : requiredString(item.image_url, 'product image'), is_available: item.is_available, variants: item.variants.map(parseVariant) }
  })
}

export const shoppingApi = {
  async cart(): Promise<ShoppingCart> { return parseShoppingCart(await request('/cart')) },
  async quoteGuest(items: { variant_id: string; quantity: number }[]): Promise<ShoppingCart> { return parseShoppingCart(await request('/cart/quote', { method: 'POST', body: JSON.stringify({ items }) })) },
  async addCartItem(variant_id: string, quantity: number): Promise<ShoppingCart> { return parseShoppingCart(await request('/cart/items', { method: 'POST', body: JSON.stringify({ variant_id, quantity }) })) },
  async updateCartItem(id: string, quantity: number): Promise<ShoppingCart> { return parseShoppingCart(await request(`/cart/items/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ quantity }) })) },
  async removeCartItem(id: string): Promise<void> { await request(`/cart/items/${encodeURIComponent(id)}`, { method: 'DELETE' }) },
  async mergeCart(items: { variant_id: string; quantity: number }[]): Promise<ShoppingCart> { return parseShoppingCart(await request('/cart/merge', { method: 'POST', body: JSON.stringify({ items }) })) },
  async wishlist(): Promise<WishlistProduct[]> { return parseWishlist(await request('/wishlist')) },
  async addWishlist(product_id: string): Promise<WishlistProduct[]> { return parseWishlist(await request('/wishlist/items', { method: 'POST', body: JSON.stringify({ product_id }) })) },
  async removeWishlist(product_id: string): Promise<void> { await request(`/wishlist/items/${encodeURIComponent(product_id)}`, { method: 'DELETE' }) },
  async mergeWishlist(product_ids: string[]): Promise<WishlistProduct[]> { return parseWishlist(await request('/wishlist/merge', { method: 'POST', body: JSON.stringify({ product_ids }) })) },
}

export type AdminDashboard = {
  total_products: number
  active_products: number
  low_stock_products: number
  total_categories: number
  recent_updates: { id: string; name: string; slug: string; is_active: boolean; updated_at: string }[]
}

export const adminApi = {
  async dashboard(): Promise<AdminDashboard> {
    const value = await request('/admin/dashboard')
    if (!isRecord(value) || !Array.isArray(value.recent_updates)) throw new ApiError('The server returned invalid dashboard data.', 502, 'invalid_response')
    for (const field of ['total_products', 'active_products', 'low_stock_products', 'total_categories']) {
      if (typeof value[field] !== 'number') throw new ApiError('The server returned invalid dashboard metrics.', 502, 'invalid_response')
    }
    return value as AdminDashboard
  },
  async listProducts(search = '', page = 1): Promise<ProductPage> {
    const params = new URLSearchParams({ page_size: '30', page: String(page) })
    if (search.trim()) params.set('search', search.trim())
    const value = await request(`/admin/products?${params}`)
    if (!isRecord(value) || !Array.isArray(value.items)) throw new ApiError('The server returned invalid admin products.', 502, 'invalid_response')
    if (!isRecord(value.pagination) || typeof value.pagination.page !== 'number' || typeof value.pagination.pages !== 'number') throw new ApiError('The server returned invalid product pagination.', 502, 'invalid_response')
    return { items: value.items.map(parseProduct), pagination: { page: value.pagination.page, page_size: typeof value.pagination.page_size === 'number' ? value.pagination.page_size : 30, total: typeof value.pagination.total === 'number' ? value.pagination.total : 0, pages: value.pagination.pages } }
  },
  async getProduct(id: string): Promise<ApiProduct> { return parseProduct(await request(`/admin/products/${encodeURIComponent(id)}`)) },
  async listCategories(): Promise<Category[]> {
    const value = await request('/admin/categories')
    if (!Array.isArray(value)) throw new ApiError('The server returned invalid admin categories.', 502, 'invalid_response')
    return value.map(parseCategory)
  },
  async createProduct(payload: { category_id: string; collection: 'full-sleeve' | 'half-sleeve'; name: string; slug: string; description: string; is_active: boolean; is_featured: boolean; is_new_arrival: boolean; is_best_seller: boolean }): Promise<ApiProduct> {
    return parseProduct(await request('/products', { method: 'POST', body: JSON.stringify(payload) }))
  },
  async updateProduct(id: string, payload: Partial<{ category_id: string; collection: 'full-sleeve' | 'half-sleeve'; name: string; slug: string; description: string; is_active: boolean; is_featured: boolean; is_new_arrival: boolean; is_best_seller: boolean }>): Promise<ApiProduct> {
    return parseProduct(await request(`/products/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }))
  },
  async archiveProduct(id: string): Promise<void> { await request(`/products/${encodeURIComponent(id)}`, { method: 'DELETE' }) },
  async createCategory(payload: { name: string; slug: string; description: string; parent_id: string | null }): Promise<Category> {
    return parseCategory(await request('/categories', { method: 'POST', body: JSON.stringify(payload) }))
  },
  async updateCategory(id: string, payload: { name?: string; slug?: string; description?: string | null; is_active?: boolean }): Promise<Category> {
    return parseCategory(await request(`/categories/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }))
  },
  async archiveCategory(id: string): Promise<void> { await request(`/categories/${encodeURIComponent(id)}`, { method: 'DELETE' }) },
  async createVariant(productId: string, payload: { sku: string; size: string; colour: string; price: number; original_price: number | null; stock_quantity: number }): Promise<ApiVariant> {
    return parseVariant(await request(`/products/${encodeURIComponent(productId)}/variants`, { method: 'POST', body: JSON.stringify(payload) }))
  },
  async updateVariant(productId: string, variantId: string, payload: { price?: number; original_price?: number | null; stock_quantity?: number; is_active?: boolean }): Promise<ApiVariant> {
    return parseVariant(await request(`/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}`, { method: 'PATCH', body: JSON.stringify(payload) }))
  },
  async uploadImage(file: File): Promise<{ image_url: string; public_id: string; width: number | null; height: number | null; format: string | null }> {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new ApiError('Choose a JPG, PNG or WebP image.', 415, 'unsupported_image_type')
    if (file.size > 5 * 1024 * 1024) throw new ApiError('Images must be 5 MB or smaller.', 413, 'image_too_large')
    const value = await request('/admin/images', { method: 'POST', body: file, headers: { 'Content-Type': file.type } })
    if (!isRecord(value)) throw new ApiError('The server returned invalid image upload data.', 502, 'invalid_response')
    return {
      image_url: requiredString(value.image_url, 'image URL'), public_id: requiredString(value.public_id, 'image id'),
      width: typeof value.width === 'number' ? value.width : null, height: typeof value.height === 'number' ? value.height : null,
      format: typeof value.format === 'string' ? value.format : null,
    }
  },
  async attachImage(productId: string, payload: { image_url: string; alt_text: string; position: number; is_primary: boolean }): Promise<ApiImage> {
    return parseImage(await request(`/products/${encodeURIComponent(productId)}/images`, { method: 'POST', body: JSON.stringify(payload) }))
  },
}

export function getApiBaseUrl() { return apiBaseUrl }
