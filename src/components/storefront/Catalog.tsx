import Link from 'next/link'
import type { ProductCollection } from '../../payload-types'
import { getProducts } from '../../storefront/catalog'
import { parseCatalogFilters } from '../../storefront/utils'
import { ProductCard } from './ProductCard'
import { Filters } from './Filters'

type Params = Record<string, string | string[] | undefined>

const categories = [
  ['All Creations', ''],
  ['The Green Edit — Live Plants', 'live_plant'],
  ['Artificial Botanicals', 'artificial_plant'],
  ['The Glow Edit — Soy Candles', 'candle'],
  ['The Calm Duo', 'bundle'],
]

export async function Catalog({
  params,
  collection,
  search = false,
}: {
  params: Params
  collection?: ProductCollection
  search?: boolean
}) {
  const filters = parseCatalogFilters(params)
  const result = await getProducts({
    ...filters,
    collectionSlug: collection?.slug,
  })
  const path = search
    ? '/search'
    : collection
      ? `/collections/${collection.slug}`
      : '/collections/all'
  const pageHref = (page: number) => {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) {
      if (key === 'page' || value == null) continue
      for (const item of Array.isArray(value) ? value : [value])
        query.append(key, item)
    }
    query.set('page', String(page))
    return `${path}?${query}`
  }
  return (
    <main id="main" className="wrap section">
      <div className="catalog-heading">
        <div>
          <p className="eyebrow">
            {search ? 'Discover your ritual' : 'The curated catalog'}
          </p>
          <h1>
            {search
              ? 'Search the Collection'
              : collection?.title || 'Botanicals & Soy Lights'}
          </h1>
          <p>
            {collection?.description ||
              'Quiet accompaniments for work tables, sunny sills, and slow evenings.'}
          </p>
        </div>
        <aside className="truth">
          <strong>Our Simple Truth</strong>
          <p>
            <em>
              A touch of green that brings nature indoors. A gentle glow that
              adds warmth.
            </em>
          </p>
        </aside>
      </div>
      {!collection && !search && (
        <nav className="chips" aria-label="Product categories">
          {categories.map(([name, type]) => (
            <Link
              className={`chip ${(!filters.type && !type) || filters.type === type ? 'selected' : ''}`}
              key={name}
              href={type ? `/collections/all?type=${type}` : '/collections/all'}
            >
              {name}
            </Link>
          ))}
        </nav>
      )}
      <form className="catalog-layout" action={path} method="get">
        <Filters>
          <summary>
            Filters <span>＋</span>
          </summary>
          {filters.type && (
            <input type="hidden" name="type" value={filters.type} />
          )}
          <div className="filter-group">
            <label htmlFor="catalog-query">Search</label>
            <input
              id="catalog-query"
              name="q"
              defaultValue={filters.q}
              placeholder="Plants, candles..."
              maxLength={100}
            />
          </div>
          <fieldset className="filter-group">
            <legend>Fulfilment &amp; city</legend>
            <label>
              <input
                type="radio"
                name="fulfilment"
                value="bengaluru_same_day"
                defaultChecked={filters.fulfilment === 'bengaluru_same_day'}
              />{' '}
              Live plant delivery
            </label>
            <label>
              <input
                type="radio"
                name="fulfilment"
                value="pan_india"
                defaultChecked={filters.fulfilment === 'pan_india'}
              />{' '}
              PAN India
            </label>
          </fieldset>
          <fieldset className="filter-group">
            <legend>Plant care &amp; sunlight</legend>
            {[
              ['low_light', 'Low light'],
              ['indirect_sun', 'Indirect sun'],
              ['bright_light', 'Bright light'],
            ].map(([value, name]) => (
              <label key={value}>
                <input
                  type="checkbox"
                  name="light"
                  value={value}
                  defaultChecked={filters.light?.includes(value)}
                />{' '}
                {name}
              </label>
            ))}
            <label>
              <input
                type="checkbox"
                name="petSafe"
                value="true"
                defaultChecked={filters.petSafe}
              />{' '}
              Pet-safe foliage
            </label>
          </fieldset>
          <div className="filter-group">
            <label htmlFor="aroma">Aroma notes</label>
            <input
              id="aroma"
              name="aroma"
              defaultValue={filters.aroma?.[0]}
              placeholder="e.g. lavender fog"
            />
          </div>
          <div className="filter-group">
            <label htmlFor="finish">Vessel / planter finish</label>
            <input
              id="finish"
              name="finish"
              defaultValue={filters.finish?.[0]}
              placeholder="e.g. sandstone"
            />
          </div>
          <fieldset className="filter-group">
            <legend>Price (₹)</legend>
            <div className="price-inputs">
              <label>
                Min
                <input
                  type="number"
                  name="minPrice"
                  min="0"
                  max="999999999"
                  defaultValue={
                    filters.minPricePaise != null
                      ? filters.minPricePaise / 100
                      : ''
                  }
                />
              </label>
              <label>
                Max
                <input
                  type="number"
                  name="maxPrice"
                  min="0"
                  max="999999999"
                  defaultValue={
                    filters.maxPricePaise != null
                      ? filters.maxPricePaise / 100
                      : ''
                  }
                />
              </label>
            </div>
          </fieldset>
          <button className="button" type="submit">
            Apply filters
          </button>
          <Link className="clear-link" href={path}>
            Clear all
          </Link>
        </Filters>
        <div className="catalog-results">
          <div className="results-bar">
            <span>
              Showing {result.docs.length} of {result.totalDocs} creations
            </span>
            <label>
              Sort by{' '}
              <select
                name="sort"
                defaultValue={
                  filters.sort || (filters.q ? 'relevance' : 'newest')
                }
              >
                <option value="newest">Newest</option>
                <option value="relevance">Relevance</option>
                <option value="price_asc">Price: low to high</option>
                <option value="price_desc">Price: high to low</option>
              </select>
            </label>
            <button className="text-button" type="submit">
              Apply
            </button>
          </div>
          {result.docs.length ? (
            <div className="product-grid">
              {result.docs.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <h2>No creations found.</h2>
              <p>Try another search or clear the filters.</p>
              <Link className="text-link" href={path}>
                Clear filters →
              </Link>
            </div>
          )}
          {result.totalPages > 1 && (
            <nav className="pagination" aria-label="Catalog pages">
              {result.page > 1 && (
                <Link href={pageHref(result.page - 1)}>← Previous</Link>
              )}
              <span>
                Page {result.page} of {result.totalPages}
              </span>
              {result.page < result.totalPages && (
                <Link href={pageHref(result.page + 1)}>Next →</Link>
              )}
            </nav>
          )}
        </div>
      </form>
    </main>
  )
}
