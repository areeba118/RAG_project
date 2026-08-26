/*
 * SearchPage.jsx — Step 3 of the multi-brand clothing search guide.
 *
 * Talks to the FastAPI endpoint in your clothing-search `api.py`:
 *   GET /search?q=<free text>
 *   -> { query, filters_detected, total_results, results_by_brand }
 *
 * Right now results_by_brand will only ever contain "Outfitters" (that's
 * the only scraper you've built so far) — but nothing here assumes that.
 * When you add brand #2, #3... their sections just start appearing
 * automatically, since the backend already groups by brand.
 *
 * Drop this + SearchPage.css into your Vite React app (e.g.
 * clothing-search/frontend/src/), then render <SearchPage /> from App.jsx.
 * Needs: npm install axios
 */
import { useState, useRef } from 'react';
import axios from 'axios';
import './SearchPage.css';

const API_BASE = 'http://127.0.0.1:8000';

const EXAMPLE_QUERIES = [
  'jeans 32 straight fit',
  'jeans 32 straight fit outfitters',
  'baggy jeans 34',
];

const FILTER_ICONS = {
  category: '📦',
  size: '📏',
  fit: '✂️',
  brand: '🏷️',
};

function ProductCard({ product }) {
  return (
    <a
      href={product.product_url}
      target="_blank"
      rel="noreferrer"
      className="product-card"
    >
      <div className="product-image-wrap">
        {product.image_url ? (
          <img src={product.image_url} alt={product.title} className="product-image" loading="lazy" />
        ) : (
          <div className="product-image product-image-fallback">No image</div>
        )}
        <span className="product-stitch-tag" aria-hidden="true" />
      </div>
      <div className="product-info">
        <p className="product-title">{product.title}</p>
        <p className="product-price">
          {product.currency === 'PKR' ? 'Rs. ' : `${product.currency} `}
          {Number(product.price).toLocaleString()}
        </p>
        <p className="product-meta">
          {[product.size && `Size ${product.size}`, product.fit].filter(Boolean).join(' · ') || '—'}
        </p>
      </div>
    </a>
  );
}

function ResultsSkeleton() {
  return (
    <div className="product-grid">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="product-card product-card-skeleton" />
      ))}
    </div>
  );
}

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [resultsByBrand, setResultsByBrand] = useState({});
  const [detectedFilters, setDetectedFilters] = useState(null);
  const [totalResults, setTotalResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const inputRef = useRef(null);

  const runSearch = async (searchText) => {
    const trimmed = searchText.trim();
    if (!trimmed) return;

    setLoading(true);
    setError('');
    try {
      const res = await axios.get(`${API_BASE}/search`, { params: { q: trimmed } });
      setResultsByBrand(res.data.results_by_brand || {});
      setDetectedFilters(res.data.filters_detected || null);
      setTotalResults(res.data.total_results ?? null);
      setHasSearched(true);
    } catch (err) {
      console.error('Search failed', err);
      setError(
        err.response?.data?.detail ||
          'Could not reach the search API. Is uvicorn running on port 8000?'
      );
      setResultsByBrand({});
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch(query);
  };

  const handleExampleClick = (example) => {
    setQuery(example);
    runSearch(example);
    inputRef.current?.focus();
  };

  const brandNames = Object.keys(resultsByBrand);
  const activeFilters = detectedFilters
    ? Object.entries(detectedFilters).filter(([, v]) => Boolean(v))
    : [];

  return (
    <div className="search-page">
      <header className="search-header">
        <span className="search-eyebrow">Multi-brand search</span>
        <h1>Find it, from every closet you scraped.</h1>
        <p className="search-subtitle">
          Type what you're after — a category, a size, a fit, optionally a brand — and this
          searches every brand's catalog you've imported into one shared table.
        </p>
      </header>

      <form onSubmit={handleSubmit} className="search-bar">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='Try "jeans 32 straight fit" or "jeans 32 straight fit outfitters"'
          aria-label="Search products"
        />
        <button type="submit" disabled={loading || !query.trim()}>
          {loading ? 'Searching…' : 'Search'}
        </button>
      </form>

      <div className="example-row">
        {EXAMPLE_QUERIES.map((ex) => (
          <button key={ex} type="button" className="example-chip" onClick={() => handleExampleClick(ex)}>
            {ex}
          </button>
        ))}
      </div>

      {error && <div className="search-error">⚠ {error}</div>}

      {activeFilters.length > 0 && (
        <div className="detected-filters">
          <span className="detected-filters-label">Detected:</span>
          {activeFilters.map(([key, value]) => (
            <span key={key} className={`filter-pill ${key === 'brand' ? 'filter-pill-brand' : ''}`}>
              {FILTER_ICONS[key] || ''} {value}
            </span>
          ))}
        </div>
      )}

      {loading && <ResultsSkeleton />}

      {!loading && hasSearched && brandNames.length === 0 && !error && (
        <div className="empty-state">
          <p className="empty-state-title">Nothing matched that search.</p>
          <p className="empty-state-sub">
            If you were expecting Outfitters results, make sure you've run{' '}
            <code>python outfitters_scraper.py</code> at least once so the table isn't empty.
          </p>
        </div>
      )}

      {!loading && !hasSearched && (
        <div className="empty-state">
          <p className="empty-state-title">Search above to see matching products.</p>
          <p className="empty-state-sub">Results will be grouped by brand as you add more scrapers.</p>
        </div>
      )}

      {!loading &&
        brandNames.map((brand) => (
          <section key={brand} className="brand-section">
            <div className="brand-heading-row">
              <h2 className="brand-heading">{brand}</h2>
              <span className="brand-count">{resultsByBrand[brand].length} item{resultsByBrand[brand].length === 1 ? '' : 's'}</span>
            </div>
            <div className="product-grid">
              {resultsByBrand[brand].map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        ))}

      {!loading && totalResults !== null && brandNames.length > 0 && (
        <p className="results-footer">{totalResults} total result{totalResults === 1 ? '' : 's'} across {brandNames.length} brand{brandNames.length === 1 ? '' : 's'}</p>
      )}
    </div>
  );
}