import { useNavigate } from 'react-router-dom';
import {
    Plus,
    Package,
    ShoppingBag,
    Users,
    TicketPercent,
    Star,
} from 'lucide-react';
import './QuickActions.css';

const actions = [
    {
        id: 1,
        title: 'Add New Product',
        description: 'Create a product listing',
        icon: Plus,
        path: '/admin/products/new',
    },
    {
        id: 2,
        title: 'Manage Inventory',
        description: 'Update variant stock levels',
        icon: Package,
        path: '/admin/inventory',
    },
    {
        id: 3,
        title: 'View Orders',
        description: 'Process customer orders',
        icon: ShoppingBag,
        path: '/admin/orders',
    },
    {
        id: 4,
        title: 'Manage Customers',
        description: 'Inspect customer accounts',
        icon: Users,
        path: '/admin/customers',
    },
    {
        id: 5,
        title: 'Manage Coupons',
        description: 'Create or toggle promo codes',
        icon: TicketPercent,
        path: '/admin/coupons',
    },
    {
        id: 6,
        title: 'Moderate Reviews',
        description: 'Approve pending customer reviews',
        icon: Star,
        path: '/admin/reviews',
    },
];

function QuickActions() {
    const navigate = useNavigate();

    return (
        <section className="quick-actions">
            <span className="section-eyebrow">SHORTCUTS</span>
            <h2>Quick Actions</h2>

            <div className="quick-actions-list">
                {actions.map((action) => {
                    const Icon = action.icon;

                    return (
                        <button
                            type="button"
                            className="quick-action-item"
                            key={action.id}
                            onClick={() => navigate(action.path)}
                        >
                            <Icon size={16} />

                            <div>
                                <h3>{action.title}</h3>
                                <span>{action.description}</span>
                            </div>
                        </button>
                    );
                })}
            </div>
        </section>
    );
}

export default QuickActions;
