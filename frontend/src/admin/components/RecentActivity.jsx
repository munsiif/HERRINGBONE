import { useNavigate } from 'react-router-dom';
import {
    ShoppingBag,
    UserPlus,
    Package,
    CheckCircle,
    Star,
    TicketPercent,
    Layers,
} from 'lucide-react';
import { formatRelativeTime } from '../../utils/formatters';
import {
    DashboardSkeleton,
    DashboardErrorState,
    DashboardEmptyState,
} from './DashboardWidgetState';
import './RecentActivity.css';

const ICON_MAP = {
    order_created: ShoppingBag,
    order_status: CheckCircle,
    customer_registered: UserPlus,
    inventory_change: Package,
    review_created: Star,
    review_moderated: Star,
    coupon_created: TicketPercent,
    product_created: Layers,
};

function RecentActivity({ activities, loading, error, onRetry }) {
    const navigate = useNavigate();

    const handleNavigate = (item) => {
        if (item.entity_type === 'order') navigate(`/admin/orders/${item.entity_id}`);
        else if (item.entity_type === 'customer') navigate('/admin/customers');
        else if (item.entity_type === 'inventory') navigate('/admin/inventory');
        else if (item.entity_type === 'review') navigate(`/admin/reviews/${item.entity_id}`);
        else if (item.entity_type === 'coupon') navigate(`/admin/coupons/${item.entity_id}`);
        else if (item.entity_type === 'product') navigate(`/admin/products/${item.entity_id}`);
    };

    return (
        <section className="recent-activity">
            <span className="section-eyebrow">PERSISTED STORE EVENTS</span>
            <h2>Recent Activity</h2>

            {loading ? (
                <DashboardSkeleton rows={4} />
            ) : error ? (
                <DashboardErrorState message={error} onRetry={onRetry} />
            ) : !activities?.length ? (
                <DashboardEmptyState message="No persisted store activity recorded yet." />
            ) : (
                <div className="recent-activity-list">
                    {activities.map((activity) => {
                        const Icon = ICON_MAP[activity.type] || ShoppingBag;

                        return (
                            <button
                                type="button"
                                className="activity-item"
                                key={activity.id}
                                onClick={() => handleNavigate(activity)}
                            >
                                <div className="activity-icon">
                                    <Icon size={14} />
                                </div>

                                <div className="activity-info">
                                    <h3>{activity.title}</h3>
                                    <p>{activity.description}</p>
                                </div>

                                <span className="activity-time">
                                    {formatRelativeTime(activity.timestamp)}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
        </section>
    );
}

export default RecentActivity;
