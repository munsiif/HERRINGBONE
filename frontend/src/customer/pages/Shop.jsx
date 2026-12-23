import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, X, SlidersHorizontal } from 'lucide-react';
import { getStoreCategories, getStoreProducts } from '../../api/catalogService';
import ProductCard from '../components/ProductCard';
import './Shop.css';

function Shop() {
    const [searchParams, setSearchParams] = useSearchParams();

    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Controlled filter inputs synced with URL
    const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
    const activeCategory = searchParams.get('category') || '';
    const activeSort = searchParams.get('sort') || 'newest';
    const [minPrice, setMinPrice] = useState(searchParams.get('min_price') || '');
    const [maxPrice, setMaxPrice] = useState(searchParams.get('max_price') || '');
    const currentPage = Number(searchParams.get('page') || 1);
    const pageSize = 12;
    const totalPages = Math.ceil(totalCount / pageSize);

    useEffect(() => {
        getStoreCategories().then(setCategories).catch(() => {});
    }, []);

    useEffect(() => {
        const fetchCatalog = async () => {
            try {
                setLoading(true);
                setError('');
                const data = await getStoreProducts({
                    search: searchParams.get('search') || '',
                    category: activeCategory,
                    min_price: searchParams.get('min_price') || '',
                    max_price: searchParams.get('max_price') || '',
                    sort: activeSort,
                    page: currentPage,
                });
                setProducts(data.results || []);
                setTotalCount(data.count || 0);
            } catch {
                setError('Unable to load collection. Please try again.');
            } finally {
                setLoading(false);
            }
        };
        fetchCatalog();
    }, [searchParams, activeCategory, activeSort, currentPage]);

    const updateParams = (updates) => {
        const next = new URLSearchParams(searchParams);
        Object.entries(updates).forEach(([key, val]) => {
            if (val === '' || val === null || val === undefined) {
                next.delete(key);
            } else {
                next.set(key, String(val));
            }
        });
        setSearchParams(next);
    };

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        updateParams({ search: searchInput.trim(), page: 1 });
    };

    const handleClearSearch = () => {
        setSearchInput('');
        updateParams({ search: '', page: 1 });
    };

    const handlePriceApply = (e) => {
        e.preventDefault();
        updateParams({ min_price: minPrice.trim(), max_price: maxPrice.trim(), page: 1 });
    };

    const handleResetAll = () => {
        setSearchInput('');
        setMinPrice('');
        setMaxPrice('');
        setSearchParams({});
    };

    return (
        <div className="hb-shop-page">
            <div className="hb-shop-topbar">
                <div className="hb-shop-breadcrumbs">
                    <Link to="/">HOME</Link>
                    <span>/</span>
                    <strong>COLLECTION</strong>
                </div>
                <span className="hb-shop-count">{totalCount} PIECES AVAILABLE</span>
            </div>

            <header className="hb-shop-hero">
                <span>HERRINGBONE ARCHIVE</span>
                <h1>THE COLLECTION</h1>
                <p>Refined garments crafted from Savile Row &amp; Biella mills.</p>
            </header>

            <div className="hb-shop-controls">
                <form className="hb-shop-search" onSubmit={handleSearchSubmit}>
                    <Search size={16} />
                    <input
                        type="text"
                        placeholder="Search garments, fabrics, categories..."
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                    />
                    {searchInput && (
                        <button type="button" onClick={handleClearSearch} aria-label="Clear search">
                            <X size={16} />
                        </button>
                    )}
                    <button type="submit">SEARCH</button>
                </form>

                <div className="hb-shop-sort">
                    <SlidersHorizontal size={14} />
                    <select
                        value={activeSort}
                        onChange={(e) => updateParams({ sort: e.target.value, page: 1 })}
                    >
                        <option value="newest">Sort: Latest Arrivals</option>
                        <option value="price_asc">Price: Low to High</option>
                        <option value="price_desc">Price: High to Low</option>
                        <option value="name_asc">Name: A – Z</option>
                        <option value="name_desc">Name: Z – A</option>
                    </select>
                </div>
            </div>

            <div className="hb-shop-layout">
                {/* Filter Sidebar */}
                <aside className="hb-shop-filters">
                    <div className="hb-filter-block">
                        <h3>CATEGORIES</h3>
                        <button
                            type="button"
                            className={!activeCategory ? 'active' : ''}
                            onClick={() => updateParams({ category: '', page: 1 })}
                        >
                            All Categories
                        </button>
                        {categories.map((cat) => (
                            <button
                                key={cat.id}
                                type="button"
                                className={activeCategory === cat.slug ? 'active' : ''}
                                onClick={() => updateParams({ category: cat.slug, page: 1 })}
                            >
                                {cat.name}
                            </button>
                        ))}
                    </div>

                    <form className="hb-filter-block" onSubmit={handlePriceApply}>
                        <h3>PRICE RANGE (₹)</h3>
                        <div className="hb-price-inputs">
                            <input
                                type="number"
                                min="0"
                                placeholder="Min"
                                value={minPrice}
                                onChange={(e) => setMinPrice(e.target.value)}
                            />
                            <span>–</span>
                            <input
                                type="number"
                                min="0"
                                placeholder="Max"
                                value={maxPrice}
                                onChange={(e) => setMaxPrice(e.target.value)}
                            />
                        </div>
                        <button type="submit" className="hb-filter-apply">APPLY PRICE</button>
                    </form>

                    <button type="button" className="hb-filter-reset" onClick={handleResetAll}>
                        Reset All Filters
                    </button>
                </aside>

                {/* Product Grid */}
                <div className="hb-shop-main">
                    {loading ? (
                        <p className="hb-shop-status">Loading collection...</p>
                    ) : error ? (
                        <p className="hb-shop-status error">{error}</p>
                    ) : products.length === 0 ? (
                        <div className="hb-shop-empty">
                            <h3>No matching garments found</h3>
                            <p>Try clearing your search or adjusting your filters.</p>
                            <button type="button" onClick={handleResetAll}>View All Pieces</button>
                        </div>
                    ) : (
                        <>
                            <div className="hb-shop-grid">
                                {products.map((product) => (
                                    <ProductCard key={product.id} product={product} />
                                ))}
                            </div>

                            {totalPages > 1 && (
                                <div className="hb-shop-pagination">
                                    <button
                                        disabled={currentPage <= 1}
                                        onClick={() => updateParams({ page: currentPage - 1 })}
                                    >
                                        Previous
                                    </button>
                                    <span>Page {currentPage} of {totalPages}</span>
                                    <button
                                        disabled={currentPage >= totalPages}
                                        onClick={() => updateParams({ page: currentPage + 1 })}
                                    >
                                        Next
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

export default Shop;