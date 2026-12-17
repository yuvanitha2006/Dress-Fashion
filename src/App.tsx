import { useEffect, useState } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import { ArrowDown, ArrowRight, ArrowUpRight, Check, LockKeyhole, Search, ShieldCheck, Truck } from 'lucide-react'
import Header from './components/Header'
import Footer from './components/Footer'
import ProductCard from './components/ProductCard'
import CollectionPage from './pages/CollectionPage'
import ProductDetailPage from './pages/ProductDetailPage'
import { ForgotPasswordPage, LoginPage, RegistrationPage, ResetPasswordPage } from './pages/AuthPages'
import { AccountLayout, AddressesPage, LogoutPage, OrdersPage, ProfilePage, ProtectedRoute } from './pages/AccountPages'
import { catalogApi, type ProductQuery } from './lib/api'
import { toStoreProduct, type Product } from './data/products'
import { AdminDashboardPage, AdminProductsPage, AdminProtectedRoute } from './pages/AdminPages'
import CartPage from './pages/CartPage'
import WishlistPage from './pages/WishlistPage'

function CategoryCard({ image, kicker, title, path, index }: { image: string; kicker: string; title: string; path: string; index: string }) {
  return <Link className="category-card" to={path}>
    <img src={image} alt={title} loading="eager"/>
    <div className="category-shade"/><span className="category-index">0{index} — THE EVERYDAY EDIT</span>
    <div className="category-caption"><div><span>{kicker}</span><h2>{title}</h2></div><div className="circle-arrow"><ArrowUpRight size={20}/></div></div>
    <span className="category-explore">EXPLORE COLLECTION <ArrowRight size={14}/></span>
  </Link>
}

function ProductSection({ id, eyebrow, title, subtitle, query }: { id?: string; eyebrow: string; title: string; subtitle: string; query: ProductQuery }) {
  const [items, setItems] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const queryKey = JSON.stringify(query)

  useEffect(() => {
    let active = true
    setLoading(true); setError('')
    catalogApi.listProducts({ ...query, page_size: 8 }).then(page => {
      if (active) setItems(page.items.map(toStoreProduct))
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'Products could not be loaded.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [queryKey, attempt])

  return <section className="product-section section-wrap" id={id}>
    <div className="section-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2><p>{subtitle}</p></div><Link className="text-link" to="/collections/full-sleeve">SHOP ALL <ArrowUpRight size={16}/></Link></div>
    {loading ? <div className="catalog-state" role="status">Loading pieces from the Stillform collection…</div>
      : error ? <div className="catalog-state catalog-state-error" role="alert"><span>{error}</span><button className="text-link" onClick={() => setAttempt(value => value + 1)}>TRY AGAIN <ArrowRight size={14}/></button></div>
        : items.length ? <div className="product-grid">{items.map(product => <ProductCard product={product} key={product.id}/>)}</div>
          : <div className="catalog-state">New pieces will appear here when they’re added to the collection.</div>}
  </section>
}

function Home() {
  return <><Header/><main>
    <section className="hero-intro"><div className="hero-kicker"><span/> THE STILLFORM STANDARD <span/></div><h1>Wear well.<br/><em>Live easy.</em></h1><p>Thoughtful essentials for wherever<br className="desktop-break"/> the day takes you.</p><a className="scroll-cue" href="#collections">SCROLL TO EXPLORE <ArrowDown size={14}/></a><span className="hero-note">01 / 04<br/>THE DAILY UNIFORM</span></section>
    <section className="collections section-wrap" id="collections"><div className="collection-topline"><span>BUILT FOR EVERY DAY</span><span>01 — 02</span></div><div className="category-grid"><CategoryCard image="/images/full-sleeve-editorial.png" kicker="THE ACTIVE EDIT" title="Full Sleeve" path="/collections/full-sleeve" index="1"/><CategoryCard image="/images/half-sleeve-editorial.png" kicker="THE OFF-DUTY EDIT" title="Half Sleeve" path="/collections/half-sleeve" index="2"/></div><div className="collection-footnote"><span>Two ways to feel like yourself.</span><span>DESIGNED IN INDIA · MADE FOR EVERYWHERE</span></div></section>
    <ProductSection id="new-arrivals" eyebrow="FRESH FROM THE STUDIO" title="New, in good company." subtitle="New favourites, already feeling familiar." query={{ tag: 'new_arrival', sort: 'newest' }}/>
    <section className="editorial-promo"><div className="promo-image"><img src="https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1200&q=85" alt="Stillform considered everyday menswear" loading="lazy"/></div><div className="promo-copy"><span className="eyebrow">LESS, BUT BETTER</span><h2>A good day<br/>starts with<br/><em>what you wear.</em></h2><p>Considered fits. Softer fabrics. Nothing extra. The pieces you reach for, on repeat.</p><Link className="button button-dark" to="/collections/half-sleeve">MEET YOUR NEW FAVOURITES <ArrowUpRight size={16}/></Link><span className="promo-index">STILLFORM — 001</span></div></section>
    <ProductSection id="best-sellers" eyebrow="THE MOST-LOVED EDIT" title="Good things, on repeat." subtitle="Our most reached-for pieces. For good reason." query={{ tag: 'best_seller', sort: 'popular' }}/>
    <section className="manifesto" id="about"><span className="eyebrow">A NOTE ON GETTING DRESSED</span><p>Not more clothes.<br/><em>Better ones.</em></p><div className="manifesto-bottom"><span>Good fit. Good feel. No fuss.</span><Link className="text-link" to="/about">A LITTLE ABOUT US <ArrowUpRight size={15}/></Link></div></section>
    <ProductSection eyebrow="IN GOOD ROTATION" title="Trending now." subtitle="A little something extra, based on what customers love." query={{ sort: 'popular' }}/>
    <section className="benefits"><div><Truck/><span><strong>Easy, free delivery</strong><small>On orders over ₹2,499</small></span></div><div><ShieldCheck/><span><strong>Made to last</strong><small>Quality you can feel</small></span></div><div><Check/><span><strong>Thoughtful returns</strong><small>14 days to decide</small></span></div><div><LockKeyhole/><span><strong>Checkout, at ease</strong><small>Secure payments</small></span></div></section>
  </main><Footer/></>
}

function SimplePage({ title, note }: { title: string; note: string }) {
  return <><Header/><main className="simple-page"><span className="eyebrow">STILLFORM · THE EVERYDAY EDIT</span><h1>{title}</h1><p>{note}</p>{title === 'Search' ? <div className="simple-search"><Search/><input placeholder="Try ‘everyday tee’" autoFocus/><button aria-label="Search"><ArrowRight/></button></div> : null}<Link className="button button-dark" to="/">BACK TO HOME <ArrowUpRight size={15}/></Link></main><Footer/></>
}

export default function App() {
  return <Routes>
    <Route path="/" element={<Home/>}/>
    <Route path="/collections/:slug" element={<CollectionPage/>}/>
    <Route path="/products/:slug" element={<ProductDetailPage/>}/>
    <Route path="/login" element={<LoginPage/>}/>
    <Route path="/admin/login" element={<LoginPage adminOnly/>}/>
    <Route path="/register" element={<RegistrationPage/>}/>
    <Route path="/forgot-password" element={<ForgotPasswordPage/>}/>
    <Route path="/reset-password" element={<ResetPasswordPage/>}/>
    <Route path="/logout" element={<LogoutPage/>}/>
    <Route path="/search" element={<SimplePage title="Search" note="Find your next favourite."/>}/>
    <Route path="/wishlist" element={<WishlistPage/>}/>
    <Route path="/cart" element={<CartPage/>}/>
    <Route path="/about" element={<SimplePage title="Less, but better." note="Stillform is a considered menswear label in the making. Our story and business details are temporary placeholders for now."/>}/>
    <Route path="/faq" element={<SimplePage title="A few good answers." note="Frequently asked questions will be added as the store takes shape."/>}/>
    <Route path="/shipping" element={<SimplePage title="Made easy, all the way." note="Shipping and returns information will be confirmed by the business owner before launch."/>}/>
    <Route path="/privacy" element={<SimplePage title="Your details, with care." note="This is a placeholder privacy page. Final policy details must be supplied before the store launches."/>}/>
    <Route path="/terms" element={<SimplePage title="The details, considered." note="Terms and conditions will be supplied and reviewed before the store launches."/>}/>
    <Route element={<ProtectedRoute/>}>
      <Route path="/account" element={<AccountLayout/>}>
        <Route index element={<ProfilePage/>}/>
        <Route path="addresses" element={<AddressesPage/>}/>
        <Route path="orders" element={<OrdersPage/>}/>
      </Route>
    </Route>
    <Route element={<AdminProtectedRoute/>}>
      <Route path="/admin" element={<AdminDashboardPage/>}/>
      <Route path="/admin/products" element={<AdminProductsPage/>}/>
      <Route path="/admin/products/new" element={<AdminProductsPage/>}/>
      <Route path="/admin/products/:productId" element={<AdminProductsPage/>}/>
    </Route>
    <Route path="/not-found" element={<SimplePage title="A quiet little detour." note="We couldn't find that page."/>}/>
    <Route path="*" element={<SimplePage title="A quiet little detour." note="We couldn't find that page."/>}/>
  </Routes>
}
