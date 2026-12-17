import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Heart, ShoppingBag, Trash2 } from 'lucide-react'
import Header from '../components/Header'
import Footer from '../components/Footer'
import { useShopping } from '../context/ShoppingContext'

const money = (amount: number) => `₹${amount.toLocaleString('en-IN')}`

export default function WishlistPage() {
  const { wishlist, loading, error, removeWishlist, moveWishlistToCart } = useShopping()
  const [choices, setChoices] = useState<Record<string, string>>({})
  return <><Header/><main className="shopping-page">
    <div className="shopping-heading"><span className="eyebrow">STILLFORM · PIECES TO COME BACK TO</span><h1>Your wishlist<span> ({wishlist.length})</span></h1><p>Good things, saved for when the time feels right.</p></div>
    {loading ? <div className="catalog-state" role="status">Loading your saved pieces…</div> : error ? <div className="catalog-state catalog-state-error" role="alert">{error}</div> : !wishlist.length ? <section className="shopping-empty"><span className="empty-bag-icon"><Heart size={30}/></span><span className="eyebrow">A LITTLE ROOM FOR INSPIRATION</span><h2>Your next favourite is out there.</h2><p>Save the pieces you love and find them here later.</p><Link className="button button-dark" to="/collections/full-sleeve">EXPLORE THE COLLECTION <ArrowRight size={16}/></Link></section> : <div className="wishlist-grid">{wishlist.map(item => {
      const variants = item.variants.filter(variant => variant.is_active && variant.stock_quantity > 0)
      const selected = variants.find(variant => variant.id === choices[item.product_id]) ?? variants[0]
      const price = Math.min(...variants.map(variant => variant.price))
      const original = variants.find(variant => variant.price === price)?.original_price
      return <article className={`wishlist-card ${!item.is_available ? 'is-unavailable' : ''}`} key={item.product_id}>
        <Link className="wishlist-image" to={`/products/${item.slug}`}>{item.image_url ? <img src={item.image_url} alt={item.name}/> : <span>STILLFORM</span>}{!item.is_available && <b>UNAVAILABLE</b>}</Link>
        <div className="wishlist-card-body"><div className="wishlist-card-title"><div><Link to={`/products/${item.slug}`}><h2>{item.name}</h2></Link><div className="product-prices"><strong>{Number.isFinite(price) ? money(price) : '—'}</strong>{original && original > price && <del>{money(original)}</del>}</div></div><button className="remove-shopping-line" onClick={() => void removeWishlist(item.product_id).catch(() => undefined)} aria-label={`Remove ${item.name} from wishlist`}><Trash2 size={17}/></button></div>
          {variants.length ? <><label className="wishlist-variant-label" htmlFor={`variant-${item.product_id}`}>SIZE & COLOUR</label><select id={`variant-${item.product_id}`} value={selected?.id ?? ''} onChange={event => setChoices(value => ({ ...value, [item.product_id]: event.target.value }))}>{variants.map(variant => <option value={variant.id} key={variant.id}>{variant.size} · {variant.colour} · {money(variant.price)} ({variant.stock_quantity} left)</option>)}</select><button className="button button-dark wishlist-add" onClick={() => selected && void moveWishlistToCart(item.product_id, selected.id).catch(() => undefined)}><ShoppingBag size={16}/> MOVE TO BAG</button></> : <p className="shopping-unavailable">This piece is currently unavailable.</p>}
        </div>
      </article>
    })}</div>}
  </main><Footer/></>
}
