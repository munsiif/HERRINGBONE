import { RotateCcw } from 'lucide-react';

function ReportsFilters({
    filters,
    filterOptions,
    onChange,
    onReset,
    activeTab,
    periodMeta,
}) {
    const showCategory = ['overview', 'sales', 'products', 'orders', 'inventory', 'financial', 'reviews'].includes(activeTab);
    const showProduct = ['overview', 'sales', 'products', 'orders', 'inventory', 'financial', 'reviews'].includes(activeTab);
    const showOrderStatus = ['overview', 'sales', 'orders', 'financial'].includes(activeTab);
    const showPaymentMethod = ['overview', 'sales', 'orders', 'financial'].includes(activeTab);
    const showCoupon = ['overview', 'sales', 'orders', 'financial', 'coupons'].includes(activeTab);
    const showSearch = ['products', 'customers', 'orders', 'inventory', 'coupons'].includes(activeTab);

    const dateRanges = filterOptions?.date_ranges || [
        { value: 'today', label: 'Today' },
        { value: 'yesterday', label: 'Yesterday' },
        { value: '7d', label: 'Last 7 Days' },
        { value: '30d', label: 'Last 30 Days' },
        { value: '90d', label: 'Last 90 Days' },
        { value: 'this_month', label: 'This Month' },
        { value: 'last_month', label: 'Last Month' },
        { value: 'this_year', label: 'This Year' },
        { value: 'custom', label: 'Custom Range' },
    ];

    const filteredProducts = (filterOptions?.products || []).filter((p) => {
        if (!filters.category_id) return true;
        return String(p.category_id) === String(filters.category_id);
    });

    return (
        <div className="reports-filters-card">
            <div className="reports-filters-row">
                <div className="reports-filter-group">
                    <label htmlFor="rf-range">Date Range</label>
                    <select
                        id="rf-range"
                        className="reports-select"
                        value={filters.range}
                        onChange={(e) => onChange({ range: e.target.value })}
                    >
                        {dateRanges.map((r) => (
                            <option key={r.value} value={r.value}>
                                {r.label}
                            </option>
                        ))}
                    </select>
                </div>

                {filters.range === 'custom' && (
                    <>
                        <div className="reports-filter-group">
                            <label htmlFor="rf-start">Start Date</label>
                            <input
                                id="rf-start"
                                type="date"
                                className="reports-input"
                                value={filters.start_date}
                                onChange={(e) => onChange({ start_date: e.target.value })}
                            />
                        </div>
                        <div className="reports-filter-group">
                            <label htmlFor="rf-end">End Date</label>
                            <input
                                id="rf-end"
                                type="date"
                                className="reports-input"
                                value={filters.end_date}
                                onChange={(e) => onChange({ end_date: e.target.value })}
                            />
                        </div>
                    </>
                )}

                {showCategory && (
                    <div className="reports-filter-group">
                        <label htmlFor="rf-category">Category</label>
                        <select
                            id="rf-category"
                            className="reports-select"
                            value={filters.category_id}
                            onChange={(e) => onChange({ category_id: e.target.value, product_id: '' })}
                        >
                            <option value="">All Categories</option>
                            {(filterOptions?.categories || []).map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                {showProduct && (
                    <div className="reports-filter-group">
                        <label htmlFor="rf-product">Product</label>
                        <select
                            id="rf-product"
                            className="reports-select"
                            value={filters.product_id}
                            onChange={(e) => onChange({ product_id: e.target.value })}
                        >
                            <option value="">All Products</option>
                            {filteredProducts.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                {showOrderStatus && (
                    <div className="reports-filter-group">
                        <label htmlFor="rf-status">Order Status</label>
                        <select
                            id="rf-status"
                            className="reports-select"
                            value={filters.status}
                            onChange={(e) => onChange({ status: e.target.value })}
                        >
                            <option value="">All Statuses</option>
                            {(filterOptions?.order_statuses || []).map((s) => (
                                <option key={s.value} value={s.value}>
                                    {s.label}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                {showPaymentMethod && (
                    <div className="reports-filter-group">
                        <label htmlFor="rf-payment">Payment Method</label>
                        <select
                            id="rf-payment"
                            className="reports-select"
                            value={filters.payment_method}
                            onChange={(e) => onChange({ payment_method: e.target.value })}
                        >
                            <option value="">All Methods</option>
                            {(filterOptions?.payment_methods || []).map((pm) => (
                                <option key={pm.value} value={pm.value}>
                                    {pm.label}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                {showCoupon && (
                    <div className="reports-filter-group">
                        <label htmlFor="rf-coupon">Coupon</label>
                        <select
                            id="rf-coupon"
                            className="reports-select"
                            value={filters.coupon_id}
                            onChange={(e) => onChange({ coupon_id: e.target.value })}
                        >
                            <option value="">All Coupons</option>
                            {(filterOptions?.coupons || []).map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.code}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                {showSearch && (
                    <div className="reports-filter-group is-search">
                        <label htmlFor="rf-search">Search</label>
                        <input
                            id="rf-search"
                            type="text"
                            className="reports-input"
                            placeholder="Name, email, SKU, code…"
                            value={filters.search}
                            onChange={(e) => onChange({ search: e.target.value })}
                        />
                    </div>
                )}

                <button
                    type="button"
                    className="reports-btn reports-btn--secondary"
                    onClick={onReset}
                    title="Reset filters"
                >
                    <RotateCcw size={13} /> Reset
                </button>
            </div>

            {periodMeta && (
                <div className="reports-period-meta">
                    <span>
                        Reporting Period: <strong>{periodMeta.label}</strong> ({periodMeta.start_date} → {periodMeta.end_date})
                    </span>
                    <span>
                        Comparison Baseline: {periodMeta.prev_start_date} → {periodMeta.prev_end_date} ({periodMeta.span_days} days)
                    </span>
                </div>
            )}
        </div>
    );
}

export default ReportsFilters;
