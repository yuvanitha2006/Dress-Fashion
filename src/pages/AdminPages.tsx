import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, Box, Check, CircleAlert, ImagePlus, LogOut, PackagePlus, Pencil, Plus, RefreshCw, Save, Search, ShieldCheck, Tag, Trash2, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { adminApi, type AdminDashboard, type ApiProduct, type Category } from '../lib/api'

const message = (reason: unknown) => reason instanceof Error ? reason.message : 'The request could not be completed.'

export function AdminProtectedRoute() {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading) return <main className="admin-state">Checking administrator session…</main>
  if (user?.role !== 'admin') return <Navigate to="/admin/login" state={{ from: location }} replace/>
  return <Outlet/>
}

function AdminFrame({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [loggingOut, setLoggingOut] = useState(false)
  const logout = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try { await signOut() } finally { navigate('/admin/login', { replace: true }) }
  }
  return <main className="admin-shell">
    <header className="admin-topbar"><Link to="/" className="admin-brand">stillform<span>®</span><small>STORE STUDIO</small></Link><nav aria-label="Store administration"><NavLink to="/admin" end>Overview</NavLink><NavLink to="/admin/products">Products</NavLink></nav><div className="admin-owner"><span>{user?.full_name}</span><button onClick={() => void logout()} disabled={loggingOut} aria-label="Log out of admin"><LogOut size={16}/><span>Sign out</span></button></div></header>
    <div className="admin-main">{children}</div>
    <footer className="admin-footer"><ShieldCheck size={15}/> Administrator controls are protected by the Stillform API.</footer>
  </main>
}

export function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true); setError('')
    adminApi.dashboard().then(value => { if (active) setData(value) }).catch(reason => { if (active) setError(message(reason)) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [attempt])
  return <AdminFrame><div className="admin-page-heading"><div><span className="eyebrow">YOUR STORE, AT A GLANCE</span><h1>Good morning.</h1><p>A clear view of what’s in your Stillform studio.</p></div><Link to="/admin/products/new" className="admin-primary"><PackagePlus size={18}/> Add a product</Link></div>
    {error && <div className="admin-alert" role="alert"><CircleAlert size={18}/><span>{error}</span><button onClick={() => setAttempt(value => value + 1)}>Retry</button></div>}
    {loading ? <div className="admin-state">Loading live store data…</div> : data && <>
      <section className="admin-metrics" aria-label="Store metrics">
        <Metric icon={<Box/>} label="All products" value={data.total_products}/><Metric icon={<Check/>} label="Active products" value={data.active_products}/><Metric icon={<CircleAlert/>} label="Low-stock products" value={data.low_stock_products} note="5 or fewer per variant"/><Metric icon={<Tag/>} label="Categories" value={data.total_categories}/>
      </section>
      <section className="admin-panel admin-recent"><div className="admin-panel-title"><div><span className="eyebrow">THE LATEST CHANGES</span><h2>Recent product updates</h2></div><Link to="/admin/products">MANAGE PRODUCTS <ArrowRight size={15}/></Link></div>
        {data.recent_updates.length ? <div className="admin-recent-list">{data.recent_updates.map(product => <Link key={product.id} to={`/admin/products/${product.id}`} className="admin-recent-row"><span className="admin-product-icon"><Box size={18}/></span><span><strong>{product.name}</strong><small>{product.is_active ? 'Active in store' : 'Archived'} · Updated {new Date(product.updated_at).toLocaleDateString()}</small></span><ArrowRight size={16}/></Link>)}</div> : <div className="admin-empty"><PackagePlus size={22}/><strong>Your catalog starts here.</strong><span>Add your first product to see updates and stock at a glance.</span><Link to="/admin/products/new" className="text-link">ADD FIRST PRODUCT <ArrowRight size={14}/></Link></div>}
      </section>
      <div className="admin-dashboard-actions"><Link to="/admin/products"><Box size={19}/><span><strong>Manage products</strong><small>Edit catalog, variants and inventory.</small></span><ArrowRight size={17}/></Link><Link to="/admin/products?categories=1"><Tag size={19}/><span><strong>Manage categories</strong><small>Organize Full Sleeve and Half Sleeve collections.</small></span><ArrowRight size={17}/></Link></div>
    </>}
  </AdminFrame>
}

function Metric({ icon, label, value, note }: { icon: React.ReactNode; label: string; value: number; note?: string }) {
  return <article className="admin-metric"><span className="admin-metric-icon">{icon}</span><span className="eyebrow">{label}</span><strong>{value.toLocaleString()}</strong>{note && <small>{note}</small>}</article>
}

type ProductDraft = { category_id: string; collection: string; name: string; slug: string; description: string; is_active: boolean; is_featured: boolean; is_new_arrival: boolean; is_best_seller: boolean }
const emptyProduct: ProductDraft = { category_id: '', collection: '', name: '', slug: '', description: '', is_active: false, is_featured: false, is_new_arrival: false, is_best_seller: false }
type VariantDraft = { sku: string; size: string; colour: string; price: string; original_price: string; stock_quantity: string }
const emptyVariant: VariantDraft = { sku: '', size: '', colour: '', price: '', original_price: '', stock_quantity: '0' }
type VariantEdit = { price: string; original_price: string; stock_quantity: string; is_active: boolean }

export function AdminProductsPage() {
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<ApiProduct[]>([])
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(0)
  const [totalProducts, setTotalProducts] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState<ProductDraft>(emptyProduct)
  const [selected, setSelected] = useState<ApiProduct | null>(null)
  const [newVariant, setNewVariant] = useState<VariantDraft>(emptyVariant)
  const [variantEdits, setVariantEdits] = useState<Record<string, VariantEdit>>({})
  const [files, setFiles] = useState<File[]>([])
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [categoryDraft, setCategoryDraft] = useState({ name: '', slug: '', description: '' })
  const location = useLocation()
  const [manageCategoriesOpen, setManageCategoriesOpen] = useState(() => new URLSearchParams(location.search).get('categories') === '1')
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [categoryEditDraft, setCategoryEditDraft] = useState({ name: '', slug: '', description: '' })
  const navigate = useNavigate()
  const params = useParams()
  const editingId = params.productId

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [categoryRows, productResult] = await Promise.all([adminApi.listCategories(), adminApi.listProducts(search, page)])
      setCategories(categoryRows); setProducts(productResult.items); setPages(productResult.pagination.pages); setTotalProducts(productResult.pagination.total)
      if (editingId && editingId !== 'new') {
        const found = await adminApi.getProduct(editingId)
        selectProduct(found, categoryRows)
      }
    } catch (reason) { setError(message(reason)) }
    finally { setLoading(false) }
  }, [search, editingId, page])

  const selectProduct = (product: ApiProduct, categoryRows = categories) => {
    setSelected(product)
    const rootCategory = categoryRows.find(item => item.slug === product.collection_slug)
    setDraft({ category_id: product.category_id || rootCategory?.id || '', collection: product.collection_slug ?? '', name: product.name, slug: product.slug, description: product.description, is_active: product.is_active, is_featured: product.is_featured, is_new_arrival: product.is_new_arrival, is_best_seller: product.is_best_seller })
    setVariantEdits(Object.fromEntries(product.variants.map(variant => [variant.id, { price: String(variant.price), original_price: variant.original_price == null ? '' : String(variant.original_price), stock_quantity: String(variant.stock_quantity), is_active: variant.is_active }])))
    setFiles([]); setNotice(''); setError('')
  }

  useEffect(() => { void load() }, [load])
  const setField = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) => setDraft(current => ({ ...current, [key]: value }))
  const saveProduct = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setNotice('')
    if (!categories.some(category => category.id === draft.category_id && category.is_active)) { setError('Choose an active product category before saving.'); return }
    if (draft.collection !== 'full-sleeve' && draft.collection !== 'half-sleeve') { setError('Choose Full Sleeve or Half Sleeve as the collection.'); return }
    setSaving(true)
    try {
      const payload = { ...draft, collection: draft.collection as 'full-sleeve' | 'half-sleeve', name: draft.name.trim(), slug: draft.slug.trim() || draft.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') }
      const product = selected ? await adminApi.updateProduct(selected.id, payload) : await adminApi.createProduct(payload)
      setSelected(product); setDraft(current => ({ ...current, slug: product.slug }))
      let position = selected?.images.length ?? 0
      for (const file of files) {
        const uploaded = await adminApi.uploadImage(file)
        await adminApi.attachImage(product.id, { image_url: uploaded.image_url, alt_text: product.name, position, is_primary: position === 0 })
        position += 1
      }
      setFiles([]); setNotice(files.length ? 'Product saved and images uploaded.' : 'Product details saved.')
      navigate(`/admin/products/${product.id}`, { replace: true })
      await load()
    } catch (reason) { setError(message(reason)) }
    finally { setSaving(false) }
  }
  const saveNewVariant = async (event: FormEvent) => {
    event.preventDefault(); if (!selected) return
    setSaving(true); setError(''); setNotice('')
    try {
      const variant = await adminApi.createVariant(selected.id, { sku: newVariant.sku.trim(), size: newVariant.size.trim(), colour: newVariant.colour.trim(), price: Number(newVariant.price), original_price: newVariant.original_price ? Number(newVariant.original_price) : null, stock_quantity: Number(newVariant.stock_quantity) })
      const updated = { ...selected, variants: [...selected.variants, variant] }
      selectProduct(updated); setNewVariant(emptyVariant); setNotice('Size and colour variant added.')
      setProducts(current => current.map(item => item.id === updated.id ? updated : item))
    } catch (reason) { setError(message(reason)) }
    finally { setSaving(false) }
  }
  const saveVariant = async (variantId: string) => {
    if (!selected) return
    const edit = variantEdits[variantId]
    setSaving(true); setError(''); setNotice('')
    try {
      const variant = await adminApi.updateVariant(selected.id, variantId, { price: Number(edit.price), original_price: edit.original_price ? Number(edit.original_price) : null, stock_quantity: Number(edit.stock_quantity), is_active: edit.is_active })
      const updated = { ...selected, variants: selected.variants.map(item => item.id === variantId ? variant : item) }
      setSelected(updated); setProducts(current => current.map(item => item.id === updated.id ? updated : item)); setNotice('Variant and stock updated.')
    } catch (reason) { setError(message(reason)) }
    finally { setSaving(false) }
  }
  const archive = async (product: ApiProduct) => {
    setSaving(true); setError('')
    try { await adminApi.archiveProduct(product.id); setSelected(null); setDraft(emptyProduct); navigate('/admin/products', { replace: true }); setNotice(`${product.name} has been archived.`); await load() }
    catch (reason) { setError(message(reason)) }
    finally { setSaving(false) }
  }
  const saveCategory = async () => {
    setSaving(true); setError('')
    try {
      const created = await adminApi.createCategory({ ...categoryDraft, name: categoryDraft.name.trim(), description: categoryDraft.description.trim(), slug: categoryDraft.slug.trim() || categoryDraft.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''), parent_id: null })
      setCategories(current => [...current, created]); setDraft(current => ({ ...current, category_id: created.id })); setCategoryDraft({ name: '', slug: '', description: '' }); setCategoryOpen(false); setNotice('Category created and selected for this product.')
    } catch (reason) { setError(message(reason)) }
    finally { setSaving(false) }
  }
  const startEditCategory = (category: Category) => {
    setEditingCategory(category); setCategoryEditDraft({ name: category.name, slug: category.slug, description: category.description ?? '' })
  }
  const saveEditedCategory = async () => {
    if (!editingCategory) return
    setSaving(true); setError(''); setNotice('')
    try {
      const updated = await adminApi.updateCategory(editingCategory.id, { ...categoryEditDraft, description: categoryEditDraft.description || null })
      setCategories(current => current.map(category => category.id === updated.id ? updated : category)); setEditingCategory(null); setNotice('Category updated in PostgreSQL.')
    } catch (reason) { setError(message(reason)) }
    finally { setSaving(false) }
  }
  const toggleCategory = async (category: Category) => {
    setSaving(true); setError(''); setNotice('')
    try {
      if (category.is_active) await adminApi.archiveCategory(category.id)
      else await adminApi.updateCategory(category.id, { is_active: true })
      setCategories(current => current.map(item => item.id === category.id ? { ...item, is_active: !category.is_active } : item))
      if (category.is_active && draft.category_id === category.id) setDraft(current => ({ ...current, category_id: '' }))
      setNotice(category.is_active ? `${category.name} has been deactivated.` : `${category.name} has been reactivated.`)
    } catch (reason) { setError(message(reason)) }
    finally { setSaving(false) }
  }
  const startNew = () => { setSelected(null); setDraft(emptyProduct); setFiles([]); setNewVariant(emptyVariant); setNotice(''); setError(''); navigate('/admin/products/new') }

  return <AdminFrame><div className="admin-page-heading"><div><span className="eyebrow">YOUR CATALOG</span><h1>Products & inventory</h1><p>Create products, maintain variants and keep stock current.</p></div><button className="admin-primary" onClick={startNew}><Plus size={18}/> New product</button></div>
    {error && <div className="admin-alert" role="alert"><CircleAlert size={18}/><span>{error}</span></div>}{notice && <div className="admin-notice" role="status"><Check size={17}/>{notice}</div>}
    <div className="admin-products-layout">
      <section className="admin-panel admin-products-list"><div className="admin-panel-title"><div><span className="eyebrow">LIVE CATALOG DATA</span><h2>Products <small>{totalProducts}</small></h2></div><button className="admin-icon-button" onClick={() => void load()} aria-label="Refresh products"><RefreshCw size={16}/></button></div>
        <label className="admin-search"><Search size={17}/><input value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} placeholder="Search products" aria-label="Search products"/></label>
        {loading ? <div className="admin-state">Loading products…</div> : products.length ? <><div className="admin-product-list">{products.map(product => {
          const low = product.variants.some(variant => variant.is_active && variant.stock_quantity <= 5)
          return <button key={product.id} className={`admin-product-row ${selected?.id === product.id ? 'selected' : ''}`} onClick={() => { selectProduct(product); navigate(`/admin/products/${product.id}`, { replace: true }) }}><span className="admin-product-thumb">{product.images[0] ? <img src={product.images[0].image_url} alt=""/> : <Box size={17}/>}</span><span className="admin-product-row-copy"><strong>{product.name}</strong><small>{product.category.name} · {product.variants.length} variants</small></span><span className={`admin-pill ${!product.is_active ? 'muted' : low ? 'low' : ''}`}>{!product.is_active ? 'Archived' : low ? 'Low stock' : 'Active'}</span></button>
        })}</div>{pages > 1 && <div className="admin-pagination"><span>{totalProducts} products · page {page} of {pages}</span><button disabled={page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}>Previous</button><button disabled={page >= pages} onClick={() => setPage(value => Math.min(pages, value + 1))}>Next</button></div>}</> : <div className="admin-empty compact"><Box size={22}/><strong>{search ? 'No matching products' : 'No products yet'}</strong><span>{search ? 'Try another search.' : 'Start with a product for either collection.'}</span>{!search && <button className="text-link" onClick={startNew}>ADD A PRODUCT <ArrowRight size={14}/></button>}</div>}
      </section>
      <section className="admin-panel admin-editor-panel">
        {(!selected && !editingId && location.pathname !== '/admin/products/new') ? <div className="admin-editor-empty"><Pencil size={23}/><h2>Choose a product to edit</h2><p>Or create a new product to get your collection moving.</p><button className="admin-secondary" onClick={startNew}><Plus size={16}/> Create product</button></div> : <>
          <div className="admin-panel-title"><div><span className="eyebrow">{selected ? 'PRODUCT DETAILS' : 'NEW PRODUCT'}</span><h2>{selected ? 'Edit product' : 'Create a product'}</h2></div>{selected && <button className="admin-icon-button" onClick={() => void archive(selected)} disabled={saving} title="Archive product" aria-label="Archive product"><Trash2 size={17}/></button>}</div>
          <form className="admin-form" onSubmit={saveProduct}>
            <label>Product name<input required maxLength={180} value={draft.name} onChange={event => { setField('name', event.target.value); if (!selected) setField('slug', event.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')) }} placeholder="e.g. The Everyday Long Sleeve"/></label>
            <div className="admin-form-row"><label>URL slug<input required maxLength={200} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={draft.slug} onChange={event => setField('slug', event.target.value)} placeholder="everyday-long-sleeve"/></label><label>Collection<select required value={draft.collection} onChange={event => setField('collection', event.target.value)}><option value="">Choose collection</option><option value="full-sleeve">Full Sleeve Collection</option><option value="half-sleeve">Half Sleeve Collection</option></select></label></div>
            <label>Product category<select required value={draft.category_id} onChange={event => setField('category_id', event.target.value)}><option value="">Choose category</option>{categories.filter(category => category.is_active).map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
            {!categories.some(category => category.is_active) && <p className="admin-category-empty-hint">No active categories are saved yet. Add one here; it will be saved to the store database.</p>}
            <button type="button" className="admin-inline-action" onClick={() => setCategoryOpen(!categoryOpen)}><Tag size={15}/>{categoryOpen ? 'Close category form' : 'Add a category'}</button>
            {categoryOpen && <div className="admin-category-form"><label>Category name<input value={categoryDraft.name} onChange={event => setCategoryDraft({ ...categoryDraft, name: event.target.value })}/></label><label>Slug<input value={categoryDraft.slug} onChange={event => setCategoryDraft({ ...categoryDraft, slug: event.target.value })} placeholder="auto from name"/></label><label>Description<input value={categoryDraft.description} onChange={event => setCategoryDraft({ ...categoryDraft, description: event.target.value })} placeholder="Optional"/></label><button type="button" className="admin-secondary" disabled={saving || !categoryDraft.name.trim()} onClick={() => void saveCategory()}><Plus size={15}/> Save category</button></div>}
            <button type="button" className="admin-inline-action" onClick={() => setManageCategoriesOpen(open => !open)}><Pencil size={14}/>{manageCategoriesOpen ? 'Close category manager' : 'Manage categories'}</button>
            {manageCategoriesOpen && <div className="admin-category-manager">{categories.length ? categories.map(category => editingCategory?.id === category.id ? <div className="admin-category-edit" key={category.id}><input aria-label="Category name" value={categoryEditDraft.name} onChange={event => setCategoryEditDraft({ ...categoryEditDraft, name: event.target.value })}/><input aria-label="Category slug" value={categoryEditDraft.slug} onChange={event => setCategoryEditDraft({ ...categoryEditDraft, slug: event.target.value })}/><input aria-label="Category description" value={categoryEditDraft.description} onChange={event => setCategoryEditDraft({ ...categoryEditDraft, description: event.target.value })}/><button type="button" className="admin-icon-button" onClick={() => void saveEditedCategory()} disabled={saving} aria-label="Save category"><Save size={15}/></button><button type="button" className="admin-icon-button" onClick={() => setEditingCategory(null)} aria-label="Cancel category edit"><X size={15}/></button></div> : <div className="admin-category-item" key={category.id}><span><strong>{category.name}</strong><small>{category.slug} · {category.is_active ? 'Active' : 'Inactive'}</small></span><button type="button" onClick={() => startEditCategory(category)} aria-label={`Edit ${category.name}`}><Pencil size={14}/></button><button type="button" onClick={() => void toggleCategory(category)} disabled={saving} aria-label={`${category.is_active ? 'Deactivate' : 'Activate'} ${category.name}`}><span>{category.is_active ? 'Deactivate' : 'Activate'}</span></button></div>) : <p className="admin-empty-copy">No categories are in the database yet.</p>}</div>}
            <label>Description<textarea rows={4} maxLength={10000} value={draft.description} onChange={event => setField('description', event.target.value)} placeholder="Fabric, fit and care details"/></label>
            <div className="admin-toggles"><label><input type="checkbox" checked={draft.is_active} onChange={event => setField('is_active', event.target.checked)}/> Active in storefront</label><label><input type="checkbox" checked={draft.is_new_arrival} onChange={event => setField('is_new_arrival', event.target.checked)}/> New arrival</label><label><input type="checkbox" checked={draft.is_best_seller} onChange={event => setField('is_best_seller', event.target.checked)}/> Best seller</label><label><input type="checkbox" checked={draft.is_featured} onChange={event => setField('is_featured', event.target.checked)}/> Featured product</label></div>
            <label className="admin-upload"> <ImagePlus size={19}/><span><strong>Add product photos</strong><small>JPG, PNG or WebP · up to 5 MB each. Stored in configured Cloudinary.</small></span><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={event => setFiles(Array.from(event.target.files ?? []))}/></label>
            {files.length > 0 && <div className="admin-file-list">{files.map(file => <span key={`${file.name}-${file.size}`}>{file.name}<button type="button" onClick={() => setFiles(current => current.filter(item => item !== file))} aria-label={`Remove ${file.name}`}><X size={14}/></button></span>)}</div>}
            {selected?.images.length ? <div className="admin-image-grid">{selected.images.map(image => <img key={image.id} src={image.image_url} alt={image.alt_text || selected.name}/>)}</div> : null}
            <button className="admin-primary admin-save" disabled={saving}>{saving ? 'Saving…' : <><Save size={17}/>{selected ? (draft.is_active ? 'Save & publish' : 'Save changes') : 'Save as draft'}</>}</button>
          </form>
          {selected && <section className="admin-variants"><div className="admin-subheading"><div><span className="eyebrow">SIZE × COLOUR</span><h3>Variants & stock</h3></div><span>{selected.variants.length} variants</span></div>
            {selected.variants.map(variant => { const edit = variantEdits[variant.id]; return <div className="admin-variant-row" key={variant.id}><div className="admin-variant-name"><strong>{variant.size} · {variant.colour}</strong><small>{variant.sku}</small></div><label>Sell ₹<input inputMode="decimal" type="number" min="0.01" step="0.01" value={edit?.price ?? ''} onChange={event => setVariantEdits(current => ({ ...current, [variant.id]: { ...current[variant.id], price: event.target.value } }))}/></label><label>Was ₹<input inputMode="decimal" type="number" min="0.01" step="0.01" value={edit?.original_price ?? ''} onChange={event => setVariantEdits(current => ({ ...current, [variant.id]: { ...current[variant.id], original_price: event.target.value } }))}/></label><label>Units<input inputMode="numeric" type="number" min="0" step="1" value={edit?.stock_quantity ?? ''} onChange={event => setVariantEdits(current => ({ ...current, [variant.id]: { ...current[variant.id], stock_quantity: event.target.value } }))}/></label><button className="admin-icon-button" onClick={() => void saveVariant(variant.id)} disabled={saving} aria-label={`Save ${variant.size} ${variant.colour} inventory`}><Save size={16}/></button></div> })}
            <form className="admin-new-variant" onSubmit={saveNewVariant}><span className="eyebrow">ADD A SIZE & COLOUR</span><div className="admin-variant-new-grid"><label>SKU<input required value={newVariant.sku} onChange={event => setNewVariant({ ...newVariant, sku: event.target.value })} placeholder="TEE-OLIVE-M"/></label><label>Size<input required value={newVariant.size} onChange={event => setNewVariant({ ...newVariant, size: event.target.value })} placeholder="M"/></label><label>Colour<input required value={newVariant.colour} onChange={event => setNewVariant({ ...newVariant, colour: event.target.value })} placeholder="Olive"/></label><label>Selling ₹<input required type="number" min="0.01" step="0.01" value={newVariant.price} onChange={event => setNewVariant({ ...newVariant, price: event.target.value })}/></label><label>Original ₹<input type="number" min="0.01" step="0.01" value={newVariant.original_price} onChange={event => setNewVariant({ ...newVariant, original_price: event.target.value })}/></label><label>Units<input required type="number" min="0" step="1" value={newVariant.stock_quantity} onChange={event => setNewVariant({ ...newVariant, stock_quantity: event.target.value })}/></label></div><button className="admin-secondary" disabled={saving}><Plus size={16}/> Add variant</button></form>
            <div className="admin-preview"><span className="eyebrow">STOREFRONT PREVIEW</span><div><span>{selected.is_active ? 'VISIBLE IN STORE' : 'DRAFT · ONLY VISIBLE TO YOUR TEAM'} · {selected.category.name}</span><h3>{draft.name || selected.name}</h3><p>{draft.description || 'Add a product description to help customers get to know this piece.'}</p><strong>{selected.variants.length ? `From ₹${Math.min(...selected.variants.map(variant => variant.price)).toLocaleString('en-IN')}` : 'Add size and colour options to set a selling price'}</strong>{selected.is_active && <Link to={`/products/${selected.slug}`} target="_blank" className="text-link">OPEN PRODUCT PAGE <ArrowRight size={14}/></Link>}{!selected.is_active && <span className="admin-preview-hint">Review this draft, add variants and photos, then turn on “Active in storefront” when it’s ready.</span>}</div></div>
          </section>}
        </>}
      </section>
    </div>
  </AdminFrame>
}
