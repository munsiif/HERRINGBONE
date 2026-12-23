import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Wallet,
    ShoppingBag,
    Users,
    Package,
    TrendingUp,
    Clock,
    CheckCircle2,
    XCircle,
    Layers,
    AlertTriangle,
    PackageX,
    MessageSquareWarning,
} from 'lucide-react';
import { getDashboardSummary } from '../../api/adminDashboardService';
import { formatCurrency, formatNumber, formatPctChange } from '../../utils/formatters';
import DashboardWelcome from '../components/DashboardWelcome';
import DashboardStatCard from '../components/DashboardStatCard';
import SalesOverview from '../components/SalesOverview';
import TopSellingProducts from '../components/TopSellingProducts';
import OrderStatusOverview from '../components/OrderStatusOverview';
import CustomerAnalyticsCard from '../components/CustomerAnalyticsCard';
import RecentOrders from '../components/RecentOrders';
import CouponReviewOverview from '../components/CouponReviewOverview';
import InventoryAlerts from '../components/InventoryAlerts';
import QuickActions from '../components/QuickActions';
import RecentActivity from '../components/RecentActivity';
import './AdminDashboard.css';

function AdminDashboard() {
    const navigate = useNavigate();

    const [dateRange, setDateRange] = useState('30d');
    const [customStart, setCustomStart] = useState('');
    const [customEnd, setCustomEnd] = useState('');
    const [appliedCustom, setAppliedCustom] = useState({ start: '', end: '' });
    const [refreshKey, setRefreshKey] = useState(0);

    const [summary, setSummary] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const activeStart = dateRange === 'custom' ? appliedCustom.start : '';
    const activeEnd = dateRange === 'custom' ? appliedCustom.end : '';

    useEffect(() => {
        if (dateRange === 'custom' && (!activeStart || !activeEnd)) return;
        let cancelled = false;

        const run = async () => {
            setLoading(true);
            setError('');
            try {
                const params = { range: dateRange };
                if (dateRange === 'custom') {
                    params.start_date = activeStart;
                    params.end_date = activeEnd;
                }
                const data = await getDashboardSummary(params);
                if (!cancelled) setSummary(data);
            } catch (err) {
                if (!cancelled) {
                    setError(err.response?.data?.error || 'Failed to load dashboard summary.');
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        run();
        return () => {
            cancelled = true;
        };
    }, [dateRange, activeStart, activeEnd, refreshKey]);

    const fetchSummary = () => setRefreshKey((k) => k + 1);

    const handleDateRangeChange = (nextRange) => {
        setDateRange(nextRange);
    };

    const handleApplyCustom = () => {
        if (customStart && customEnd) {
            setAppliedCustom({ start: customStart, end: customEnd });
        }
    };

    const handleRefresh = () => {
        setRefreshKey((k) => k + 1);
    };

    const handleExport = () => {
        if (!summary) return;
        const k = summary.kpis;
        const rows = [
            ['HERRINGBONE Dashboard Report', summary.period?.label || dateRange],
            ['Date Window', `${summary.period?.start_date} to ${summary.period?.end_date}`],
            [],
            ['Metric', 'Value'],
            ['Period Net Revenue (INR)', k.period_net_revenue],
            ['Period Gross Sales (INR)', k.period_gross_sales],
            ['Period Refunded Amount (INR)', k.period_refunded_amount],
            ['Period Orders', k.period_orders],
            ['Period AOV (INR)', k.period_average_order_value],
            ['All-Time Net Revenue (INR)', k.total_revenue],
            ['Total Orders', k.total_orders],
            ['Pending Orders', k.pending_orders],
            ['Completed Orders', k.completed_orders],
            ['Cancelled Orders', k.cancelled_orders],
            ['Total Customers', k.total_customers],
            ['Total Products', k.total_products],
            ['Active Products', k.active_products],
            ['Low Stock Products', k.low_stock_products],
            ['Out of Stock Products', k.out_of_stock_products],
            ['Pending Reviews', k.pending_reviews],
        ];
        const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `herringbone-dashboard-${summary.period?.range || 'report'}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const kpis = summary?.kpis;
    const cmp = summary?.comparisons;

    const revDelta = formatPctChange(cmp?.revenue_pct);
    const ordDelta = formatPctChange(cmp?.orders_pct);
    const aovDelta = formatPctChange(cmp?.aov_pct);
    const custDelta = formatPctChange(cmp?.new_customers_pct);

    return (
        <div className="admin-dashboard">
            <DashboardWelcome
                dateRange={dateRange}
                onDateRangeChange={handleDateRangeChange}
                customStart={customStart}
                customEnd={customEnd}
                onCustomStartChange={setCustomStart}
                onCustomEndChange={setCustomEnd}
                onApplyCustom={handleApplyCustom}
                onRefresh={handleRefresh}
                isRefreshing={loading}
                onExport={handleExport}
                canExport={Boolean(summary && !loading)}
                periodLabel={summary?.period ? `${summary.period.label} (${summary.period.start_date} – ${summary.period.end_date})` : ''}
            />

            {error && (
                <div className="dashboard-global-error" role="alert">
                    <span>{error}</span>
                    <button type="button" onClick={fetchSummary}>
                        RETRY
                    </button>
                </div>
            )}

            {/* Primary 6 KPI Cards */}
            <div className="dashboard-stats-grid">
                <DashboardStatCard
                    title="NET REVENUE (PERIOD)"
                    value={kpis ? formatCurrency(kpis.period_net_revenue) : '—'}
                    change={revDelta.text}
                    direction={revDelta.direction}
                    icon={Wallet}
                    loading={loading && !summary}
                    error={Boolean(error && !summary)}
                />

                <DashboardStatCard
                    title="ORDERS (PERIOD)"
                    value={kpis ? formatNumber(kpis.period_orders) : '—'}
                    change={ordDelta.text}
                    direction={ordDelta.direction}
                    icon={ShoppingBag}
                    loading={loading && !summary}
                    error={Boolean(error && !summary)}
                    onClick={() => navigate('/admin/orders')}
                />

                <DashboardStatCard
                    title="TOTAL CUSTOMERS"
                    value={kpis ? formatNumber(kpis.total_customers) : '—'}
                    change={kpis ? `+${formatNumber(kpis.period_new_customers)} new (${custDelta.text})` : '—'}
                    direction={custDelta.direction}
                    icon={Users}
                    loading={loading && !summary}
                    error={Boolean(error && !summary)}
                    onClick={() => navigate('/admin/customers')}
                />

                <DashboardStatCard
                    title="TOTAL PRODUCTS"
                    value={kpis ? formatNumber(kpis.total_products) : '—'}
                    change={kpis ? `${formatNumber(kpis.active_products)} active · ${formatNumber(kpis.inactive_products)} inactive` : '—'}
                    direction="neutral"
                    icon={Package}
                    loading={loading && !summary}
                    error={Boolean(error && !summary)}
                    onClick={() => navigate('/admin/products')}
                />

                <DashboardStatCard
                    title="AVG ORDER VALUE"
                    value={kpis ? formatCurrency(kpis.period_average_order_value) : '—'}
                    change={aovDelta.text}
                    direction={aovDelta.direction}
                    icon={TrendingUp}
                    loading={loading && !summary}
                    error={Boolean(error && !summary)}
                />

                <DashboardStatCard
                    title="PENDING ORDERS"
                    value={kpis ? formatNumber(kpis.pending_orders) : '—'}
                    change={kpis ? `Of ${formatNumber(kpis.total_orders)} total store orders` : '—'}
                    direction={kpis?.pending_orders > 0 ? 'down' : 'neutral'}
                    icon={Clock}
                    loading={loading && !summary}
                    error={Boolean(error && !summary)}
                    onClick={() => navigate('/admin/orders')}
                />
            </div>

            {/* Secondary Operational Metrics */}
            <div className="dashboard-secondary-grid">
                <div className="secondary-kpi-pill">
                    <CheckCircle2 size={14} />
                    <span>Completed Orders</span>
                    <strong>{loading && !summary ? '…' : error && !summary ? '—' : formatNumber(kpis?.completed_orders)}</strong>
                </div>
                <div className="secondary-kpi-pill">
                    <XCircle size={14} />
                    <span>Cancelled Orders</span>
                    <strong>{loading && !summary ? '…' : error && !summary ? '—' : formatNumber(kpis?.cancelled_orders)}</strong>
                </div>
                <div className="secondary-kpi-pill">
                    <Layers size={14} />
                    <span>Active Products</span>
                    <strong>{loading && !summary ? '…' : error && !summary ? '—' : formatNumber(kpis?.active_products)}</strong>
                </div>
                <div className="secondary-kpi-pill">
                    <AlertTriangle size={14} />
                    <span>Low Stock Products</span>
                    <strong>{loading && !summary ? '…' : error && !summary ? '—' : formatNumber(kpis?.low_stock_products)}</strong>
                </div>
                <div className="secondary-kpi-pill">
                    <PackageX size={14} />
                    <span>Out of Stock Products</span>
                    <strong>{loading && !summary ? '…' : error && !summary ? '—' : formatNumber(kpis?.out_of_stock_products)}</strong>
                </div>
                <div className="secondary-kpi-pill">
                    <MessageSquareWarning size={14} />
                    <span>Pending Reviews</span>
                    <strong>{loading && !summary ? '…' : error && !summary ? '—' : formatNumber(kpis?.pending_reviews)}</strong>
                </div>
            </div>

            {/* Revenue Analytics & Top Selling Products */}
            <div className="dashboard-analytics-grid">
                <SalesOverview
                    dateRange={dateRange}
                    customStart={activeStart}
                    customEnd={activeEnd}
                    refreshKey={refreshKey}
                />
                <TopSellingProducts refreshKey={refreshKey} />
            </div>

            {/* Order Distribution & Customer Analytics */}
            <div className="dashboard-mid-grid">
                <OrderStatusOverview
                    distribution={summary?.order_status_distribution}
                    totalOrders={kpis?.total_orders}
                    loading={loading && !summary}
                    error={error && !summary ? error : ''}
                    onRetry={fetchSummary}
                />
                <CustomerAnalyticsCard
                    dateRange={dateRange}
                    customStart={activeStart}
                    customEnd={activeEnd}
                    refreshKey={refreshKey}
                />
            </div>

            {/* Recent Orders */}
            <RecentOrders
                initialOrders={summary?.recent_orders}
                summaryLoading={loading && !summary}
                summaryError={error && !summary ? error : ''}
                onRetrySummary={fetchSummary}
            />

            {/* Coupon & Review Overviews */}
            <CouponReviewOverview
                couponOverview={summary?.coupon_overview}
                reviewOverview={summary?.review_overview}
                loading={loading && !summary}
                error={error && !summary ? error : ''}
                onRetry={fetchSummary}
            />

            {/* Bottom Grid: Inventory Alerts, Quick Actions, Recent Activity */}
            <div className="dashboard-bottom-grid">
                <InventoryAlerts
                    alerts={summary?.inventory_alerts}
                    loading={loading && !summary}
                    error={error && !summary ? error : ''}
                    onRetry={fetchSummary}
                />
                <QuickActions />
                <RecentActivity
                    activities={summary?.recent_activity}
                    loading={loading && !summary}
                    error={error && !summary ? error : ''}
                    onRetry={fetchSummary}
                />
            </div>
        </div>
    );
}

export default AdminDashboard;
