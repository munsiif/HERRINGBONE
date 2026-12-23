import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    AlertTriangle,
    Boxes,
    CheckCircle2,
    IndianRupee,
    LayoutGrid,
    Package,
    RefreshCw,
    ShoppingBag,
    Star,
    TicketPercent,
    TrendingUp,
    Users,
    X,
} from 'lucide-react';

import reportsApi from '../../../api/adminReportsService';
import ReportsOverview from './components/ReportsOverview';
import SalesReports from './components/SalesReports';
import ProductReports from './components/ProductReports';
import CustomerReports from './components/CustomerReports';
import OrderReports from './components/OrderReports';
import InventoryReports from './components/InventoryReports';
import FinancialReports from './components/FinancialReports';
import CouponReports from './components/CouponReports';
import ReviewReports from './components/ReviewReports';
import ReportsFilters from './components/ReportsFilters';
import ReportsExport from './components/ReportsExport';

import './AdminReports.css';

const TABS = [
    { key: 'overview', label: 'Overview', icon: LayoutGrid },
    { key: 'sales', label: 'Sales', icon: TrendingUp },
    { key: 'products', label: 'Products', icon: Package },
    { key: 'customers', label: 'Customers', icon: Users },
    { key: 'orders', label: 'Orders', icon: ShoppingBag },
    { key: 'inventory', label: 'Inventory', icon: Boxes },
    { key: 'financial', label: 'Financial', icon: IndianRupee },
    { key: 'coupons', label: 'Coupons', icon: TicketPercent },
    { key: 'reviews', label: 'Reviews', icon: Star },
];

const INITIAL_FILTERS = {
    range: '30d',
    start_date: '',
    end_date: '',
    category_id: '',
    product_id: '',
    status: '',
    payment_method: '',
    coupon_id: '',
    search: '',
};

const FETCHERS = {
    overview: reportsApi.getOverviewReport,
    sales: reportsApi.getSalesReport,
    products: reportsApi.getProductsReport,
    customers: reportsApi.getCustomersReport,
    orders: reportsApi.getOrdersReport,
    inventory: reportsApi.getInventoryReport,
    financial: reportsApi.getFinancialReport,
    coupons: reportsApi.getCouponsReport,
    reviews: reportsApi.getReviewsReport,
};

function AdminReports() {
    const [activeTab, setActiveTab] = useState('overview');
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [filterOptions, setFilterOptions] = useState(null);

    // Tab-specific controls
    const [granularity, setGranularity] = useState('daily');
    const [performanceFilter, setPerformanceFilter] = useState('all');
    const [customerSegment, setCustomerSegment] = useState('all');
    const [stockStatus, setStockStatus] = useState('all');
    const [pages, setPages] = useState({});

    // Cache responses per (tab + query key) to prevent redundant fetches
    const cacheRef = useRef(new Map());
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [toast, setToast] = useState(null);

    const notify = useCallback((type, message) => {
        setToast({ type, message, id: Date.now() });
    }, []);

    useEffect(() => {
        if (!toast) return undefined;
        const timer = setTimeout(() => setToast(null), 4200);
        return () => clearTimeout(timer);
    }, [toast]);

    // Debounce search input
    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(filters.search.trim()), 350);
        return () => clearTimeout(timer);
    }, [filters.search]);

    // Load DB-driven filter options once
    useEffect(() => {
        reportsApi
            .getReportFilters()
            .then((opts) => setFilterOptions(opts))
            .catch(() => {
                // Non-fatal: filter dropdowns keep safe defaults
            });
    }, []);

    const activeParams = useMemo(() => {
        const base = {
            range: filters.range,
            start_date: filters.range === 'custom' ? filters.start_date : undefined,
            end_date: filters.range === 'custom' ? filters.end_date : undefined,
            category_id: filters.category_id || undefined,
            product_id: filters.product_id || undefined,
            status: filters.status || undefined,
            payment_method: filters.payment_method || undefined,
            coupon_id: filters.coupon_id || undefined,
            search: debouncedSearch || undefined,
            page: pages[activeTab] || 1,
        };
        if (activeTab === 'sales') base.granularity = granularity;
        if (activeTab === 'products') base.performance = performanceFilter;
        if (activeTab === 'customers') base.segment = customerSegment;
        if (activeTab === 'inventory') base.stock_status = stockStatus;
        return base;
    }, [
        activeTab,
        filters,
        debouncedSearch,
        granularity,
        performanceFilter,
        customerSegment,
        stockStatus,
        pages,
    ]);

    const cacheKey = useMemo(
        () => `${activeTab}::${JSON.stringify(activeParams)}`,
        [activeTab, activeParams]
    );

    const fetchActiveReport = useCallback(
        async ({ bypassCache = false } = {}) => {
            if (filters.range === 'custom' && (!filters.start_date || !filters.end_date)) {
                setError('Please select both start and end dates for a custom range.');
                setLoading(false);
                return;
            }

            if (!bypassCache && cacheRef.current.has(cacheKey)) {
                setData(cacheRef.current.get(cacheKey));
                setError('');
                setLoading(false);
                return;
            }

            setLoading(true);
            setError('');
            try {
                const fetcher = FETCHERS[activeTab];
                const result = await fetcher(activeParams);
                cacheRef.current.set(cacheKey, result);
                setData(result);
            } catch (err) {
                setError(
                    err?.response?.data?.error ||
                        err?.response?.data?.detail ||
                        'Failed to load analytics report. Please try again.'
                );
            } finally {
                setLoading(false);
            }
        },
        [activeTab, activeParams, cacheKey, filters.range, filters.start_date, filters.end_date]
    );

    useEffect(() => {
        fetchActiveReport();
    }, [fetchActiveReport]);

    const handleFilterChange = useCallback((patch) => {
        setFilters((prev) => ({ ...prev, ...patch }));
        setPages({});
    }, []);

    const handleResetFilters = useCallback(() => {
        setFilters(INITIAL_FILTERS);
        setPerformanceFilter('all');
        setCustomerSegment('all');
        setStockStatus('all');
        setPages({});
        cacheRef.current.clear();
    }, []);

    const handleRefresh = useCallback(() => {
        cacheRef.current.delete(cacheKey);
        fetchActiveReport({ bypassCache: true });
    }, [cacheKey, fetchActiveReport]);

    const handlePageChange = useCallback(
        (nextPage) => {
            setPages((prev) => ({ ...prev, [activeTab]: nextPage }));
        },
        [activeTab]
    );

    const renderActiveTab = () => {
        switch (activeTab) {
            case 'overview':
                return <ReportsOverview data={data} loading={loading} error={error} onRetry={handleRefresh} />;
            case 'sales':
                return (
                    <SalesReports
                        data={data}
                        loading={loading}
                        error={error}
                        onRetry={handleRefresh}
                        granularity={granularity}
                        onGranularityChange={setGranularity}
                    />
                );
            case 'products':
                return (
                    <ProductReports
                        data={data}
                        loading={loading}
                        error={error}
                        onRetry={handleRefresh}
                        performanceFilter={performanceFilter}
                        onPerformanceChange={(val) => {
                            setPerformanceFilter(val);
                            handlePageChange(1);
                        }}
                        onPageChange={handlePageChange}
                    />
                );
            case 'customers':
                return (
                    <CustomerReports
                        data={data}
                        loading={loading}
                        error={error}
                        onRetry={handleRefresh}
                        segment={customerSegment}
                        onSegmentChange={(val) => {
                            setCustomerSegment(val);
                            handlePageChange(1);
                        }}
                        onPageChange={handlePageChange}
                    />
                );
            case 'orders':
                return (
                    <OrderReports
                        data={data}
                        loading={loading}
                        error={error}
                        onRetry={handleRefresh}
                        onPageChange={handlePageChange}
                    />
                );
            case 'inventory':
                return (
                    <InventoryReports
                        data={data}
                        loading={loading}
                        error={error}
                        onRetry={handleRefresh}
                        stockStatus={stockStatus}
                        onStockStatusChange={(val) => {
                            setStockStatus(val);
                            handlePageChange(1);
                        }}
                        onPageChange={handlePageChange}
                    />
                );
            case 'financial':
                return <FinancialReports data={data} loading={loading} error={error} onRetry={handleRefresh} />;
            case 'coupons':
                return (
                    <CouponReports
                        data={data}
                        loading={loading}
                        error={error}
                        onRetry={handleRefresh}
                        onPageChange={handlePageChange}
                    />
                );
            case 'reviews':
                return <ReviewReports data={data} loading={loading} error={error} onRetry={handleRefresh} />;
            default:
                return null;
        }
    };

    return (
        <div className="admin-reports-page">
            <header className="reports-header">
                <div>
                    <p className="reports-eyebrow">HERRINGBONE · BUSINESS INTELLIGENCE</p>
                    <h1>Reports &amp; Analytics</h1>
                    <p className="reports-subtitle">
                        Live database analytics across sales, products, customers, orders, inventory, finance, coupons, and reviews.
                    </p>
                </div>

                <div className="reports-header-actions">
                    <button
                        type="button"
                        className="reports-btn reports-btn--secondary"
                        onClick={handleRefresh}
                        disabled={loading}
                    >
                        <RefreshCw size={13} /> Refresh
                    </button>
                    <ReportsExport activeTab={activeTab} params={activeParams} notify={notify} />
                </div>
            </header>

            {toast && (
                <div className={`reports-toast reports-toast--${toast.type}`} role="status">
                    {toast.type === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                    <span style={{ flex: 1 }}>{toast.message}</span>
                    <button
                        type="button"
                        onClick={() => setToast(null)}
                        style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', display: 'flex' }}
                        aria-label="Dismiss notification"
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            <nav className="reports-tabs" aria-label="Report categories">
                {TABS.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            className={`reports-tab-btn ${active ? 'is-active' : ''}`}
                            aria-current={active ? 'page' : undefined}
                            onClick={() => setActiveTab(tab.key)}
                        >
                            <Icon size={14} />
                            <span>{tab.label}</span>
                        </button>
                    );
                })}
            </nav>

            <ReportsFilters
                filters={filters}
                filterOptions={filterOptions}
                onChange={handleFilterChange}
                onReset={handleResetFilters}
                activeTab={activeTab}
                periodMeta={data?.period}
            />

            <main>{renderActiveTab()}</main>
        </div>
    );
}

export default AdminReports;
