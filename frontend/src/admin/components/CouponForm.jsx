import { useEffect, useState } from 'react';
import { Sparkles, Save } from 'lucide-react';
import { getAdminProducts, getAllCategoriesForSelect } from '../../api/productService';
import './ProductForm.css';

const toLocalDatetimeInput = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const generateRandomCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    for (let i = 0; i < 6; i += 1) {
        suffix += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `HB-${suffix}`;
};

function CouponForm({ initialCoupon = null, onSubmitCoupon, submitLabel = 'Save Coupon', onCancel }) {
    const nowLocal = toLocalDatetimeInput(new Date().toISOString());
    const nextMonthLocal = toLocalDatetimeInput(
        new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    );

    const [form, setForm] = useState({
        code: initialCoupon?.code || '',
        name: initialCoupon?.name || '',
        description: initialCoupon?.description || '',
        discount_type: initialCoupon?.discount_type || 'percent',
        discount_value: initialCoupon?.discount_value ? String(initialCoupon.discount_value) : '',
        max_discount: initialCoupon?.max_discount ? String(initialCoupon.max_discount) : '',
        min_order_amount: initialCoupon?.min_order_amount ? String(initialCoupon.min_order_amount) : '0',
        min_cart_quantity: initialCoupon?.min_cart_quantity ? String(initialCoupon.min_cart_quantity) : '0',
        usage_limit: initialCoupon?.usage_limit ? String(initialCoupon.usage_limit) : '',
        per_user_limit: initialCoupon?.per_user_limit ? String(initialCoupon.per_user_limit) : '',
        first_time_only: Boolean(initialCoupon?.first_time_only),
        allow_stacking: Boolean(initialCoupon?.allow_stacking),
        valid_from: initialCoupon?.valid_from ? toLocalDatetimeInput(initialCoupon.valid_from) : nowLocal,
        valid_until: initialCoupon?.valid_until
            ? toLocalDatetimeInput(initialCoupon.valid_until)
            : nextMonthLocal,
        is_active: initialCoupon ? Boolean(initialCoupon.is_active) : true,
        eligible_products: initialCoupon?.eligible_products || [],
        eligible_categories: initialCoupon?.eligible_categories || [],
        excluded_products: initialCoupon?.excluded_products || [],
        excluded_categories: initialCoupon?.excluded_categories || [],
    });

    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState({});

    useEffect(() => {
        getAllCategoriesForSelect().then(setCategories).catch(() => {});
        getAdminProducts({ page_size: 50, status: 'active' })
            .then((data) => setProducts(data.results || []))
            .catch(() => {});
    }, []);

    useEffect(() => {
        const handleBeforeUnload = (e) => {
            if (dirty && !saving) {
                e.preventDefault();
                e.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [dirty, saving]);

    const update = (key, val) => {
        setDirty(true);
        setForm((prev) => ({ ...prev, [key]: val }));
        if (fieldErrors[key]) setFieldErrors((prev) => ({ ...prev, [key]: '' }));
    };

    const toggleIdInList = (key, id) => {
        setDirty(true);
        setForm((prev) => {
            const list = prev[key] || [];
            const next = list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
            return { ...prev, [key]: next };
        });
    };

    const validate = () => {
        const errs = {};
        if (!form.code.trim() || form.code.trim().length < 3) {
            errs.code = 'Coupon code must be at least 3 characters.';
        }
        if (form.discount_type !== 'free_shipping') {
            const val = Number(form.discount_value);
            if (!form.discount_value || Number.isNaN(val) || val <= 0) {
                errs.discount_value = 'Discount value must be greater than 0.';
            } else if (form.discount_type === 'percent' && val > 100) {
                errs.discount_value = 'Percentage cannot exceed 100%.';
            }
        }
        if (form.max_discount !== '' && Number(form.max_discount) <= 0) {
            errs.max_discount = 'Max discount cap must be greater than 0.';
        }
        if (!form.valid_from || !form.valid_until) {
            errs.valid_until = 'Start and expiry dates are required.';
        } else if (new Date(form.valid_until) <= new Date(form.valid_from)) {
            errs.valid_until = 'Expiry date must be after start date.';
        }
        setFieldErrors(errs);
        return Object.keys(errs).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        if (!validate()) return;

        setSaving(true);
        try {
            const payload = {
                code: form.code.trim().toUpperCase(),
                name: form.name.trim() || form.code.trim().toUpperCase(),
                description: form.description.trim(),
                discount_type: form.discount_type,
                discount_value:
                    form.discount_type === 'free_shipping'
                        ? '0.00'
                        : Number(form.discount_value).toFixed(2),
                max_discount: form.max_discount ? Number(form.max_discount).toFixed(2) : null,
                min_order_amount: Number(form.min_order_amount || 0).toFixed(2),
                min_cart_quantity: Number(form.min_cart_quantity || 0),
                usage_limit: form.usage_limit ? Number(form.usage_limit) : null,
                per_user_limit: form.per_user_limit ? Number(form.per_user_limit) : null,
                first_time_only: form.first_time_only,
                allow_stacking: form.allow_stacking,
                valid_from: new Date(form.valid_from).toISOString(),
                valid_until: new Date(form.valid_until).toISOString(),
                is_active: form.is_active,
                eligible_products: form.eligible_products,
                eligible_categories: form.eligible_categories,
                excluded_products: form.excluded_products,
                excluded_categories: form.excluded_categories,
            };
            await onSubmitCoupon(payload);
            setDirty(false);
        } catch (err) {
            const data = err.response?.data;
            const firstErr =
                data && typeof data === 'object' ? Object.values(data).flat()[0] : null;
            setError(data?.error || firstErr || 'Failed to save coupon.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <form className="pf-wrap" onSubmit={handleSubmit} noValidate>
            {error && <div className="admin-ops-alert">{error}</div>}

            {/* SECTION A: BASIC INFORMATION */}
            <div className="pf-section">
                <h2 className="pf-section-title">A. Basic Information</h2>
                <div className="pf-grid-2">
                    <div className="pf-field">
                        <label>Coupon Code *</label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <input
                                type="text"
                                placeholder="e.g. SAVILE15"
                                value={form.code}
                                onChange={(e) => update('code', e.target.value.toUpperCase())}
                            />
                            <button
                                type="button"
                                className="admin-ops-btn admin-ops-btn-outline"
                                onClick={() => update('code', generateRandomCode())}
                            >
                                <Sparkles size={13} /> Generate
                            </button>
                        </div>
                        {fieldErrors.code && <span className="pf-err">{fieldErrors.code}</span>}
                    </div>
                    <div className="pf-field">
                        <label>Campaign / Coupon Name</label>
                        <input
                            type="text"
                            placeholder="e.g. Autumn Tailoring Privilege"
                            value={form.name}
                            onChange={(e) => update('name', e.target.value)}
                        />
                    </div>
                </div>
                <div className="pf-field" style={{ marginBottom: 0 }}>
                    <label>Description</label>
                    <textarea
                        rows={2}
                        placeholder="Internal notes or customer-facing promotion details..."
                        value={form.description}
                        onChange={(e) => update('description', e.target.value)}
                    />
                </div>
            </div>

            {/* SECTION B: DISCOUNT CONFIGURATION */}
            <div className="pf-section">
                <h2 className="pf-section-title">B. Discount Configuration</h2>
                <div className="pf-grid-3">
                    <div className="pf-field">
                        <label>Discount Type *</label>
                        <select
                            value={form.discount_type}
                            onChange={(e) => update('discount_type', e.target.value)}
                        >
                            <option value="percent">Percentage (%)</option>
                            <option value="flat">Fixed Amount (₹)</option>
                            <option value="free_shipping">Free Shipping</option>
                        </select>
                    </div>
                    <div className="pf-field">
                        <label>
                            {form.discount_type === 'percent'
                                ? 'Discount Percentage (%) *'
                                : form.discount_type === 'flat'
                                ? 'Fixed Discount (₹) *'
                                : 'Discount Value'}
                        </label>
                        <input
                            type="number"
                            step="0.01"
                            min="0"
                            disabled={form.discount_type === 'free_shipping'}
                            value={form.discount_type === 'free_shipping' ? '0' : form.discount_value}
                            onChange={(e) => update('discount_value', e.target.value)}
                        />
                        {fieldErrors.discount_value && (
                            <span className="pf-err">{fieldErrors.discount_value}</span>
                        )}
                    </div>
                    <div className="pf-field">
                        <label>Maximum Discount Cap (₹)</label>
                        <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="Optional (for % discounts)"
                            disabled={form.discount_type !== 'percent'}
                            value={form.discount_type === 'percent' ? form.max_discount : ''}
                            onChange={(e) => update('max_discount', e.target.value)}
                        />
                        {fieldErrors.max_discount && (
                            <span className="pf-err">{fieldErrors.max_discount}</span>
                        )}
                    </div>
                </div>
            </div>

            {/* SECTION C: PURCHASE CONDITIONS */}
            <div className="pf-section">
                <h2 className="pf-section-title">C. Purchase Conditions &amp; Scope</h2>
                <div className="pf-grid-2">
                    <div className="pf-field">
                        <label>Minimum Eligible Order Amount (₹)</label>
                        <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={form.min_order_amount}
                            onChange={(e) => update('min_order_amount', e.target.value)}
                        />
                    </div>
                    <div className="pf-field">
                        <label>Minimum Bag Quantity</label>
                        <input
                            type="number"
                            min="0"
                            value={form.min_cart_quantity}
                            onChange={(e) => update('min_cart_quantity', e.target.value)}
                        />
                    </div>
                </div>

                <div className="pf-grid-2">
                    <div className="pf-field">
                        <label>Eligible Categories (leave empty for all)</label>
                        <div style={{ maxHeight: '130px', overflowY: 'auto', border: '1px solid #e2dbd0', padding: '8px', background: '#FFFDF9' }}>
                            {categories.map((cat) => (
                                <label key={cat.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', textTransform: 'none', marginBottom: '4px' }}>
                                    <input
                                        type="checkbox"
                                        style={{ width: 'auto' }}
                                        checked={form.eligible_categories.includes(cat.id)}
                                        onChange={() => toggleIdInList('eligible_categories', cat.id)}
                                    />
                                    {cat.name}
                                </label>
                            ))}
                        </div>
                    </div>
                    <div className="pf-field">
                        <label>Excluded Categories</label>
                        <div style={{ maxHeight: '130px', overflowY: 'auto', border: '1px solid #e2dbd0', padding: '8px', background: '#FFFDF9' }}>
                            {categories.map((cat) => (
                                <label key={cat.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', textTransform: 'none', marginBottom: '4px' }}>
                                    <input
                                        type="checkbox"
                                        style={{ width: 'auto' }}
                                        checked={form.excluded_categories.includes(cat.id)}
                                        onChange={() => toggleIdInList('excluded_categories', cat.id)}
                                    />
                                    {cat.name}
                                </label>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="pf-grid-2">
                    <div className="pf-field" style={{ marginBottom: 0 }}>
                        <label>Eligible Products (leave empty for all)</label>
                        <div style={{ maxHeight: '140px', overflowY: 'auto', border: '1px solid #e2dbd0', padding: '8px', background: '#FFFDF9' }}>
                            {products.map((prod) => (
                                <label key={prod.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', textTransform: 'none', marginBottom: '4px' }}>
                                    <input
                                        type="checkbox"
                                        style={{ width: 'auto' }}
                                        checked={form.eligible_products.includes(prod.id)}
                                        onChange={() => toggleIdInList('eligible_products', prod.id)}
                                    />
                                    {prod.name}
                                </label>
                            ))}
                        </div>
                    </div>
                    <div className="pf-field" style={{ marginBottom: 0 }}>
                        <label>Excluded Products</label>
                        <div style={{ maxHeight: '140px', overflowY: 'auto', border: '1px solid #e2dbd0', padding: '8px', background: '#FFFDF9' }}>
                            {products.map((prod) => (
                                <label key={prod.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', textTransform: 'none', marginBottom: '4px' }}>
                                    <input
                                        type="checkbox"
                                        style={{ width: 'auto' }}
                                        checked={form.excluded_products.includes(prod.id)}
                                        onChange={() => toggleIdInList('excluded_products', prod.id)}
                                    />
                                    {prod.name}
                                </label>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* SECTION D: CUSTOMER RESTRICTIONS */}
            <div className="pf-section">
                <h2 className="pf-section-title">D. Customer &amp; Usage Restrictions</h2>
                <div className="pf-grid-2">
                    <div className="pf-field">
                        <label>Total Global Redemption Limit</label>
                        <input
                            type="number"
                            min="1"
                            placeholder="Unlimited if blank"
                            value={form.usage_limit}
                            onChange={(e) => update('usage_limit', e.target.value)}
                        />
                    </div>
                    <div className="pf-field">
                        <label>Per-Customer Redemption Limit</label>
                        <input
                            type="number"
                            min="1"
                            placeholder="Unlimited if blank"
                            value={form.per_user_limit}
                            onChange={(e) => update('per_user_limit', e.target.value)}
                        />
                    </div>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                    <input
                        type="checkbox"
                        style={{ width: 'auto' }}
                        checked={form.first_time_only}
                        onChange={(e) => update('first_time_only', e.target.checked)}
                    />
                    First-Time Customers Only (no prior non-cancelled orders)
                </label>
            </div>

            {/* SECTION E: VALIDITY */}
            <div className="pf-section">
                <h2 className="pf-section-title">E. Validity Window &amp; Status</h2>
                <div className="pf-grid-2">
                    <div className="pf-field">
                        <label>Valid From *</label>
                        <input
                            type="datetime-local"
                            value={form.valid_from}
                            onChange={(e) => update('valid_from', e.target.value)}
                        />
                    </div>
                    <div className="pf-field">
                        <label>Valid Until *</label>
                        <input
                            type="datetime-local"
                            value={form.valid_until}
                            onChange={(e) => update('valid_until', e.target.value)}
                        />
                        {fieldErrors.valid_until && (
                            <span className="pf-err">{fieldErrors.valid_until}</span>
                        )}
                    </div>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                    <input
                        type="checkbox"
                        style={{ width: 'auto' }}
                        checked={form.is_active}
                        onChange={(e) => update('is_active', e.target.checked)}
                    />
                    Active (Enabled for eligible customers)
                </label>
            </div>

            {/* SECTION F: ADVANCED */}
            <div className="pf-section">
                <h2 className="pf-section-title">F. Advanced Settings</h2>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                    <input
                        type="checkbox"
                        style={{ width: 'auto' }}
                        checked={form.allow_stacking}
                        onChange={(e) => update('allow_stacking', e.target.checked)}
                    />
                    Allow Stacking Policy Flag (currently one promo code per checkout order)
                </label>
            </div>

            <div className="pf-footer-actions">
                <button
                    type="button"
                    className="admin-ops-btn admin-ops-btn-outline"
                    onClick={() => {
                        if (dirty && !window.confirm('Discard unsaved coupon changes?')) return;
                        onCancel();
                    }}
                >
                    Cancel
                </button>
                <button type="submit" className="admin-ops-btn" disabled={saving}>
                    <Save size={14} /> {saving ? 'Saving...' : submitLabel}
                </button>
            </div>
        </form>
    );
}

export default CouponForm;
