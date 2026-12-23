import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package } from 'lucide-react';
import { getDashboardTopProducts } from '../../api/adminDashboardService';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import {
    DashboardSkeleton,
    DashboardErrorState,
    DashboardEmptyState,
} from './DashboardWidgetState';
import './TopSellingProducts.css';

const TOP_RANGES = [
    { key: '7d', label: '7D' },
    { key: '30d', label: '30D' },
    { key: '90d', label: '90D' },
    { key: 'this_year', label: 'YTD' },
];

function TopSellingProducts({ refreshKey }) {
    const navigate = useNavigate();
    const [range, setRange] = useState('30d');
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [retryTick, setRetryTick] = useState(0);

    useEffect(() => {
        let cancelled = false;

        const run = async () => {
            setLoading(true);
            setError('');
            try {
                const res = await getDashboardTopProducts({ range, limit: 5 });
                if (!cancelled) setProducts(res.results || []);
            } catch (err) {
                if (!cancelled) {
                    setError(err.response?.data?.error || 'Unable to load top products.');
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        run();
        return () => {
            cancelled = true;
        };
    }, [range, refreshKey, retryTick]);

    const fetchTopProducts = () => setRetryTick((t) => t + 1);

    return (
        <section className="top-selling-products">
            <div className="top-products-header">
                <div>
                    <span className="section-eyebrow">BESTSELLER LEADERS</span>
                    <h2>Top Performing Products</h2>
                </div>

                <div className="top-products-filters" role="group" aria-label="Top products range">
                    {TOP_RANGES.map((r) => (
                        <button
                            key={r.key}
                            type="button"
                            className={range === r.key ? 'active' : ''}
                            onClick={() => setRange(r.key)}
                        >
                            {r.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="top-products-body">
                {loading ? (
                    <DashboardSkeleton rows={4} />
                ) : error ? (
                    <DashboardErrorState message={error} onRetry={fetchTopProducts} />
                ) : !products.length ? (
                    <DashboardEmptyState message="No eligible product sales in this period." />
                ) : (
                    <div className="top-products-list">
                        {products.map((product) => (
                            <button
                                type="button"
                                className="top-product-item"
                                key={product.product_id}
                                onClick={() => navigate(`/admin/products/${product.product_id}`)}
                            >
                                <span className="top-product-rank">#{product.rank}</span>

                                <div className="top-product-image">
                                    {product.image ? (
                                        <img src={product.image} alt={product.name} />
                                    ) : (
                                        <Package size={16} />
                                    )}
                                </div>

                                <div className="top-product-info">
                                    <h3>{product.name}</h3>
                                    <span>
                                        {product.category} · {formatNumber(product.units_sold)} sold
                                    </span>
                                </div>

                                <strong>{formatCurrency(product.revenue)}</strong>
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <button
                type="button"
                className="view-all-products"
                onClick={() => navigate('/admin/products')}
            >
                VIEW ALL PRODUCTS →
            </button>
        </section>
    );
}

export default TopSellingProducts;
