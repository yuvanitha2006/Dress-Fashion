import { Link } from 'react-router-dom'
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import Header from '../components/Header'
import Footer from '../components/Footer'
import { useShopping } from '../context/ShoppingContext'

const money = (amount: number) => `₹${amount.toLocaleString('en-IN')}`

export default function CartPage() {
  const { cart, loading, error, updateQuantity, removeCartItem } = useShopping()
  return <><Header/><main className="shopping-page">
    <div className="shopping-heading"><span className="eyebrow">STILLFORM · YOUR EVERYDAY EDIT</span><h1>Your bag<span> ({cart.item_count})</span></h1><p>A considered collection, ready when you are.</p></div>
    {loading ? <div className="catalog-state" role="status">Loading your bag…</div> : error ? <div className="catalog-state catalog-state-error" role="alert">{error}</div> : !cart.items.length ? <section className="shopping-empty"><span className="empty-bag-icon"><ShoppingBag size={30}/></span><span className="eyebrow">NOTHING IN HERE, YET</span><h2>Room for something good.</h2><p>Find the pieces you’ll reach for, again and again.</p><Link className="button button-dark" to="/collections/full-sleeve">CONTINUE SHOPPING <ArrowRight size={16}/></Link></section> : <div className="shopping-layout">
      <section className="shopping-lines" aria-label="Cart items">{cart.items.map(item => <article className={`shopping-line ${!item.is_available ? 'is-unavailable' : ''}`} key={item.id}>
        <Link className="shopping-line-image" to={`/products/${item.slug}`}>{item.image_url ? <img src={item.image_url} alt={item.name}/> : <span>STILLFORM</span>}</Link>
        <div className="shopping-line-info"><div className="shopping-line-top"><div><Link to={`/products/${item.slug}`}><h2>{item.name}</h2></Link><p>{item.size} <span>·</span> {item.colour}</p></div><button className="remove-shopping-line" onClick={() => void removeCartItem(item.id).catch(() => undefined)} aria-label={`Remove ${item.name}`}><Trash2 size={17}/></button></div>
          {item.is_available ? <p className="shopping-stock"><i/> {item.stock_quantity <= 5 ? `Only ${item.stock_quantity} left` : 'In stock'}</p> : <p className="shopping-unavailable">{item.unavailable_reason ?? 'Currently unavailable'}</p>}
          <div className="shopping-line-bottom"><div className="quantity-stepper" aria-label={`Quantity for ${item.name}`}><button disabled={!item.is_available || item.quantity <= 1} onClick={() => void updateQuantity(item.id, item.quantity - 1).catch(() => undefined)} aria-label="Decrease quantity"><Minus size={13}/></button><span>{item.quantity}</span><button disabled={!item.is_available || item.quantity >= item.stock_quantity} onClick={() => void updateQuantity(item.id, item.quantity + 1).catch(() => undefined)} aria-label="Increase quantity"><Plus size={13}/></button></div><div className="shopping-price"><strong>{money(item.price * item.quantity)}</strong>{item.original_price && item.original_price > item.price && <del>{money(item.original_price * item.quantity)}</del>}</div></div>
        </div>
      </article>)}</section>
      <aside className="order-summary"><span className="eyebrow">A LITTLE SUMMARY</span><h2>Your order</h2><div><span>Subtotal</span><strong>{money(cart.subtotal)}</strong></div>{cart.savings > 0 && <div className="summary-savings"><span>You save</span><strong>−{money(cart.savings)}</strong></div>}<div className="summary-delivery"><span>Delivery</span><span>Calculated at checkout</span></div><div className="summary-total"><span>Total</span><strong>{money(cart.total)}</strong></div><button className="button button-dark checkout-disabled" disabled title="Checkout is planned for a later phase">PROCEED TO CHECKOUT <ArrowRight size={16}/></button><p className="checkout-note">Checkout will be available in a later phase.</p><Link className="continue-shopping" to="/collections/full-sleeve">CONTINUE SHOPPING</Link></aside>
    </div>}
  </main><Footer/></>
}
