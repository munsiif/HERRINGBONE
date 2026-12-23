import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Upload,
    Star,
    Trash2,
    Plus,
    ArrowUp,
    ArrowDown,
    Save,
    Warehouse,
} from 'lucide-react';
import {
    getAllCategoriesForSelect,
    uploadProductImages,
    setPrimaryProductImage,
    deleteProductImage,
    reorderProductImages,
    addProductVariant,
    updateProductVariant,
    deleteProductVariant,
} from '../../api/productService';
import ImageCropModal from './ImageCropModal';
import './ProductForm.css';

const ATTRIBUTE_FIELDS = [
    { key: 'material', label: 'Material', placeholder: 'e.g. 100% Egyptian Cotton' },
    { key: 'fabric', label: 'Fabric', placeholder: 'e.g. Oxford Weave' },
    { key: 'fit', label: 'Fit', placeholder: 'e.g. Tailored Slim Fit' },
    { key: 'pattern', label: 'Pattern', placeholder: 'e.g. Solid / Herringbone' },
    { key: 'sleeve_type', label: 'Sleeve Type', placeholder: 'e.g. Full Sleeve' },
    { key: 'neck_type', label: 'Neck / Collar Type', placeholder: 'e.g. Button-Down Collar' },
    { key: 'occasion', label: 'Occasion', placeholder: 'e.g. Smart Casual / Formal' },
    { key: 'season', label: 'Season', placeholder: 'e.g. All Season / Autumn-Winter' },
    { key: 'care_instructions', label: 'Care Instructions', placeholder: 'e.g. Dry clean or cold gentle wash' },
    { key: 'country_of_origin', label: 'Country of Origin', placeholder: 'e.g. Italy / India' },
];

const slugify = (str) =>
    str
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');

function ProductForm({ initialProduct = null, onSubmitProduct, submitLabel = 'Save Product', onCancel }) {
    const isEdit = Boolean(initialProduct);

    const [categories, setCategories] = useState([]);
    const [form, setForm] = useState({
        name: initialProduct?.name || '',
        slug: initialProduct?.slug || '',
        short_description: initialProduct?.short_description || '',
        description: initialProduct?.description || '',
        highlights: initialProduct?.highlights || '',
        tags: initialProduct?.tags || '',
        category: initialProduct?.category ? String(initialProduct.category) : '',
        price: initialProduct?.price ? String(initialProduct.price) : '',
        discount_price: initialProduct?.discount_price ? String(initialProduct.discount_price) : '',
        seo_title: initialProduct?.seo_title || '',
        seo_description: initialProduct?.seo_description || '',
        is_published: initialProduct ? Boolean(initialProduct.is_published) : false,
    });
    const [slugEditedManually, setSlugEditedManually] = useState(Boolean(initialProduct?.slug));
    const [customCategory, setCustomCategory] = useState('');
    const [attributes, setAttributes] = useState(initialProduct?.attributes || {});

    // Variants state
    const [variants, setVariants] = useState(
        initialProduct?.variants?.length
            ? initialProduct.variants
            : [{ size: '', color: '', sku: '', stock_quantity: 0, low_stock_threshold: 5, is_active: true }]
    );
    const [newVar, setNewVar] = useState({
        size: '',
        color: '',
        sku: '',
        stock_quantity: 0,
        low_stock_threshold: 5,
    });

    // Images state
    const [existingImages, setExistingImages] = useState(initialProduct?.images || []);
    const [queuedImages, setQueuedImages] = useState([]);
    const [cropQueue, setCropQueue] = useState([]);

    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState({});
    const [successMsg, setSuccessMsg] = useState('');

    useEffect(() => {
        getAllCategoriesForSelect()
            .then((cats) => {
                setCategories(cats);
                if (!isEdit && cats.length > 0 && !form.category) {
                    setForm((prev) => ({ ...prev, category: String(cats[0].id) }));
                }
            })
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

    const queuedPreviews = useMemo(
        () => queuedImages.map((file) => ({ file, url: URL.createObjectURL(file) })),
        [queuedImages]
    );

    useEffect(() => {
        return () => queuedPreviews.forEach((p) => URL.revokeObjectURL(p.url));
    }, [queuedPreviews]);

    const discountPct = useMemo(() => {
        const p = Number(form.price);
        const d = Number(form.discount_price);
        if (!p || !d || d <= 0 || d >= p) return 0;
        return Math.round(((p - d) / p) * 100);
    }, [form.price, form.discount_price]);

    const updateField = (key, val) => {
        setDirty(true);
        setForm((prev) => {
            const next = { ...prev, [key]: val };
            if (key === 'name' && !slugEditedManually) {
                next.slug = slugify(val);
            }
            return next;
        });
        if (fieldErrors[key]) {
            setFieldErrors((prev) => ({ ...prev, [key]: '' }));
        }
    };

    const validate = () => {
        const errs = {};
        if (!form.name.trim() || form.name.trim().length < 2) {
            errs.name = 'Product name must be at least 2 characters.';
        }
        if (!form.description.trim() || form.description.trim().length < 5) {
            errs.description = 'Description must be at least 5 characters.';
        }
        const isNewCat = form.category === '__new__' || categories.length === 0;
        if (isNewCat && (!customCategory.trim() || customCategory.trim().length < 2)) {
            errs.category = 'Category name must be at least 2 characters.';
        } else if (!isNewCat && !form.category) {
            errs.category = 'Please select a category.';
        }
        const priceNum = Number(form.price);
        if (!form.price || Number.isNaN(priceNum) || priceNum <= 0) {
            errs.price = 'Regular price must be greater than 0.';
        }
        if (form.discount_price !== '') {
            const discNum = Number(form.discount_price);
            if (Number.isNaN(discNum) || discNum <= 0) {
                errs.discount_price = 'Discount price must be greater than 0.';
            } else if (priceNum && discNum >= priceNum) {
                errs.discount_price = 'Discount price must be less than regular price.';
            }
        }
        if (!isEdit) {
            const skus = new Set();
            const combos = new Set();
            for (const v of variants) {
                if (!v.sku.trim()) {
                    errs.variants = 'Every variant requires a unique SKU.';
                    break;
                }
                const skuUpper = v.sku.trim().toUpperCase();
                if (skus.has(skuUpper)) {
                    errs.variants = `Duplicate SKU "${skuUpper}" in variants.`;
                    break;
                }
                skus.add(skuUpper);
                const combo = `${v.size.trim().toLowerCase()}|${v.color.trim().toLowerCase()}`;
                if (combos.has(combo)) {
                    errs.variants = 'Duplicate size/color combination in variants.';
                    break;
                }
                combos.add(combo);
            }
        }
        setFieldErrors(errs);
        return Object.keys(errs).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSuccessMsg('');
        if (!validate()) return;

        setSaving(true);
        try {
            const cleanedAttrs = {};
            Object.entries(attributes).forEach(([k, v]) => {
                if (String(v || '').trim()) cleanedAttrs[k] = String(v).trim();
            });

            const uniqueSizes = [...new Set(variants.map((v) => v.size?.trim()).filter(Boolean))].join(', ');
            const uniqueColors = [...new Set(variants.map((v) => v.color?.trim()).filter(Boolean))].join(', ');

            const payload = {
                name: form.name.trim(),
                slug: form.slug.trim(),
                short_description: form.short_description.trim(),
                description: form.description.trim(),
                highlights: form.highlights.trim(),
                tags: form.tags.trim(),
                attributes: cleanedAttrs,
                sizes: uniqueSizes,
                colors: uniqueColors,
                price: Number(form.price).toFixed(2),
                discount_price: form.discount_price ? Number(form.discount_price).toFixed(2) : null,
                seo_title: form.seo_title.trim(),
                seo_description: form.seo_description.trim(),
                is_published: form.is_published,
            };

            if (form.category === '__new__' || categories.length === 0) {
                payload.category_input = customCategory.trim();
            } else {
                payload.category = Number(form.category);
            }

            if (!isEdit) {
                payload.variants = variants.map((v) => ({
                    size: v.size.trim(),
                    color: v.color.trim(),
                    sku: v.sku.trim().toUpperCase(),
                    stock_quantity: Number(v.stock_quantity || 0),
                    low_stock_threshold: Number(v.low_stock_threshold || 5),
                    is_active: v.is_active !== false,
                }));
            }

            const savedProduct = await onSubmitProduct(payload, queuedImages);
            if (isEdit && queuedImages.length > 0 && savedProduct?.id) {
                await uploadProductImages(savedProduct.id, queuedImages);
                setQueuedImages([]);
            }
            setDirty(false);
        } catch (err) {
            const data = err.response?.data;
            const firstFieldErr =
                data && typeof data === 'object'
                    ? Object.values(data).flat()[0]
                    : null;
            setError(data?.error || firstFieldErr || 'Failed to save product.');
        } finally {
            setSaving(false);
        }
    };

    // Edit-mode variant handlers
    const handleAddVariantInEdit = async () => {
        if (!initialProduct?.id) return;
        setError('');
        setSuccessMsg('');
        try {
            const res = await addProductVariant(initialProduct.id, newVar);
            setVariants((prev) => [...prev, res.variant]);
            setNewVar({ size: '', color: '', sku: '', stock_quantity: 0, low_stock_threshold: 5 });
            setSuccessMsg('Variant added.');
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to add variant.');
        }
    };

    const handleSaveVariantInEdit = async (variant) => {
        if (!initialProduct?.id) return;
        setError('');
        setSuccessMsg('');
        try {
            const res = await updateProductVariant(initialProduct.id, variant.id, {
                size: variant.size,
                color: variant.color,
                sku: variant.sku,
                low_stock_threshold: Number(variant.low_stock_threshold),
                is_active: variant.is_active,
            });
            setVariants((prev) => prev.map((v) => (v.id === variant.id ? res.variant : v)));
            setSuccessMsg(`Variant ${res.variant.sku} updated.`);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to update variant.');
        }
    };

    const handleDeleteVariantInEdit = async (variantId) => {
        if (!initialProduct?.id) return;
        if (!window.confirm('Delete this variant? Variants referenced by historical orders cannot be deleted.')) {
            return;
        }
        setError('');
        setSuccessMsg('');
        try {
            await deleteProductVariant(initialProduct.id, variantId);
            setVariants((prev) => prev.filter((v) => v.id !== variantId));
            setSuccessMsg('Variant deleted.');
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to delete variant.');
        }
    };

    // Image gallery handlers
    const handleFilesSelected = (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length > 0) {
            setDirty(true);
            setCropQueue((prev) => [...prev, ...files]);
        }
        e.target.value = '';
    };

    const handleSetPrimary = async (imageId) => {
        const res = await setPrimaryProductImage(initialProduct.id, imageId);
        setExistingImages((prev) => prev.map((img) => ({ ...img, is_primary: img.id === imageId })));
        setSuccessMsg(res.message);
    };

    const handleDeleteExistingImg = async (imageId) => {
        if (!window.confirm('Remove this image permanently?')) return;
        await deleteProductImage(initialProduct.id, imageId);
        setExistingImages((prev) => prev.filter((img) => img.id !== imageId));
    };

    const handleMoveExistingImg = async (idx, dir) => {
        const targetIdx = idx + dir;
        if (targetIdx < 0 || targetIdx >= existingImages.length) return;
        const copy = [...existingImages];
        const [moved] = copy.splice(idx, 1);
        copy.splice(targetIdx, 0, moved);
        setExistingImages(copy);
        const res = await reorderProductImages(
            initialProduct.id,
            copy.map((img) => img.id)
        );
        if (res.images) setExistingImages(res.images);
    };

    return (
        <form className="pf-wrap" onSubmit={handleSubmit} noValidate>
            {cropQueue.length > 0 && (
                <ImageCropModal
                    file={cropQueue[0]}
                    onConfirm={(file) => {
                        setQueuedImages((prev) => [...prev, file]);
                        setCropQueue((prev) => prev.slice(1));
                    }}
                    onCancel={() => setCropQueue((prev) => prev.slice(1))}
                />
            )}

            {error && <div className="admin-ops-alert">{error}</div>}
            {successMsg && <div className="admin-ops-success">{successMsg}</div>}

            {/* SECTION A: BASIC INFORMATION */}
            <div className="pf-section">
                <h2 className="pf-section-title">A. Basic Information</h2>
                <div className="pf-grid-2">
                    <div className="pf-field">
                        <label>Product Name *</label>
                        <input
                            type="text"
                            placeholder="e.g. Savile Row Linen Blazer"
                            value={form.name}
                            onChange={(e) => updateField('name', e.target.value)}
                        />
                        {fieldErrors.name && <span className="pf-err">{fieldErrors.name}</span>}
                    </div>
                    <div className="pf-field">
                        <label>Product Slug (URL)</label>
                        <input
                            type="text"
                            placeholder="auto-generated-from-name"
                            value={form.slug}
                            onChange={(e) => {
                                setSlugEditedManually(true);
                                updateField('slug', e.target.value);
                            }}
                        />
                    </div>
                </div>

                <div className="pf-grid-2">
                    <div className="pf-field">
                        <label>Category *</label>
                        <select
                            value={categories.length === 0 ? '__new__' : form.category}
                            onChange={(e) => updateField('category', e.target.value)}
                        >
                            <option value="">Select category...</option>
                            {categories.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                    {cat.name}
                                </option>
                            ))}
                            <option value="__new__">+ Create New Category</option>
                        </select>
                        {(form.category === '__new__' || categories.length === 0) && (
                            <input
                                type="text"
                                placeholder="New category name"
                                value={customCategory}
                                onChange={(e) => setCustomCategory(e.target.value)}
                                style={{ marginTop: '8px' }}
                            />
                        )}
                        {fieldErrors.category && <span className="pf-err">{fieldErrors.category}</span>}
                    </div>

                    <div className="pf-field">
                        <label>Tags (Comma-separated)</label>
                        <input
                            type="text"
                            placeholder="e.g. linen, summer, tailoring, old-money"
                            value={form.tags}
                            onChange={(e) => updateField('tags', e.target.value)}
                        />
                    </div>
                </div>

                <div className="pf-field">
                    <label>Short Description</label>
                    <input
                        type="text"
                        maxLength={320}
                        placeholder="Concise editorial summary for product cards & previews"
                        value={form.short_description}
                        onChange={(e) => updateField('short_description', e.target.value)}
                    />
                </div>

                <div className="pf-field">
                    <label>Full Description *</label>
                    <textarea
                        rows={4}
                        placeholder="Detailed craftsmanship, silhouette, and heritage notes..."
                        value={form.description}
                        onChange={(e) => updateField('description', e.target.value)}
                    />
                    {fieldErrors.description && <span className="pf-err">{fieldErrors.description}</span>}
                </div>

                <div className="pf-field">
                    <label>Garment Highlights (One per line)</label>
                    <textarea
                        rows={3}
                        placeholder="100% Loro Piana wool&#10;Horn buttons&#10;Half-canvas construction"
                        value={form.highlights}
                        onChange={(e) => updateField('highlights', e.target.value)}
                    />
                </div>
            </div>

            {/* SECTION B: PRICING */}
            <div className="pf-section">
                <h2 className="pf-section-title">
                    <span>B. Pricing</span>
                    {discountPct > 0 && <span className="pf-discount-pill">{discountPct}% OFF</span>}
                </h2>
                <div className="pf-grid-3">
                    <div className="pf-field">
                        <label>Regular Price (₹) *</label>
                        <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={form.price}
                            onChange={(e) => updateField('price', e.target.value)}
                        />
                        {fieldErrors.price && <span className="pf-err">{fieldErrors.price}</span>}
                    </div>
                    <div className="pf-field">
                        <label>Discount Price (₹)</label>
                        <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            placeholder="Optional"
                            value={form.discount_price}
                            onChange={(e) => updateField('discount_price', e.target.value)}
                        />
                        {fieldErrors.discount_price && (
                            <span className="pf-err">{fieldErrors.discount_price}</span>
                        )}
                    </div>
                    <div className="pf-field">
                        <label>Tax Configuration</label>
                        <input type="text" value="5% GST (Standard Checkout Rate)" disabled />
                    </div>
                </div>
            </div>

            {/* SECTION C: PRODUCT VARIANTS */}
            <div className="pf-section">
                <h2 className="pf-section-title">
                    <span>C. Product Variants &amp; SKUs</span>
                    {isEdit && (
                        <Link to="/admin/inventory" className="admin-ops-btn admin-ops-btn-outline">
                            <Warehouse size={13} /> Manage Stock in Inventory
                        </Link>
                    )}
                </h2>

                {fieldErrors.variants && <div className="admin-ops-alert">{fieldErrors.variants}</div>}

                <table className="pf-variant-table">
                    <thead>
                        <tr>
                            <th>Size</th>
                            <th>Color</th>
                            <th>Unique SKU *</th>
                            <th>{isEdit ? 'Available Stock (Read-Only)' : 'Initial Stock'}</th>
                            <th>Low Threshold</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {variants.map((v, idx) => (
                            <tr key={v.id || idx}>
                                <td>
                                    <input
                                        type="text"
                                        placeholder="e.g. M"
                                        value={v.size}
                                        onChange={(e) => {
                                            setDirty(true);
                                            const copy = [...variants];
                                            copy[idx] = { ...copy[idx], size: e.target.value };
                                            setVariants(copy);
                                        }}
                                    />
                                </td>
                                <td>
                                    <input
                                        type="text"
                                        placeholder="e.g. Navy"
                                        value={v.color}
                                        onChange={(e) => {
                                            setDirty(true);
                                            const copy = [...variants];
                                            copy[idx] = { ...copy[idx], color: e.target.value };
                                            setVariants(copy);
                                        }}
                                    />
                                </td>
                                <td>
                                    <input
                                        type="text"
                                        placeholder="HB-SKU-01"
                                        value={v.sku}
                                        onChange={(e) => {
                                            setDirty(true);
                                            const copy = [...variants];
                                            copy[idx] = { ...copy[idx], sku: e.target.value };
                                            setVariants(copy);
                                        }}
                                    />
                                </td>
                                <td>
                                    {isEdit ? (
                                        <strong>{v.stock_quantity}</strong>
                                    ) : (
                                        <input
                                            type="number"
                                            min="0"
                                            value={v.stock_quantity}
                                            onChange={(e) => {
                                                setDirty(true);
                                                const copy = [...variants];
                                                copy[idx] = {
                                                    ...copy[idx],
                                                    stock_quantity: Number(e.target.value),
                                                };
                                                setVariants(copy);
                                            }}
                                        />
                                    )}
                                </td>
                                <td>
                                    <input
                                        type="number"
                                        min="0"
                                        value={v.low_stock_threshold}
                                        onChange={(e) => {
                                            setDirty(true);
                                            const copy = [...variants];
                                            copy[idx] = {
                                                ...copy[idx],
                                                low_stock_threshold: Number(e.target.value),
                                            };
                                            setVariants(copy);
                                        }}
                                    />
                                </td>
                                <td>
                                    {isEdit ? (
                                        <div style={{ display: 'flex', gap: '6px' }}>
                                            <button
                                                type="button"
                                                className="admin-ops-btn admin-ops-btn-outline"
                                                onClick={() => handleSaveVariantInEdit(v)}
                                            >
                                                Save
                                            </button>
                                            <button
                                                type="button"
                                                className="admin-ops-btn admin-ops-btn-danger"
                                                onClick={() => handleDeleteVariantInEdit(v.id)}
                                            >
                                                <Trash2 size={12} />
                                            </button>
                                        </div>
                                    ) : (
                                        variants.length > 1 && (
                                            <button
                                                type="button"
                                                className="admin-ops-btn admin-ops-btn-outline"
                                                onClick={() =>
                                                    setVariants((prev) => prev.filter((_, i) => i !== idx))
                                                }
                                            >
                                                <Trash2 size={12} />
                                            </button>
                                        )
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                {!isEdit ? (
                    <button
                        type="button"
                        className="admin-ops-btn admin-ops-btn-outline"
                        onClick={() =>
                            setVariants((prev) => [
                                ...prev,
                                {
                                    size: '',
                                    color: '',
                                    sku: '',
                                    stock_quantity: 0,
                                    low_stock_threshold: 5,
                                    is_active: true,
                                },
                            ])
                        }
                    >
                        <Plus size={13} /> Add Variant Row
                    </button>
                ) : (
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr 1.4fr 1fr 1fr auto',
                            gap: '8px',
                            alignItems: 'end',
                            paddingTop: '10px',
                            borderTop: '1px solid #f0ebe1',
                        }}
                    >
                        <div className="pf-field" style={{ marginBottom: 0 }}>
                            <label>New Size</label>
                            <input
                                type="text"
                                value={newVar.size}
                                onChange={(e) => setNewVar({ ...newVar, size: e.target.value })}
                            />
                        </div>
                        <div className="pf-field" style={{ marginBottom: 0 }}>
                            <label>New Color</label>
                            <input
                                type="text"
                                value={newVar.color}
                                onChange={(e) => setNewVar({ ...newVar, color: e.target.value })}
                            />
                        </div>
                        <div className="pf-field" style={{ marginBottom: 0 }}>
                            <label>New SKU *</label>
                            <input
                                type="text"
                                value={newVar.sku}
                                onChange={(e) => setNewVar({ ...newVar, sku: e.target.value })}
                            />
                        </div>
                        <div className="pf-field" style={{ marginBottom: 0 }}>
                            <label>Init Stock</label>
                            <input
                                type="number"
                                min="0"
                                value={newVar.stock_quantity}
                                onChange={(e) =>
                                    setNewVar({ ...newVar, stock_quantity: Number(e.target.value) })
                                }
                            />
                        </div>
                        <div className="pf-field" style={{ marginBottom: 0 }}>
                            <label>Threshold</label>
                            <input
                                type="number"
                                min="0"
                                value={newVar.low_stock_threshold}
                                onChange={(e) =>
                                    setNewVar({
                                        ...newVar,
                                        low_stock_threshold: Number(e.target.value),
                                    })
                                }
                            />
                        </div>
                        <button
                            type="button"
                            className="admin-ops-btn"
                            onClick={handleAddVariantInEdit}
                        >
                            <Plus size={13} /> Add
                        </button>
                    </div>
                )}
            </div>

            {/* SECTION D: FASHION ATTRIBUTES */}
            <div className="pf-section">
                <h2 className="pf-section-title">D. Sartorial &amp; Fashion Attributes (Optional)</h2>
                <div className="pf-grid-2">
                    {ATTRIBUTE_FIELDS.map((attr) => (
                        <div className="pf-field" key={attr.key}>
                            <label>{attr.label}</label>
                            <input
                                type="text"
                                placeholder={attr.placeholder}
                                value={attributes[attr.key] || ''}
                                onChange={(e) => {
                                    setDirty(true);
                                    setAttributes((prev) => ({
                                        ...prev,
                                        [attr.key]: e.target.value,
                                    }));
                                }}
                            />
                        </div>
                    ))}
                </div>
            </div>

            {/* SECTION E: PRODUCT IMAGES */}
            <div className="pf-section">
                <h2 className="pf-section-title">E. Product Imagery</h2>
                <label className="admin-upload-label">
                    <Upload size={15} />
                    <span>Upload &amp; Crop Images (JPEG, PNG, WebP · Max 5MB)</span>
                    <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleFilesSelected}
                        hidden
                    />
                </label>

                {existingImages.length > 0 && (
                    <div className="pf-gallery">
                        {existingImages.map((img, idx) => (
                            <div className="pf-img-card" key={img.id}>
                                <img src={img.image_url} alt="Product" />
                                <div className="pf-img-actions">
                                    <button
                                        type="button"
                                        className={img.is_primary ? 'is-primary' : ''}
                                        title="Set as Primary"
                                        onClick={() => handleSetPrimary(img.id)}
                                    >
                                        <Star size={12} />
                                    </button>
                                    <button
                                        type="button"
                                        disabled={idx === 0}
                                        title="Move Earlier"
                                        onClick={() => handleMoveExistingImg(idx, -1)}
                                    >
                                        <ArrowUp size={12} />
                                    </button>
                                    <button
                                        type="button"
                                        disabled={idx === existingImages.length - 1}
                                        title="Move Later"
                                        onClick={() => handleMoveExistingImg(idx, 1)}
                                    >
                                        <ArrowDown size={12} />
                                    </button>
                                    <button
                                        type="button"
                                        title="Remove"
                                        onClick={() => handleDeleteExistingImg(img.id)}
                                    >
                                        <Trash2 size={12} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {queuedPreviews.length > 0 && (
                    <>
                        <p className="pf-hint" style={{ marginTop: '12px' }}>
                            Queued new images (will upload on save):
                        </p>
                        <div className="pf-gallery">
                            {queuedPreviews.map((item, idx) => (
                                <div className="pf-img-card" key={idx}>
                                    <img src={item.url} alt="Queued preview" />
                                    <div className="pf-img-actions">
                                        <span className="pf-hint">Pending</span>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setQueuedImages((prev) => prev.filter((_, i) => i !== idx))
                                            }
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {/* SECTION F: SEO & VISIBILITY */}
            <div className="pf-section">
                <h2 className="pf-section-title">F. SEO &amp; Publication</h2>
                <div className="pf-field">
                    <label>SEO Title</label>
                    <input
                        type="text"
                        maxLength={160}
                        placeholder="Optional search engine title"
                        value={form.seo_title}
                        onChange={(e) => updateField('seo_title', e.target.value)}
                    />
                </div>
                <div className="pf-field">
                    <label>SEO Meta Description</label>
                    <textarea
                        rows={2}
                        maxLength={320}
                        placeholder="Optional search engine meta description"
                        value={form.seo_description}
                        onChange={(e) => updateField('seo_description', e.target.value)}
                    />
                </div>
                <div className="pf-field" style={{ marginBottom: 0 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                        <input
                            type="checkbox"
                            style={{ width: 'auto' }}
                            checked={form.is_published}
                            onChange={(e) => updateField('is_published', e.target.checked)}
                        />
                        Published (Visible on customer storefront)
                    </label>
                </div>
            </div>

            <div className="pf-footer-actions">
                <button
                    type="button"
                    className="admin-ops-btn admin-ops-btn-outline"
                    onClick={() => {
                        if (dirty && !window.confirm('Discard unsaved changes?')) return;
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

export default ProductForm;
