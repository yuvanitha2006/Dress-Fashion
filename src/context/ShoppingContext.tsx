import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { shoppingApi, type ShoppingCart, type WishlistProduct } from '../lib/api'
import { useAuth } from './AuthContext'

type GuestLine = { variant_id: string; quantity: number }
type ShoppingValue = {
  cart: ShoppingCart
  wishlist: WishlistProduct[]
  loading: boolean
  error: string
  notice: string
  clearNotice: () => void
  addToCart: (variantId: string, quantity: number) => Promise<void>
  updateQuantity: (itemId: string, quantity: number) => Promise<void>
  removeCartItem: (itemId: string) => Promise<void>
  toggleWishlist: (productId: string) => Promise<void>
  removeWishlist: (productId: string) => Promise<void>
  moveWishlistToCart: (productId: string, variantId: string) => Promise<void>
  refresh: () => Promise<void>
}

const emptyCart: ShoppingCart = { items: [], subtotal: 0, savings: 0, total: 0, item_count: 0 }
const ShoppingContext = createContext<ShoppingValue | null>(null)
const CART_KEY = 'stillform.guest-cart.v1'

function guestLines(): GuestLine[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(CART_KEY) || '[]')
    if (!Array.isArray(raw)) return []
    return raw.filter((line): line is GuestLine => !!line && typeof line === 'object' && typeof (line as GuestLine).variant_id === 'string' && Number.isInteger((line as GuestLine).quantity) && (line as GuestLine).quantity > 0)
  } catch { return [] }
}

function persistResolvedGuest(lines: GuestLine[], resolved: ShoppingCart) {
  const normalized = lines.map(line => {
    const row = resolved.items.find(item => item.variant_id === line.variant_id)
    return row?.is_available ? { ...line, quantity: row.quantity } : line
  })
  localStorage.setItem(CART_KEY, JSON.stringify(normalized))
}

export function ShoppingProvider({ children }: { children: ReactNode }) {
  const { user, isLoading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [cart, setCart] = useState(emptyCart)
  const [wishlist, setWishlist] = useState<WishlistProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const userId = user?.role === 'customer' ? user.id : null
  const mergeKey = useRef<string | null>(null)

  const refresh = useCallback(async () => {
    if (userId) {
      const [nextCart, nextWishlist] = await Promise.all([shoppingApi.cart(), shoppingApi.wishlist()])
      setCart(nextCart); setWishlist(nextWishlist); return
    }
    const lines = guestLines(), quoted = await shoppingApi.quoteGuest(lines)
    persistResolvedGuest(lines, quoted); setCart(quoted); setWishlist([])
  }, [userId])

  useEffect(() => {
    if (authLoading) return
    let active = true
    setLoading(true); setError('')
    void (async () => {
      try {
        if (userId) {
          const lines = guestLines()
          if (lines.length && mergeKey.current !== userId) {
            mergeKey.current = userId
            const merged = await shoppingApi.mergeCart(lines)
            localStorage.removeItem(CART_KEY)
            setCart(merged)
          } else setCart(await shoppingApi.cart())
          setWishlist(await shoppingApi.wishlist())
        } else {
          mergeKey.current = null
          const lines = guestLines(), quoted = await shoppingApi.quoteGuest(lines)
          persistResolvedGuest(lines, quoted); setCart(quoted)
          setWishlist([])
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Your shopping bag could not be loaded.')
      } finally { if (active) setLoading(false) }
    })()
    return () => { active = false }
  }, [userId, authLoading])

  const addToCart = useCallback(async (variantId: string, quantity: number) => {
    setError('')
    try {
      if (userId) setCart(await shoppingApi.addCartItem(variantId, quantity))
      else {
        const lines = guestLines(), existing = lines.find(line => line.variant_id === variantId)
        if (existing) existing.quantity += quantity
        else lines.push({ variant_id: variantId, quantity })
        localStorage.setItem(CART_KEY, JSON.stringify(lines))
        const quoted = await shoppingApi.quoteGuest(lines)
        persistResolvedGuest(lines, quoted); setCart(quoted)
      }
      setNotice('Added to your bag.')
    } catch (reason) { const message = reason instanceof Error ? reason.message : 'This piece could not be added.'; setError(message); throw reason }
  }, [userId])

  const updateQuantity = useCallback(async (itemId: string, quantity: number) => {
    try {
      if (userId) setCart(await shoppingApi.updateCartItem(itemId, quantity))
      else {
        const lines = guestLines(), line = lines.find(item => item.variant_id === itemId)
        if (!line) return
        line.quantity = quantity
        const quoted = await shoppingApi.quoteGuest(lines)
        persistResolvedGuest(lines, quoted); setCart(quoted)
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The quantity could not be updated.'); throw reason }
  }, [userId])

  const removeCartItem = useCallback(async (itemId: string) => {
    try {
      if (userId) { await shoppingApi.removeCartItem(itemId); setCart(await shoppingApi.cart()) }
      else {
        const lines = guestLines().filter(item => item.variant_id !== itemId)
        localStorage.setItem(CART_KEY, JSON.stringify(lines)); setCart(await shoppingApi.quoteGuest(lines))
      }
      setNotice('Removed from your bag.')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'This piece could not be removed.'); throw reason }
  }, [userId])

  const toggleWishlist = useCallback(async (productId: string) => {
    if (!userId) { navigate('/login', { state: { from: { pathname: '/wishlist' } } }); setNotice('Sign in to save pieces to your wishlist.'); return }
    if (wishlist.some(item => item.product_id === productId)) { await shoppingApi.removeWishlist(productId); setWishlist(await shoppingApi.wishlist()); setNotice('Removed from your wishlist.') }
    else { setWishlist(await shoppingApi.addWishlist(productId)); setNotice('Saved to your wishlist.') }
  }, [userId, wishlist, navigate])

  const removeWishlist = useCallback(async (productId: string) => { try { await shoppingApi.removeWishlist(productId); setWishlist(await shoppingApi.wishlist()); setNotice('Removed from your wishlist.') } catch (reason) { setError(reason instanceof Error ? reason.message : 'The wishlist could not be updated.'); throw reason } }, [])
  const moveWishlistToCart = useCallback(async (productId: string, variantId: string) => { await addToCart(variantId, 1); await removeWishlist(productId); setNotice('Moved to your bag.') }, [addToCart, removeWishlist])

  const value = useMemo<ShoppingValue>(() => ({ cart, wishlist, loading, error, notice, clearNotice: () => setNotice(''), addToCart, updateQuantity, removeCartItem, toggleWishlist, removeWishlist, moveWishlistToCart, refresh }), [cart, wishlist, loading, error, notice, addToCart, updateQuantity, removeCartItem, toggleWishlist, removeWishlist, moveWishlistToCart, refresh])
  return <ShoppingContext.Provider value={value}>{children}{(notice || error) && <div className={`shopping-toast ${error ? 'toast-error' : ''}`} role={error ? 'alert' : 'status'}><span>{error || notice}</span><button onClick={() => { setNotice(''); setError('') }} aria-label="Dismiss message">×</button></div>}</ShoppingContext.Provider>
}

export function useShopping() {
  const context = useContext(ShoppingContext)
  if (!context) throw new Error('useShopping must be used inside ShoppingProvider')
  return context
}
