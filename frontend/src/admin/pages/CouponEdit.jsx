import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { getAdminCouponDetail, updateAdminCoupon } from '../../api/adminCouponService';
import CouponForm from '../components/CouponForm';
import './AdminOrders.css';

function CouponEdit() {
    const { couponId } = useParams();
    const navigate = useNavigate();
    const [coupon, setCoupon] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        setLoading(true);
        getAdminCouponDetail(couponId)
            .then(setCoupon)
            .catch((err) => setError(err.response?.data?.error || 'Failed to load coupon.'))
            .finally(() => setLoading(false));
    }, [couponId]);

    const handleUpdate = async (payload) => {
        await updateAdminCoupon(couponId, payload);
        navigate(`/admin/coupons/${couponId}`);
    };

    if (loading) {
        return (
            <div className="admin-ops-page">
                <div className="admin-ops-state">Loading coupon...</div>
            </div>
        );
    }

    if (error || !coupon) {
        return (
            <div className="admin-ops-page">
                <div className="admin-ops-alert">{error || 'Coupon not found.'}</div>
                <Link to="/admin/coupons" className="admin-ops-btn admin-ops-btn-outline">
                    <ArrowLeft size={14} /> Back to Coupons
                </Link>
            </div>
        );
    }

    return (
        <div className="admin-ops-page">
            <div className="admin-ops-header">
                <div>
                    <Link
                        to={`/admin/coupons/${couponId}`}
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
                        <ArrowLeft size={13} /> Back to Coupon Details
                    </Link>
                    <h1>Edit Coupon: {coupon.code}</h1>
                    <p>{coupon.name}</p>
                </div>
            </div>

            <CouponForm
                initialCoupon={coupon}
                onSubmitCoupon={handleUpdate}
                submitLabel="Save Changes"
                onCancel={() => navigate(`/admin/coupons/${couponId}`)}
            />
        </div>
    );
}

export default CouponEdit;
