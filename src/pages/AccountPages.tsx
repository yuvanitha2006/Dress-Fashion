import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, LogOut, MapPin, Package, UserRound } from 'lucide-react'
import Header from '../components/Header'
import Footer from '../components/Footer'
import { ApiError, customerApi, type Address, type Order } from '../lib/api'
import { useAuth } from '../context/AuthContext'

function message(error: unknown) {
  return error instanceof ApiError ? error.message : 'The request could not be completed. Please try again.'
}

export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading) return <main className="catalog-state protected-loading" role="status">Checking your account…</main>
  return isAuthenticated ? <Outlet/> : <Navigate to="/login" state={{ from: location }} replace/>
}

export function AccountLayout() {
  const { user } = useAuth()
  const navigate = useNavigate()
  return <><Header/><main className="account-shell"><div className="account-top"><Link to="/" className="account-back"><ArrowLeft size={14}/> BACK TO SHOP</Link><div><span className="eyebrow">YOUR STILLFORM</span><h1>Hello, {user?.full_name.split(' ')[0] || 'there'}.</h1></div><span className="mock-account-label">CUSTOMER ACCOUNT</span></div><div className="account-layout"><nav className="account-nav" aria-label="Account sections"><NavLink to="/account" end><UserRound size={16}/> Profile</NavLink><NavLink to="/account/addresses"><MapPin size={16}/> Saved addresses</NavLink><NavLink to="/account/orders"><Package size={16}/> My orders</NavLink><button onClick={() => navigate('/logout', { replace: true })}><LogOut size={16}/> Log out</button></nav><section className="account-content"><Outlet/></section></div><p className="account-demo-note">Your profile and saved addresses are connected to your Stillform customer account.</p></main><Footer/></>
}

export function LogoutPage() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const performLogout = useCallback(async () => {
    setLoading(true); setError('')
    try { await signOut(); navigate('/', { replace: true }) }
    catch (reason) { setError(message(reason)) }
    finally { setLoading(false) }
  }, [navigate, signOut])
  useEffect(() => { void performLogout() }, [performLogout])
  return <main className="simple-page" role={error ? 'alert' : 'status'}><span className="eyebrow">STILLFORM</span><h1>{loading ? 'Signing you out.' : error ? 'We couldn’t finish signing out.' : 'Signed out.'}</h1>{error && <><p>{error}</p><button className="button button-dark" onClick={() => void performLogout()}>TRY AGAIN <ArrowRight size={15}/></button></>}</main>
}

export function ProfilePage() {
  const { user, updateUser } = useAuth()
  const [editing, setEditing] = useState(false)
  const [fullName, setFullName] = useState(user?.full_name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [mobile, setMobile] = useState(user?.mobile.replace('+91', '') ?? '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    setFullName(user?.full_name ?? ''); setEmail(user?.email ?? ''); setMobile(user?.mobile.replace('+91', '') ?? '')
  }, [user])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setLoading(true); setError(''); setSuccess('')
    try {
      const updated = await customerApi.updateProfile({ full_name: fullName.trim(), email: email.trim(), mobile: `+91${mobile.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')}` })
      updateUser(updated); setEditing(false); setSuccess('Your profile details have been updated.')
    } catch (reason) { setError(message(reason)) }
    finally { setLoading(false) }
  }

  if (!user) return null
  return <div className="account-card"><div className="account-card-heading"><div><span className="eyebrow">YOUR DETAILS</span><h2>Profile information</h2></div><span className="profile-avatar"><UserRound size={20}/></span></div>
    {error && <p className="account-api-message account-api-error" role="alert">{error}</p>}{success && <p className="account-api-message" role="status">{success}</p>}
    {editing ? <form className="account-edit-form" onSubmit={submit}><label>Full name<input value={fullName} minLength={2} required onChange={event => setFullName(event.target.value)}/></label><label>Email address<input type="email" value={email} required onChange={event => setEmail(event.target.value)}/></label><label>Mobile number<input type="tel" value={mobile} minLength={10} required onChange={event => setMobile(event.target.value)}/></label><div className="account-edit-actions"><button className="button button-dark" disabled={loading}>{loading ? 'SAVING…' : 'SAVE DETAILS'}</button><button type="button" className="text-link" onClick={() => setEditing(false)}>CANCEL</button></div></form>
      : <><div className="profile-fields"><div><span>FULL NAME</span><strong>{user.full_name}</strong></div><div><span>EMAIL ADDRESS</span><strong>{user.email}</strong></div><div><span>MOBILE NUMBER</span><strong>{user.mobile}</strong></div></div><p className="account-hint">Your details are managed by your Stillform account.</p><button className="account-inline-link" onClick={() => setEditing(true)}>EDIT PROFILE <ArrowRight size={14}/></button></>}
    <Link className="account-inline-link" to="/account/addresses">VIEW SAVED ADDRESSES <ArrowRight size={14}/></Link></div>
}

type AddressForm = Omit<Address, 'id'>
const emptyAddress = (name = '', mobile = ''): AddressForm => ({ label: 'Home', full_name: name, mobile, house_number: '', street: '', area: '', city: '', state: '', pin_code: '', delivery_instructions: '', is_default: false })

export function AddressesPage() {
  const { user } = useAuth()
  const [addresses, setAddresses] = useState<Address[]>([])
  const [draft, setDraft] = useState<AddressForm>(emptyAddress(user?.full_name, user?.mobile))
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  const loadAddresses = useCallback(async () => {
    setLoading(true); setError('')
    try { setAddresses(await customerApi.listAddresses()) }
    catch (reason) { setError(message(reason)) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void loadAddresses() }, [loadAddresses, attempt])

  const openAdd = () => { setEditingId(null); setDraft(emptyAddress(user?.full_name, user?.mobile)); setFormOpen(true); setError('') }
  const openEdit = (address: Address) => { setEditingId(address.id); setDraft({ ...address }); setFormOpen(true); setError('') }
  const saveAddress = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError('')
    try {
      if (editingId) await customerApi.updateAddress(editingId, draft)
      else await customerApi.createAddress(draft)
      setFormOpen(false); await loadAddresses()
    } catch (reason) { setError(message(reason)) }
    finally { setSaving(false) }
  }
  const deleteAddress = async (id: string) => {
    setError('')
    try { await customerApi.deleteAddress(id); await loadAddresses() }
    catch (reason) { setError(message(reason)) }
  }
  const set = (field: keyof AddressForm, value: string | boolean) => setDraft(current => ({ ...current, [field]: value }))

  return <div className="account-card"><div className="account-card-heading"><div><span className="eyebrow">READY WHEN YOU ARE</span><h2>Saved addresses</h2></div><button className="account-add-button" onClick={openAdd}>+ ADD ADDRESS</button></div>
    {error && <p className="account-api-message account-api-error" role="alert">{error} <button className="text-link" onClick={() => setAttempt(value => value + 1)}>RETRY</button></p>}
    {formOpen && <form className="address-form" onSubmit={saveAddress}><div className="address-form-title"><span className="eyebrow">{editingId ? 'UPDATE ADDRESS' : 'NEW ADDRESS'}</span></div><div className="address-form-grid">
      <label>Label<input required maxLength={40} value={draft.label} onChange={event => set('label', event.target.value)}/></label><label>Full name<input required minLength={2} value={draft.full_name} onChange={event => set('full_name', event.target.value)}/></label><label>Mobile number<input required type="tel" value={draft.mobile.replace('+91', '')} onChange={event => set('mobile', event.target.value)}/></label><label>House / flat number<input required value={draft.house_number} onChange={event => set('house_number', event.target.value)}/></label><label>Street<input required value={draft.street} onChange={event => set('street', event.target.value)}/></label><label>Area<input required value={draft.area} onChange={event => set('area', event.target.value)}/></label><label>City<input required value={draft.city} onChange={event => set('city', event.target.value)}/></label><label>State<input required value={draft.state} onChange={event => set('state', event.target.value)}/></label><label>PIN code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={draft.pin_code} onChange={event => set('pin_code', event.target.value)}/></label><label className="address-instructions">Delivery instructions<input maxLength={500} value={draft.delivery_instructions ?? ''} onChange={event => set('delivery_instructions', event.target.value)}/></label></div><label className="address-default-check"><input type="checkbox" checked={draft.is_default} onChange={event => set('is_default', event.target.checked)}/> Make this my default address</label><div className="account-edit-actions"><button className="button button-dark" disabled={saving}>{saving ? 'SAVING…' : 'SAVE ADDRESS'}</button><button type="button" className="text-link" onClick={() => setFormOpen(false)}>CANCEL</button></div></form>}
    {loading ? <div className="catalog-state" role="status">Loading saved addresses…</div> : addresses.length ? <div className="address-grid">{addresses.map(address => <article className="address-card" key={address.id}><div className="address-label-row"><span>{address.label}</span>{address.is_default && <small>DEFAULT</small>}</div><strong>{address.full_name}</strong><p>{address.house_number}, {address.street}<br/>{address.area}<br/>{address.city}, {address.state} {address.pin_code}</p><span>{address.mobile}</span>{address.delivery_instructions && <small>{address.delivery_instructions}</small>}<div className="address-actions"><button onClick={() => openEdit(address)}>EDIT ADDRESS <ArrowRight size={13}/></button><button onClick={() => void deleteAddress(address.id)}>REMOVE</button></div></article>)}</div> : <div className="account-empty"><span className="eyebrow">NO SAVED ADDRESSES</span><p>Add a delivery address to keep it ready for a future order.</p></div>}
  </div>
}

export function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true); setError('')
    customerApi.listOrders().then(items => { if (active) setOrders(items) }).catch(reason => { if (active) setError(message(reason)) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [attempt])
  return <div className="account-card"><div className="account-card-heading"><div><span className="eyebrow">A LOOK BACK</span><h2>My orders</h2></div></div>
    {error && <p className="account-api-message account-api-error" role="alert">{error} <button className="text-link" onClick={() => setAttempt(value => value + 1)}>RETRY</button></p>}
    {loading ? <div className="catalog-state" role="status">Loading your orders…</div> : orders.length ? <div className="order-list">{orders.map(order => <article className="order-card" key={order.id}><div className="order-head"><div><span>ORDER {order.order_number}</span><small>Placed {new Date(order.created_at).toLocaleDateString('en-IN')}</small></div><span className="order-status">{order.status.replaceAll('_', ' ')}</span></div><div className="order-body"><div className="order-product-mark"><Package size={21}/></div><div className="order-product"><strong>{order.items.map(item => item.product_name).join(', ')}</strong><span>{order.items.map(item => [item.size, item.colour, `×${item.quantity}`].filter(Boolean).join(' ')).join(' · ')}</span></div><strong className="order-total">₹{Number(order.total).toLocaleString('en-IN')}</strong></div></article>)}</div> : <div className="account-empty"><span className="eyebrow">NO ORDERS YET</span><p>Your order history will appear here when you place an order.</p><Link className="account-inline-link" to="/collections/full-sleeve">EXPLORE THE COLLECTIONS <ArrowRight size={14}/></Link></div>}
  </div>
}
