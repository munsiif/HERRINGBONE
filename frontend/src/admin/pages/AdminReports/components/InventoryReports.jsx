import {
    Bar,
    BarChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { formatCurrency, formatDate, formatNumber } from '../../../../utils/formatters';
import {
    CHART_COLORS,
    ChartTooltip,
    KpiCard,
    PaginationBar,
    ReportEmpty,
    ReportError,
    ReportSkeleton,
} from './ReportsUI';

function InventoryReports({
    data,
    loading,
    error,
    onRetry,
    stockStatus,
    onStockStatusChange,
    onPageChange,
}) {
    if (loading) return <ReportSkeleton />;
    if (error) return <ReportError message={error} onRetry={onRetry} />;
    if (!data) return <ReportEmpty />;

    const s = data.summary || {};
    const items = data.items || [];
    const movements = data.movement_overview || [];

    return (
        <div className="reports-section-stack">
            <div className="reports-kpi-grid">
                <KpiCard label="Total Inventory Units" value={s.total_units} note={`${s.total_skus} active SKUs · ${s.total_reserved_units} reserved`} />
                <KpiCard label="Total Inventory Value" value={s.total_inventory_value} isMoney note="At current effective selling price" />
                <KpiCard label="Low-Stock / Restock" value={s.low_stock_count} note={`${s.restock_needed_count} SKUs require restocking`} />
                <KpiCard label="Out of Stock / Overstocked" value={s.out_of_stock_count} note={`${s.overstocked_count} overstocked (≥ ${data.overstock_threshold} units)`} />
            </div>

            <div className="reports-grid-2">
                <div className="reports-card">
                    <div className="reports-card-header">
                        <div>
                            <h3 className="reports-card-title">Stock Valuation by Category</h3>
                            <p className="reports-card-subtitle">Active SKU stock valuation grouped by category.</p>
                        </div>
                    </div>
                    {(data.valuation_by_category || []).length === 0 ? (
                        <ReportEmpty message="No active SKU valuation data available." />
                    ) : (
                        <div className="reports-chart-wrap is-sm">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={data.valuation_by_category} margin={{ top: 8, right: 16, left: 6, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" vertical={false} />
                                    <XAxis dataKey="category" tick={{ fill: '#82796E', fontSize: 10.5 }} axisLine={false} tickLine={false} />
                                    <YAxis tick={{ fill: '#82796E', fontSize: 10.5 }} axisLine={false} tickLine={false} tickFormatter={(v) => formatCurrency(v)} width={82} />
                                    <Tooltip content={<ChartTooltip currencyKeys={['value_num']} />} />
                                    <Bar dataKey="value_num" name="Stock Value" fill={CHART_COLORS.navy} radius={[2, 2, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </div>

                <div className="reports-card">
                    <div className="reports-card-header">
                        <div>
                            <h3 className="reports-card-title">Inventory Movement Overview</h3>
                            <p className="reports-card-subtitle">Recorded StockMovement events during the selected period.</p>
                        </div>
                    </div>
                    {movements.length === 0 ? (
                        <ReportEmpty message="No stock movements recorded in this period." />
                    ) : (
                        <div className="reports-table-wrap">
                            <table className="reports-table">
                                <thead>
                                    <tr>
                                        <th>Operation</th>
                                        <th className="is-num">Events</th>
                                        <th className="is-num">Net Unit Change</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {movements.map((m) => (
                                        <tr key={m.operation_type}>
                                            <td>{m.label}</td>
                                            <td className="is-num">{formatNumber(m.events)}</td>
                                            <td className="is-num">
                                                <strong style={{ color: m.net_delta < 0 ? '#9E4738' : '#2D5A34' }}>
                                                    {m.net_delta > 0 ? `+${m.net_delta}` : m.net_delta}
                                                </strong>
                                            </td>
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
                        <h3 className="reports-card-title">SKU Inventory &amp; Restocking Table</h3>
                        <p className="reports-card-subtitle">Built on actual ProductVariant SKU inventory records.</p>
                    </div>
                    <select
                        className="reports-select"
                        style={{ width: 190 }}
                        value={stockStatus}
                        onChange={(e) => onStockStatusChange(e.target.value)}
                    >
                        <option value="all">All Stock Levels</option>
                        <option value="restock">Restock Required</option>
                        <option value="low_stock">Low Stock</option>
                        <option value="out_of_stock">Out of Stock</option>
                        <option value="overstocked">Overstocked</option>
                    </select>
                </div>

                {items.length === 0 ? (
                    <ReportEmpty message="No SKUs match the selected stock status." />
                ) : (
                    <>
                        <div className="reports-table-wrap">
                            <table className="reports-table">
                                <thead>
                                    <tr>
                                        <th>SKU</th>
                                        <th>Product / Variant</th>
                                        <th>Category</th>
                                        <th className="is-num">Stock</th>
                                        <th className="is-num">Reserved</th>
                                        <th className="is-num">Unit Price</th>
                                        <th className="is-num">Valuation</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {items.map((v) => (
                                        <tr key={v.variant_id}>
                                            <td><code style={{ fontSize: 11.5 }}>{v.sku}</code></td>
                                            <td>
                                                <strong>{v.product_name}</strong>
                                                <div style={{ fontSize: 11, color: '#82796E' }}>{v.variant}</div>
                                            </td>
                                            <td>{v.category}</td>
                                            <td className="is-num">{formatNumber(v.stock_quantity)}</td>
                                            <td className="is-num">{formatNumber(v.reserved_quantity)}</td>
                                            <td className="is-num">{formatCurrency(v.unit_price)}</td>
                                            <td className="is-num"><strong>{formatCurrency(v.stock_value)}</strong></td>
                                            <td>
                                                <span
                                                    className={`reports-badge ${
                                                        v.status === 'out_of_stock'
                                                            ? 'reports-badge--danger'
                                                            : v.status === 'low_stock'
                                                            ? 'reports-badge--warning'
                                                            : v.status === 'overstocked'
                                                            ? 'reports-badge--navy'
                                                            : 'reports-badge--success'
                                                    }`}
                                                >
                                                    {v.status.replace(/_/g, ' ')}
                                                </span>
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

            {(data.recent_movements || []).length > 0 && (
                <div className="reports-card">
                    <div className="reports-card-header">
                        <h3 className="reports-card-title">Recent Stock Movements</h3>
                    </div>
                    <div className="reports-table-wrap">
                        <table className="reports-table">
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>SKU</th>
                                    <th>Product</th>
                                    <th>Operation</th>
                                    <th className="is-num">Change</th>
                                    <th className="is-num">Before → After</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.recent_movements.map((m) => (
                                    <tr key={m.id}>
                                        <td>{formatDate(m.created_at)}</td>
                                        <td><code style={{ fontSize: 11 }}>{m.sku}</code></td>
                                        <td>{m.product_name}</td>
                                        <td>{m.operation_label}</td>
                                        <td className="is-num">
                                            <strong style={{ color: m.quantity_delta < 0 ? '#9E4738' : '#2D5A34' }}>
                                                {m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                                            </strong>
                                        </td>
                                        <td className="is-num">{m.stock_before} → {m.stock_after}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}

export default InventoryReports;
