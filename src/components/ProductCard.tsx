import { Heart, ArrowUpRight } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import type { Product } from '../data/products'
import { useShopping } from '../context/ShoppingContext'

const formatPrice = (price: number) => `₹${price.toLocaleString('en-IN')}`

export default function ProductCard({ product }: { product: Product }) {
  const navigate = useNavigate()
  const { wishlist, toggleWishlist } = useShopping()
  const saved = wishlist.some(item => item.product_id === product.id)

  return <article className="product-card">
    <div className="product-image-wrap">
      <Link className="product-image-link" to={`/products/${product.slug}`} aria-label={`View ${product.name}`}>
        {product.image ? <img src={product.image} alt={product.name} loading="lazy"/> : <span className="product-image-empty">Image coming soon</span>}
      </Link>
      {product.tag && <span className="product-tag">{product.tag}</span>}
      <button className={`save-button ${saved ? 'saved' : ''}`} aria-label={saved ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`} onClick={() => void toggleWishlist(product.id).catch(() => undefined)}><Heart size={17} fill={saved ? 'currentColor' : 'none'}/></button>
      <button className="quick-add" onClick={() => navigate(`/products/${product.slug}`)}>CHOOSE OPTIONS <ArrowUpRight size={15}/></button>
    </div>
    <div className="product-meta"><div><Link to={`/products/${product.slug}`}><h3>{product.name}</h3></Link><p>{product.category}</p></div></div>
    <div className="product-prices"><strong>{formatPrice(product.price)}</strong>{product.originalPrice && product.originalPrice > product.price ? <><del>{formatPrice(product.originalPrice)}</del><span className="admin-sale-badge">{Math.round((1 - product.price / product.originalPrice) * 100)}% OFF</span></> : null}</div>
    <div className="product-availability"><span>SIZES</span><span>{product.sizes.length ? product.sizes.join(' · ') : 'Currently unavailable'}</span></div>
    <div className="product-colors" aria-label="Available colours"><span>COLOURS</span><div>{product.colors.map(color => <i key={color.name} title={color.name} aria-label={color.name} style={{ backgroundColor: color.hex }}/>)}</div></div>
  </article>
}
