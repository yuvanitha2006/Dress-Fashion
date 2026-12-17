import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowUpRight, SlidersHorizontal, X, ArrowRight } from 'lucide-react'
import Header from '../components/Header'
import Footer from '../components/Footer'
import ProductCard from '../components/ProductCard'
import { collections } from '../data/collections'
import { toStoreProduct, type Product } from '../data/products'
import { ApiError, catalogApi, type Category } from '../lib/api'

type SortMode = 'featured' | 'price-asc' | 'price-desc' | 'newest' | 'popular'

function serviceMessage(error: unknown) {
  return error instanceof ApiError ? error.message : 'The collection could not be loaded. Please try again.'
}

export default function CollectionPage() {
  const { slug = '' } = useParams()
  const collection = collections[slug as keyof typeof collections]
  const [category, setCategory] = useState('')
  const [size, setSize] = useState('')
  const [color, setColor] = useState('')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [sort, setSort] = useState<SortMode>('popular')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [categories, setCategories] = useState<Category[]>([])
  const [facets, setFacets] = useState<Product[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    setCategory(''); setSize(''); setColor(''); setMinPrice(''); setMaxPrice(''); setSort('popular'); setFiltersOpen(false)
    let active = true
    Promise.all([catalogApi.listCategories(), catalogApi.listProducts({ collection: slug, sort: 'popular', page_size: 100 })]).then(([nextCategories, page]) => {
      if (!active) return
      setCategories(nextCategories)
      setFacets(page.items.map(toStoreProduct))
    }).catch(reason => { if (active) setError(serviceMessage(reason)) })
    return () => { active = false }
  }, [slug, attempt])

  const query = useMemo(() => ({
    collection: slug,
    ...(category ? { category } : {}),
    ...(size ? { size } : {}),
    ...(color ? { colour: color } : {}),
    ...(minPrice !== '' ? { min_price: Number(minPrice) } : {}),
    ...(maxPrice !== '' ? { max_price: Number(maxPrice) } : {}),
    sort: sort === 'price-asc' ? 'price_asc' as const : sort === 'price-desc' ? 'price_desc' as const : sort === 'newest' ? 'newest' as const : 'popular' as const,
    page_size: 100,
  }), [slug, category, size, color, minPrice, maxPrice, sort])

  useEffect(() => {
    let active = true
    setLoading(true); setError('')
    catalogApi.listProducts(query).then(page => {
      if (!active) return
      setProducts(page.items.map(toStoreProduct))
      setTotal(page.pagination.total)
    }).catch(reason => { if (active) setError(serviceMessage(reason)) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [query, attempt])

  if (!collection) return <Navigate to="/not-found" replace/>

  const childCategories = categories.filter(item => item.is_active)
  const sizes = [...new Set(facets.flatMap(product => product.sizes))].sort((a, b) => a.localeCompare(b))
  const colors = [...new Set(facets.flatMap(product => product.colors.map(item => item.name)))].sort()
  const resetFilters = () => { setCategory(''); setSize(''); setColor(''); setMinPrice(''); setMaxPrice(''); setSort('popular') }
  const activeFilterCount = Number(Boolean(category)) + Number(Boolean(size)) + Number(Boolean(color)) + Number(minPrice !== '' || maxPrice !== '')

  return <><Header/><main className="collection-page enhanced-collection">
    <section className="collection-hero" style={{ backgroundImage: `linear-gradient(90deg,rgba(21,20,18,.58),rgba(21,20,18,.06)),url(${collection.image})` }}>
      <span className="eyebrow">THE STILLFORM COLLECTION · 0{collection.slug === 'full-sleeve' ? '1' : '2'}</span>
      <h1>{collection.title}<br/><em>Collection</em></h1><p>{collection.description}</p>
    </section>
    <div className="breadcrumbs"><Link to="/">HOME</Link><span>/</span><span>COLLECTIONS</span><span>/</span><span>{collection.title.toUpperCase()}</span></div>
    <div className="collection-intro"><div><span className="eyebrow">{collection.subtitle.toUpperCase()}</span><h2>Made for the everyday.</h2></div><p>Considered fits. Useful details.<br/>Find the piece that feels like you.</p></div>
    <section className={`catalog-controls ${filtersOpen ? 'filters-open' : ''}`} aria-label="Filter and sort products">
      <div className="catalog-controls-top"><button className="filter-toggle" onClick={() => setFiltersOpen(!filtersOpen)} aria-expanded={filtersOpen}><SlidersHorizontal size={15}/>{filtersOpen ? 'HIDE FILTERS' : 'FILTER & SORT'}{activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}</button><span className="results-count">{total} PIECES</span><label className="sort-control">SORT BY <select aria-label="Sort products" value={sort} onChange={event => setSort(event.target.value as SortMode)}><option value="featured">Featured</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="newest">Newest</option><option value="popular">Popularity</option></select></label></div>
      {filtersOpen && <div className="filter-panel">
        <label>PRICE RANGE <span className="price-inputs"><span>₹ <input aria-label="Minimum price" type="number" min="0" value={minPrice} onChange={event => setMinPrice(event.target.value)} placeholder="Min"/></span><span>—</span><span>₹ <input aria-label="Maximum price" type="number" min="0" value={maxPrice} onChange={event => setMaxPrice(event.target.value)} placeholder="Max"/></span></span></label>
        <label>CATEGORY <select aria-label="Filter by category" value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{childCategories.map(item => <option key={item.id} value={item.slug}>{item.name}</option>)}</select></label>
        <label>SIZE <select aria-label="Filter by size" value={size} onChange={event => setSize(event.target.value)}><option value="">All sizes</option>{sizes.map(item => <option key={item}>{item}</option>)}</select></label>
        <label>COLOUR <select aria-label="Filter by colour" value={color} onChange={event => setColor(event.target.value)}><option value="">All colours</option>{colors.map(item => <option key={item}>{item}</option>)}</select></label>
        {activeFilterCount > 0 && <button className="clear-filters" onClick={resetFilters}><X size={13}/> CLEAR ALL</button>}
      </div>}
    </section>
    {error ? <div className="empty-results catalog-error" role="alert"><span className="eyebrow">THE COLLECTION COULDN’T LOAD</span><p>{error}</p><button className="text-link" onClick={() => setAttempt(value => value + 1)}>TRY AGAIN <ArrowRight size={15}/></button></div>
      : loading ? <div className="catalog-state" role="status">Loading the collection…</div>
        : products.length > 0 ? <><div className="results-meta">Showing {products.length} of {total} pieces from the Stillform catalog.</div><div className="product-grid collection-products">{products.map(product => <ProductCard product={product} key={product.id}/>)}</div></>
          : <div className="empty-results"><span className="eyebrow">{total ? 'NO MATCHES IN THIS EDIT' : 'THE COLLECTION IS BEING PREPARED'}</span><p>{total ? 'Try widening your filters to find your fit.' : 'Products will appear here after they are added to the catalog.'}</p>{activeFilterCount > 0 && <button className="text-link" onClick={resetFilters}>CLEAR FILTERS <ArrowUpRight size={15}/></button>}</div>}
    <div className="collection-switch"><Link to="/collections/full-sleeve">← FULL SLEEVE</Link><span>THE EVERYDAY EDIT</span><Link to="/collections/half-sleeve">HALF SLEEVE →</Link></div>
  </main><Footer/></>
}
