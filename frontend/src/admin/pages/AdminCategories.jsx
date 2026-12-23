import { useEffect, useState } from 'react';
import { Search, X, Plus, Edit3, Trash2, Upload } from 'lucide-react';
import {
    getAdminCategories,
    createCategory,
    updateCategory,
    deleteCategory,
} from '../../api/productService';
import './AdminCategories.css';

function AdminCategories() {
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [searchTerm, setSearchTerm] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const pageSize = 10;
    const totalPages = Math.ceil(totalCount / pageSize);

    // Form state
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [name, setName] = useState('');
    const [slug, setSlug] = useState('');
    const [description, setDescription] = useState('');
    const [displayOrder, setDisplayOrder] = useState(0);
    const [isActive, setIsActive] = useState(true);
    const [imageFile, setImageFile] = useState(null);
    const [formError, setFormError] = useState('');
    const [saving, setSaving] = useState(false);

    const fetchCategories = async () => {
        try {
            setLoading(true);
            setError('');
            const data = await getAdminCategories(searchQuery, page);
            setCategories(data.results);
            setTotalCount(data.count);
        } catch {
            setError('Failed to load categories.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCategories();
    }, [searchQuery, page]);

    const handleSearch = (e) => {
        e.preventDefault();
        setPage(1);
        setSearchQuery(searchTerm.trim());
    };

    const handleClear = () => {
        setSearchTerm('');
        setSearchQuery('');
        setPage(1);
    };

    const openAdd = () => {
        setEditingId(null);
        setName('');
        setSlug('');
        setDescription('');
        setDisplayOrder(0);
        setIsActive(true);
        setImageFile(null);
        setFormError('');
        setShowForm(true);
    };

    const openEdit = (cat) => {
        setEditingId(cat.id);
        setName(cat.name);
        setSlug(cat.slug || '');
        setDescription(cat.description || '');
        setDisplayOrder(cat.display_order ?? 0);
        setIsActive(cat.is_active !== false);
        setImageFile(null);
        setFormError('');
        setShowForm(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!name.trim()) {
            setFormError('Category name is required.');
            return;
        }
        setSaving(true);
        setFormError('');
        try {
            const fd = new FormData();
            fd.append('name', name.trim());
            if (slug.trim()) fd.append('slug', slug.trim());
            fd.append('description', description.trim());
            fd.append('display_order', String(Number(displayOrder || 0)));
            fd.append('is_active', String(isActive));
            if (imageFile) fd.append('image', imageFile);

            if (editingId) {
                await updateCategory(editingId, fd);
            } else {
                await createCategory(fd);
            }
            setShowForm(false);
            fetchCategories();
        } catch (err) {
            const data = err.response?.data;
            setFormError(data?.name?.[0] || data?.slug?.[0] || data?.error || 'Failed to save category.');
        } finally {
            setSaving(false);
        }
    };

    const handleSoftDelete = async (cat) => {
        if (!window.confirm(`Soft-delete category "${cat.name}"?`)) return;
        setError('');
        try {
            await deleteCategory(cat.id);
            fetchCategories();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to delete category.');
        }
    };

    return (
        <div className="admin-catalog-page">
            <div className="admin-catalog-header">
                <div>
                    <h1>Categories</h1>
                    <p>Manage storefront product categories.</p>
                </div>
                <button type="button" className="admin-primary-btn" onClick={openAdd}>
                    <Plus size={16} /> Add Category
                </button>
            </div>

            {showForm && (
                <form className="admin-catalog-form" onSubmit={handleSubmit}>
                    <h3>{editingId ? 'Edit Category' : 'New Category'}</h3>
                    {formError && <p className="admin-form-error">{formError}</p>}
                    <input
                        type="text"
                        placeholder="Category name (e.g. Shirts)"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                    <input
                        type="text"
                        placeholder="Slug (optional, auto-generated)"
                        value={slug}
                        onChange={(e) => setSlug(e.target.value)}
                    />
                    <textarea
                        rows={2}
                        placeholder="Description (optional)"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                    />
                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <input
                            type="number"
                            min="0"
                            placeholder="Display Order"
                            value={displayOrder}
                            onChange={(e) => setDisplayOrder(e.target.value)}
                            style={{ width: '140px' }}
                        />
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                            <input
                                type="checkbox"
                                checked={isActive}
                                onChange={(e) => setIsActive(e.target.checked)}
                            />
                            Active
                        </label>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', cursor: 'pointer' }}>
                            <Upload size={14} /> {imageFile ? imageFile.name : 'Category Image (Optional)'}
                            <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                                hidden
                            />
                        </label>
                    </div>
                    <div className="admin-form-actions">
                        <button type="submit" className="admin-primary-btn" disabled={saving}>
                            {saving ? 'Saving...' : editingId ? 'Update' : 'Create'}
                        </button>
                        <button type="button" className="admin-ghost-btn" onClick={() => setShowForm(false)}>
                            Cancel
                        </button>
                    </div>
                </form>
            )}

            <form className="admin-catalog-search" onSubmit={handleSearch}>
                <Search size={17} />
                <input
                    type="text"
                    placeholder="Search categories..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                    <button type="button" onClick={handleClear} aria-label="Clear search">
                        <X size={17} />
                    </button>
                )}
                <button type="submit">Search</button>
            </form>

            <div className="admin-catalog-table-wrap">
                <table className="admin-catalog-table">
                    <thead>
                        <tr>
                            <th>NAME</th>
                            <th>SLUG</th>
                            <th>PRODUCTS</th>
                            <th>CREATED</th>
                            <th>ACTIONS</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan="5">Loading categories...</td></tr>
                        ) : error ? (
                            <tr><td colSpan="5">{error}</td></tr>
                        ) : categories.length === 0 ? (
                            <tr><td colSpan="5">No categories found.</td></tr>
                        ) : (
                            categories.map((cat) => (
                                <tr key={cat.id}>
                                    <td>{cat.name}</td>
                                    <td>{cat.slug}</td>
                                    <td>{cat.product_count ?? 0}</td>
                                    <td>{new Date(cat.created_at).toLocaleDateString()}</td>
                                    <td className="admin-row-actions">
                                        <button type="button" onClick={() => openEdit(cat)}>
                                            <Edit3 size={14} /> Edit
                                        </button>
                                        <button type="button" className="danger" onClick={() => handleSoftDelete(cat)}>
                                            <Trash2 size={14} /> Delete
                                        </button>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            <div className="admin-catalog-pagination">
                <span>
                    Showing {categories.length > 0 ? (page - 1) * pageSize + 1 : 0} - {(page - 1) * pageSize + categories.length} of {totalCount}
                </span>
                <div>
                    <button disabled={page === 1 || loading} onClick={() => setPage(page - 1)}>Previous</button>
                    <span>Page {page} of {totalPages || 1}</span>
                    <button disabled={page >= totalPages || loading} onClick={() => setPage(page + 1)}>Next</button>
                </div>
            </div>
        </div>
    );
}

export default AdminCategories;