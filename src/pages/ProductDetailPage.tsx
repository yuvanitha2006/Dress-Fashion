import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Heart, Minus, Plus, Ruler, ShieldCheck, Truck } from 'lucide-react'
import Header from '../components/Header'
import Footer from '../components/Footer'
import ProductCard from '../components/ProductCard'
import { toStoreProduct, sizeGuide, type Product } from '../data/products'
import { ApiError, catalogApi } from '../lib/api'
import { useShopping } from '../context/ShoppingContext'

function SizeTable() {
  return <table className="size-table"><thead><tr>{sizeGuide.columns.map(column => <th key={column}>{column}</th>)}</tr></thead><tbody>{sizeGuide.rows.map(row => <tr key={row[0]}>{row.map(cell => <td key={cell}>{cell}</td>)}</tr>)}</tbody></table>
}

export default function ProductDetailPage() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const { addToCart, wishlist, toggleWishlist } = useShopping()
  const [product, setProduct] = useState<Product | null>(null)
  const [related, setRelated] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeImage, setActiveImage] = useState(0)
  const [selectedSize, setSelectedSize] = useState('')
  const [selectedColor, setSelectedColor] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true); setError(''); setProduct(null); setRelated([])
    setActiveImage(0); setSelectedSize(''); setSelectedColor(''); setQuantity(1); setNotice('')
    catalogApi.getProduct(slug).then(async response => {
      if (!active) return
      const mapped = toStoreProduct(response)
      setProduct(mapped)
      if (response.collection_slug) {
        try {
          const page = await catalogApi.listProducts({ collection: response.collection_slug, sort: 'popular', page_size: 8 })
          if (active) setRelated(page.items.filter(item => item.id !== response.id).slice(0, 4).map(toStoreProduct))
        } catch {
          if (active) setRelated([])
        }
      }
    }).catch(reason => {
      if (active) setError(reason instanceof ApiError && reason.status === 404 ? 'This product is no longer available in the catalog.' : reason instanceof Error ? reason.message : 'The product could not be loaded.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [slug, attempt])

  const sizes = useMemo(() => [...new Set(product?.variants.map(variant => variant.size) ?? [])], [product])
  const colors = useMemo(() => [...new Set(product?.variants.map(variant => variant.colour) ?? [])], [product])
  const selectedVariant = product?.variants.find(variant => variant.size === selectedSize && variant.colour === selectedColor)
  const availableVariant = Boolean(selectedVariant && selectedVariant.stock_quantity > 0)
  const price = selectedVariant?.price ?? product?.price ?? 0
  const originalPrice = selectedVariant?.original_price ?? product?.originalPrice ?? null
  const collectionPath = product?.collection ? `/collections/${product.collection}` : '/collections/full-sleeve'
  const collectionLabel = product?.collection === 'half-sleeve' ? 'HALF SLEEVE' : 'FULL SLEEVE'
  const saved = Boolean(product && wishlist.some(item => item.product_id === product.id))

  const chooseSize = (nextSize: string) => {
    setSelectedSize(nextSize)
    if (selectedColor && !product?.variants.some(variant => variant.size === nextSize && variant.colour === selectedColor)) setSelectedColor('')
    setQuantity(1); setNotice('')
  }
  const chooseColor = (nextColor: string) => { setSelectedColor(nextColor); setQuantity(1); setNotice('') }
  const onAdd = async (buyNow: boolean) => {
    if (!availableVariant) { setNotice('Choose an available size and colour to continue.'); return }
    try {
      await addToCart(selectedVariant!.id, quantity)
      setNotice('Added to your bag.')
      if (buyNow) navigate('/cart')
    } catch (reason) { setNotice(reason instanceof Error ? reason.message : 'This piece could not be added to your bag.') }
  }

  if (loading) return <><Header/><main className="catalog-state detail-loading" role="status">Loading product details…</main><Footer/></>
  if (error || !product) return <><Header/><main className="empty-results detail-load-error" role="alert"><span className="eyebrow">PRODUCT DETAILS UNAVAILABLE</span><p>{error || 'This product could not be found.'}</p><button className="text-link" onClick={() => setAttempt(value => value + 1)}>TRY AGAIN <ArrowRight size={15}/></button><Link className="button button-dark" to="/collections/full-sleeve">BACK TO COLLECTIONS</Link></main><Footer/></>

  return <><Header/><main className="detail-page">
    <div className="breadcrumbs detail-breadcrumbs"><Link to="/">HOME</Link><span>/</span><Link to={collectionPath}>{collectionLabel}</Link><span>/</span><span>{product.name.toUpperCase()}</span></div>
    <div className="detail-layout">
      <section className="gallery-panel" aria-label={`${product.name} image gallery`}>
        <div className="gallery-main">{product.gallery.length ? <img src={product.gallery[activeImage]} alt={`${product.name} view ${activeImage + 1}`}/> : <div className="product-image-empty">Product images have not been added yet.</div>}<span className="gallery-counter">{product.gallery.length ? `0${activeImage + 1} / 0${product.gallery.length}` : 'NO IMAGES'}</span></div>
        {product.gallery.length > 1 && <div className="gallery-thumbnails">{product.gallery.map((image, index) => <button key={`${image}-${index}`} className={activeImage === index ? 'active' : ''} onClick={() => setActiveImage(index)} aria-label={`Show product image ${index + 1}`} aria-pressed={activeImage === index}><img src={image} alt=""/></button>)}</div>}
      </section>
      <section className="detail-info">
        <span className="eyebrow">{product.category.toUpperCase()} · STILLFORM STUDIO</span>
        <h1>{product.name}</h1>
        <div className="detail-price"><strong>₹{price.toLocaleString('en-IN')}</strong>{originalPrice && originalPrice > price && <><del>₹{originalPrice.toLocaleString('en-IN')}</del><span className="admin-sale-badge">{Math.round((1 - price / originalPrice) * 100)}% OFF</span></>}{selectedVariant && <span>Selected variant</span>}</div>
        <div className={`detail-stock ${product.stock <= 0 ? 'out-of-stock' : ''}`}><i/> {product.stock > 5 ? 'In stock — ready for your rotation' : product.stock > 0 ? `Only ${product.stock} left across available variants` : 'Currently out of stock'}</div>
        <p className="detail-description">{product.description || 'Product details will be added soon.'}</p>
        <div className="variant-block"><div className="variant-heading"><span>SIZE <b>{selectedSize && `· ${selectedSize}`}</b></span><button onClick={() => setSizeGuideOpen(true)}><Ruler size={14}/> SIZE GUIDE</button></div><div className="size-options">{sizes.map(size => { const inStock = product.variants.some(variant => variant.size === size && variant.stock_quantity > 0); return <button key={size} className={`${selectedSize === size ? 'selected' : ''} ${!inStock ? 'unavailable' : ''}`} disabled={!inStock} onClick={() => chooseSize(size)} aria-pressed={selectedSize === size}>{size}</button> })}</div>{!sizes.length && <p className="account-hint">No size variants have been added yet.</p>}</div>
        <div className="variant-block"><div className="variant-heading"><span>COLOUR <b>{selectedColor && `· ${selectedColor}`}</b></span></div><div className="color-options">{colors.map(color => { const inStock = product.variants.some(variant => variant.colour === color && variant.stock_quantity > 0); return <button key={color} className={`${selectedColor === color ? 'selected' : ''} ${!inStock ? 'unavailable' : ''}`} disabled={!inStock} onClick={() => chooseColor(color)} aria-label={`Select ${color}`} aria-pressed={selectedColor === color}><i/><span>{color}</span></button> })}</div>{!colors.length && <p className="account-hint">No colours are currently available.</p>}</div>
        <div className="detail-buy-row"><div className="quantity-stepper" aria-label="Quantity"><button onClick={() => setQuantity(Math.max(1, quantity - 1))} aria-label="Decrease quantity" disabled={quantity <= 1}><Minus size={14}/></button><span aria-live="polite">{quantity}</span><button onClick={() => setQuantity(Math.min(selectedVariant?.stock_quantity ?? 1, quantity + 1))} aria-label="Increase quantity" disabled={!availableVariant || quantity >= (selectedVariant?.stock_quantity ?? 1)}><Plus size={14}/></button></div><button className="button button-dark add-cart-button" onClick={() => void onAdd(false)} disabled={!availableVariant}>ADD TO BAG <ArrowUpRight size={16}/></button><button className={`detail-save ${saved ? 'saved' : ''}`} onClick={() => void toggleWishlist(product.id).catch(reason => setNotice(reason instanceof Error ? reason.message : 'Wishlist could not be updated.'))} aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'}><Heart size={18} fill={saved ? 'currentColor' : 'none'}/></button></div>
        <button className="button button-buy-now" onClick={() => void onAdd(true)} disabled={!availableVariant}>ADD TO BAG & VIEW BAG <ArrowRight size={15}/></button>
        {notice && <p className={`detail-notice ${availableVariant ? 'success' : ''}`} role="status">{availableVariant && <Check size={14}/>} {notice}</p>}
        <div className="detail-perks"><div><Truck size={17}/><span><strong>Easy delivery</strong><small>Across India</small></span></div><div><ShieldCheck size={17}/><span><strong>Thoughtful returns</strong><small>14 days to decide</small></span></div></div>
        <details className="detail-accordion"><summary>THE DETAILS</summary><p>{product.description || 'Product details will be added soon.'}</p></details>
        <details className="detail-accordion"><summary>DELIVERY & RETURNS</summary><p>Delivery and returns information will be confirmed before launch.</p></details>
      </section>
    </div>
    <section className="size-guide-section"><div className="size-guide-heading"><div><span className="eyebrow">THE RIGHT FIT, MADE EASY</span><h2>Size guide</h2></div><span>MEASUREMENTS IN INCHES</span></div><div className="size-table-wrap"><SizeTable/></div><p>For a relaxed feel, choose your usual size. Between sizes? We suggest sizing up.</p></section>
    <section className="related-section"><div className="section-heading"><div><span className="eyebrow">GOOD IN COMPANY</span><h2>You may also like.</h2><p>More pieces from the same everyday edit.</p></div><Link className="text-link" to={collectionPath}>SHOP THE EDIT <ArrowUpRight size={16}/></Link></div>{related.length ? <div className="product-grid">{related.map(item => <ProductCard product={item} key={item.id}/>)}</div> : <div className="catalog-state">Related pieces will appear here when the collection grows.</div>}</section>
    <div className="detail-back"><Link to={collectionPath}><ArrowLeft size={14}/> BACK TO {collectionLabel} COLLECTION</Link></div>
  </main><Footer/>{sizeGuideOpen && <div className="modal-scrim" role="presentation" onClick={() => setSizeGuideOpen(false)}><section className="size-modal" role="dialog" aria-modal="true" aria-labelledby="size-guide-title" onClick={event => event.stopPropagation()}><button className="modal-close" onClick={() => setSizeGuideOpen(false)} aria-label="Close size guide">×</button><span className="eyebrow">A LITTLE HELP WITH THE FIT</span><h2 id="size-guide-title">Size guide</h2><p>Measurements are a guide to help find your fit. All measurements are in inches.</p><SizeTable/><button className="button button-dark modal-done" onClick={() => setSizeGuideOpen(false)}>GOT IT <Check size={15}/></button></section></div>}</>
}
