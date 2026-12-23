import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { createAdminCoupon } from '../../api/adminCouponService';
import CouponForm from '../components/CouponForm';
import './AdminOrders.css';

function CouponCreate() {
    const navigate = useNavigate();

    const handleCreate = async (payload) => {
        const res = await createAdminCoupon(payload);
        navigate(`/admin/coupons/${res.coupon.id}`);
    };

    return (
        <div className="admin-ops-page">
            <div className="admin-ops-header">
                <div>
                    <Link
                        to="/admin/coupons"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: '11px',
                            letterSpacing: '1.2px',
                            textTransform: 'uppercase',
                            color: '#6b7280',
                            textDecoration: 'none',
                            marginBottom: '8px',
                        }}
                    >
                        <ArrowLeft size={13} /> Back to Coupons
                    </Link>
                    <h1>Create Promotion Coupon</h1>
                    <p>Define discount mechanics, product/category scope, customer limits, and validity window.</p>
                </div>
            </div>

            <CouponForm
                onSubmitCoupon={handleCreate}
                submitLabel="Create Coupon"
                onCancel={() => navigate('/admin/coupons')}
            />
        </div>
    );
}

export default CouponCreate;
