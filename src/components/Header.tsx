import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Search, Heart, ShoppingBag, Menu, X, UserRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useShopping } from '../context/ShoppingContext'

export default function Header() {
  const [open, setOpen] = useState(false)
  const { isAuthenticated, isLoading, user } = useAuth()
  const { cart, wishlist } = useShopping()
  const nav = <>
    <NavLink onClick={() => setOpen(false)} to="/" end>Home</NavLink>
    <NavLink onClick={() => setOpen(false)} to="/collections/full-sleeve">Collections</NavLink>
    <a onClick={() => setOpen(false)} href="/#new-arrivals">New arrivals</a>
    <a onClick={() => setOpen(false)} href="/#about">Our story</a>
  </>
  return <>
    <div className="announcement">A little more considered. Free delivery on orders over ₹2,499 <span>↗</span></div>
    <header className="site-header">
      <div className="header-inner">
        <button className="icon-button mobile-menu" onClick={() => setOpen(!open)} aria-label={open ? 'Close menu' : 'Open menu'}>{open ? <X/> : <Menu/>}</button>
        <nav className="desktop-nav">{nav}</nav>
        <Link className="wordmark" to="/" aria-label="Stillform home">stillform<span>®</span></Link>
        <div className="header-actions">
          <Link className="icon-button search-action" to="/search" aria-label="Search"><Search/></Link>
          <Link className="icon-button account-action" to={isAuthenticated ? '/account' : '/login'} aria-label={isAuthenticated ? 'My account' : 'Login'} title={isLoading ? 'Checking account' : undefined}><UserRound/></Link>
          {user?.role === 'admin' && <Link className="admin-header-link" to="/admin">STORE ADMIN</Link>}
          <Link className="icon-button counted-icon" to="/wishlist" aria-label={`Wishlist, ${wishlist.length} saved`}><Heart/>{wishlist.length > 0 && <span className="bag-count">{wishlist.length}</span>}</Link>
          <Link className="icon-button bag-action counted-icon" to="/cart" aria-label={`Shopping bag, ${cart.item_count} items`}><ShoppingBag/><span className="bag-count">{cart.item_count}</span></Link>
        </div>
      </div>
      {open && <nav className="mobile-nav">{nav}<Link onClick={() => setOpen(false)} to="/search">Search</Link><Link onClick={() => setOpen(false)} to={isAuthenticated ? '/account' : '/login'}>{isAuthenticated ? 'My account' : 'Login / Create account'}</Link></nav>}
    </header>
  </>
}
