import {
    Bar,
    BarChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { formatCurrency, formatNumber } from '../../../../utils/formatters';
import {
    CHART_COLORS,
    ChartTooltip,
    KpiCard,
    PaginationBar,
    ReportEmpty,
    ReportError,
    ReportSkeleton,
} from './ReportsUI';

function ProductReports({
    data,
    loading,
    error,
    onRetry,
    performanceFilter,
    onPerformanceChange,
    onPageChange,
}) {
    if (loading) return <ReportSkeleton />;
    if (error) return <ReportError message={error} onRetry={onRetry} />;
    if (!data) return <ReportEmpty />;

    const s = data.summary || {};
    const categories = data.categories || [];
    const items = data.items || [];

    return (
        <div className="reports-section-stack">
            <div className="reports-kpi-grid">
                <KpiCard label="Total Catalog Products" value={s.total_products} />
                <KpiCard label="Total Units Sold" value={s.total_units_sold} />
                <KpiCard label="Product Revenue" value={s.total_product_revenue} isMoney />
                <KpiCard label="Products With No Sales" value={s.products_no_sales} note={`${s.products_declining} declining vs prior period`} />
            </div>

            <div className="reports-grid-2">
                <div className="reports-card">
                    <div className="reports-card-header">
                        <div>
                            <h3 className="reports-card-title">Revenue by Category</h3>
                            <p className="reports-card-subtitle">Top-performing categories from eligible OrderItem records.</p>
                        </div>
                    </div>
                    {categories.length === 0 ? (
                        <ReportEmpty message="No category sales recorded in this period." />
                    ) : (
                        <div className="reports-chart-wrap is-sm">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={categories} layout="vertical" margin={{ top: 4, right: 20, left: 16, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" horizontal={false} />
                                    <XAxis type="number" tick={{ fill: '#82796E', fontSize: 10.5 }} axisLine={false} tickLine={false} tickFormatter={(v) => formatCurrency(v)} />
                                    <YAxis type="category" dataKey="category_name" width={100} tick={{ fill: '#2A2520', fontSize: 11.5 }} axisLine={false} tickLine={false} />
                                    <Tooltip content={<ChartTooltip currencyKeys={['revenue_num']} />} />
                                    <Bar dataKey="revenue_num" name="Revenue" fill={CHART_COLORS.navy} radius={[0, 2, 2, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </div>

                <div className="reports-card">
                    <div className="reports-card-header">
                        <div>
                            <h3 className="reports-card-title">Best-Selling Products</h3>
                            <p className="reports-card-subtitle">Ranked by actual units sold and revenue generated.</p>
                        </div>
                    </div>
                    {(data.best_selling || []).length === 0 ? (
                        <ReportEmpty message="No product sales recorded in this period." />
                    ) : (
                        <div className="reports-table-wrap">
                            <table className="reports-table">
                                <thead>
                                    <tr>
                                        <th>Product</th>
                                        <th className="is-num">Units</th>
                                        <th className="is-num">Revenue</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.best_selling.slice(0, 5).map((p) => (
                                        <tr key={p.product_id}>
                                            <td>
                                                <div className="reports-product-cell">
                                                    {p.image && <img src={p.image} alt="" className="reports-product-thumb" />}
                                                    <div>
                                                        <strong>{p.name}</strong>
                                                        <div style={{ fontSize: 11, color: '#82796E' }}>{p.category}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="is-num">{formatNumber(p.units_sold)}</td>
                                            <td className="is-num">{formatCurrency(p.revenue)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            <div className="reports-card">
                <div className="reports-card-header">
                    <div>
                        <h3 className="reports-card-title">Product Performance Breakdown</h3>
                        <p className="reports-card-subtitle">Filter between best-selling, lowest-selling, declining, and no-sales items.</p>
                    </div>
                    <select
                        className="reports-select"
                        style={{ width: 190 }}
                        value={performanceFilter}
                        onChange={(e) => onPerformanceChange(e.target.value)}
                    >
                        <option value="all">All Products</option>
                        <option value="best_selling">Best Selling</option>
                        <option value="lowest_selling">Lowest Selling</option>
                        <option value="declining">Declining Sales</option>
                        <option value="no_sales">No Sales</option>
                    </select>
                </div>

                {items.length === 0 ? (
                    <ReportEmpty message="No products match the selected performance filter." />
                ) : (
                    <>
                        <div className="reports-table-wrap">
                            <table className="reports-table">
                                <thead>
                                    <tr>
                                        <th>Product</th>
                                        <th>Category</th>
                                        <th className="is-num">Units Sold</th>
                                        <th className="is-num">Prev Units</th>
                                        <th className="is-num">Avg Selling Price</th>
                                        <th className="is-num">Revenue</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {items.map((p) => (
                                        <tr key={p.product_id}>
                                            <td>
                                                <div className="reports-product-cell">
                                                    {p.image && <img src={p.image} alt="" className="reports-product-thumb" />}
                                                    <span>{p.name}</span>
                                                </div>
                                            </td>
                                            <td>{p.category}</td>
                                            <td className="is-num">{formatNumber(p.units_sold)}</td>
                                            <td className="is-num">{formatNumber(p.previous_units_sold)}</td>
                                            <td className="is-num">{formatCurrency(p.avg_selling_price, { decimals: true })}</td>
                                            <td className="is-num"><strong>{formatCurrency(p.revenue)}</strong></td>
                                            <td>
                                                {p.is_declining ? (
                                                    <span className="reports-badge reports-badge--danger">Declining</span>
                                                ) : p.units_sold === 0 ? (
                                                    <span className="reports-badge reports-badge--neutral">No Sales</span>
                                                ) : (
                                                    <span className="reports-badge reports-badge--success">Selling</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <PaginationBar pagination={data.pagination} onPageChange={onPageChange} />
                    </>
                )}
            </div>
        </div>
    );
}

export default ProductReports;
