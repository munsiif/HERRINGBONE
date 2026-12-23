import { useNavigate } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import {
    DashboardSkeleton,
    DashboardErrorState,
    DashboardEmptyState,
} from './DashboardWidgetState';
import './InventoryAlerts.css';

function InventoryAlerts({ alerts, loading, error, onRetry }) {
    const navigate = useNavigate();

    return (
        <section className="inventory-alerts">
            <div className="inventory-alerts-header">
                <div>
                    <span className="section-eyebrow">STOCK MANAGEMENT</span>
                    <h2>Inventory Alerts</h2>
                </div>

                <AlertTriangle size={18} />
            </div>

            <div className="inventory-alerts-body">
                {loading ? (
                    <DashboardSkeleton rows={4} />
                ) : error ? (
                    <DashboardErrorState message={error} onRetry={onRetry} />
                ) : !alerts?.length ? (
                    <DashboardEmptyState message="All active SKUs are adequately stocked." />
                ) : (
                    <div className="inventory-alerts-list">
                        {alerts.map((item) => (
                            <button
                                type="button"
                                className="inventory-alert-item"
                                key={item.id}
                                onClick={() => navigate('/admin/inventory')}
                            >
                                <div className="inventory-alert-meta">
                                    <h3>{item.product_name}</h3>
                                    <span>
                                        {item.category} · {item.variant} ({item.sku})
                                    </span>
                                </div>

                                <strong
                                    className={
                                        item.severity === 'out_of_stock'
                                            ? 'stock-critical'
                                            : 'stock-low'
                                    }
                                >
                                    {item.stock_quantity === 0
                                        ? 'Out of stock'
                                        : `${item.stock_quantity} left`}
                                </strong>
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <button
                type="button"
                className="inventory-manage-link"
                onClick={() => navigate('/admin/inventory')}
            >
                MANAGE INVENTORY →
            </button>
        </section>
    );
}

export default InventoryAlerts;
