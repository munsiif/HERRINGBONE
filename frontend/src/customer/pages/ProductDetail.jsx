import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Heart, ShoppingBag, Check, AlertTriangle, ZoomIn } from 'lucide-react';
import { getStoreProductDetail } from '../../api/catalogService';
import ProductCard from '../components/ProductCard';
import ProductReviews from '../components/ProductReviews';
import './ProductDetail.css';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
function ProductDetail() {
    const { slug } = useParams();
    const navigate = useNavigate();

    const [product, setProduct] = useState(null);
    const [activeImgIndex, setActiveImgIndex] = useState(0);
    const [zoomed, setZoomed] = useState(false);
    const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
    const { isAuthenticated } = useAuth();
    const { addToCart } = useCart();
    const { isWishlisted, toggleWishlist } = useWishlist();
    const [addingToCart, setAddingToCart] = useState(false);
    const [cartError, setCartError] = useState('');
    const [loading, setLoading] = useState(true);
    const [unavailable, setUnavailable] = useState(false);
    const [selectedSize, setSelectedSize] = useState('');
    const [selectedColor, setSelectedColor] = useState('');

    useEffect(() => {
        let redirectTimer;
        const fetchProduct = async () => {
            try {
                setLoading(true);
                setUnavailable(false);
                setActiveImgIndex(0);
                const data = await getStoreProductDetail(slug);
                setProduct(data);
                const activeVars = data.variants || [];
                const preferred = activeVars.find((v) => v.stock_quantity > 0) || activeVars[0];
                setSelectedSize(preferred?.size || '');
                setSelectedColor(preferred?.color || '');
            } catch {
                setUnavailable(true);
                redirectTimer = setTimeout(() => navigate('/shop', { replace: true }), 2500);
            } finally {
                setLoading(false);
            }
        };
        fetchProduct();
        return () => clearTimeout(redirectTimer);
    }, [slug, navigate]);

    const handleMouseMove = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        setZoomOrigin({ x, y });
    };

    const handleAddToCart = async () => {
        if (!isAuthenticated) {
            navigate('/login');
            return;
        }
        setCartError('');
        setAddingToCart(true);
        try {
            await addToCart(product.id, 1, selectedSize, selectedColor);
            navigate('/cart');
        } catch (err) {
            setCartError(err.response?.data?.error || 'Could not add item to bag.');
        } finally {
            setAddingToCart(false);
        }
    };

    const handleToggleWishlist = async () => {
        if (!isAuthenticated) {
            navigate('/login');
            return;
        }
        await toggleWishlist(product.id);
    };

    if (loading) {
        return <div className="hb-pd-status">Loading garment details...</div>;
    }

    if (unavailable || !product) {
        return (
            <div className="hb-pd-unavailable">
                <AlertTriangle size={34} />
                <h2>Product Currently Unavailable</h2>
                <p>This piece is no longer available. Redirecting you to the collection...</p>
                <Link to="/shop" className="hb-pd-back-btn">RETURN TO COLLECTION</Link>
            </div>
        );
    }

    const images = product.images?.length
        ? product.images
        : [{ id: 0, image_url: 'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=800' }];

    const activeImage = images[activeImgIndex]?.image_url;
    const hasDiscount = product.discount_price && Number(product.discount_price) < Number(product.price);
    const displayPrice = hasDiscount ? product.discount_price : product.price;

    const highlightLines = product.highlights
        ? product.highlights.split('\n').map((l) => l.trim()).filter(Boolean)
        : [
            'Crafted from natural luxury fibers',
            'Savile Row & Northern Italian tailoring',
            'Complimentary sartorial alterations',
        ];

    const variants = product.variants || [];
    const sizeOptions = [...new Set(variants.map((v) => v.size).filter(Boolean))];
    const colorOptions = [...new Set(variants.map((v) => v.color).filter(Boolean))];
    const activeVariant =
        variants.find(
            (v) =>
                (v.size || '').toLowerCase() === (selectedSize || '').toLowerCase() &&
                (v.color || '').toLowerCase() === (selectedColor || '').toLowerCase()
        ) || (variants.length === 1 ? variants[0] : null);

    const effectiveStock = activeVariant ? activeVariant.stock_quantity : product.stock;
    const attributeEntries = Object.entries(product.attributes || {}).filter(([, val]) => Boolean(val));

    return (
        <div className="hb-pd-page">
            {/* Breadcrumbs */}
            <div className="hb-pd-breadcrumbs">
                <Link to="/">HOME</Link>
                <span>/</span>
                <Link to="/shop">COLLECTION</Link>
                <span>/</span>
                <Link to={`/shop?category=${product.category_slug}`}>{product.category_name}</Link>
                <span>/</span>
                <strong>{product.name}</strong>
            </div>

            <section className="hb-pd-main">
                {/* Image Gallery with Hover Zoom */}
                <div className="hb-pd-gallery">
                    <div className="hb-pd-thumbs">
                        {images.map((img, idx) => (
                            <button
                                key={img.id}
                                type="button"
                                className={idx === activeImgIndex ? 'active' : ''}
                                onClick={() => setActiveImgIndex(idx)}
                            >
                                <img src={img.image_url} alt={`${product.name} ${idx + 1}`} />
                            </button>
                        ))}
                    </div>

                    <div
                        className={`hb-pd-stage ${zoomed ? 'is-zoomed' : ''}`}
                        onMouseEnter={() => setZoomed(true)}
                        onMouseLeave={() => setZoomed(false)}
                        onMouseMove={handleMouseMove}
                    >
                        {product.discount_percent > 0 && (
                            <span className="hb-pd-discount-badge">{product.discount_percent}% OFF</span>
                        )}
                        <span className="hb-pd-zoom-hint"><ZoomIn size={14} /> Hover to zoom</span>
                        <img
                            src={activeImage}
                            alt={product.name}
                            style={{ transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%` }}
                        />
                    </div>
                </div>

                {/* Product Info */}
                <div className="hb-pd-info">
                    <span className="hb-pd-category">{product.category_name}</span>
                    <h1>{product.name}</h1>

                    <div className="hb-pd-pricing">
                        <span className="hb-pd-price">₹{Number(displayPrice).toLocaleString('en-IN')}</span>
                        {hasDiscount && (
                            <span className="hb-pd-mrp">₹{Number(product.price).toLocaleString('en-IN')}</span>
                        )}
                    </div>
                    <div className="hb-pd-stock">
                        {effectiveStock > 5 ? (
                            <span className="in-stock">
                                In Stock ({effectiveStock} available)
                                {activeVariant?.sku ? ` · SKU: ${activeVariant.sku}` : ''}
                            </span>
                        ) : effectiveStock > 0 ? (
                            <span className="low-stock">
                                Low Stock — Only {effectiveStock} left
                                {activeVariant?.sku ? ` · SKU: ${activeVariant.sku}` : ''}
                            </span>
                        ) : (
                            <span className="low-stock" style={{ color: '#9B1C1C' }}>
                                {variants.length > 0 && !activeVariant
                                    ? 'This size & color combination is unavailable'
                                    : 'Out of Stock'}
                            </span>
                        )}
                    </div>

                    {(sizeOptions.length > 0 || colorOptions.length > 0) && (
                        <div className="hb-pd-variants">
                            {sizeOptions.length > 0 && (
                                <div className="hb-pd-var-group">
                                    <span className="hb-pd-var-label">
                                        SIZE: <strong>{selectedSize || 'Select'}</strong>
                                    </span>
                                    <div className="hb-pd-var-options">
                                        {sizeOptions.map((sz) => {
                                            const matchingForSize = variants.filter((v) => v.size === sz);
                                            const hasStock = matchingForSize.some((v) => v.stock_quantity > 0);
                                            return (
                                                <button
                                                    key={sz}
                                                    type="button"
                                                    className={`hb-pd-var-btn ${selectedSize === sz ? 'active' : ''}`}
                                                    disabled={!hasStock}
                                                    onClick={() => {
                                                        setSelectedSize(sz);
                                                        setCartError('');
                                                        const sameColor = variants.find(
                                                            (v) => v.size === sz && v.color === selectedColor && v.stock_quantity > 0
                                                        );
                                                        if (!sameColor) {
                                                            const fallback =
                                                                variants.find((v) => v.size === sz && v.stock_quantity > 0) ||
                                                                variants.find((v) => v.size === sz);
                                                            if (fallback) setSelectedColor(fallback.color || '');
                                                        }
                                                    }}
                                                >
                                                    {sz}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {colorOptions.length > 0 && (
                                <div className="hb-pd-var-group">
                                    <span className="hb-pd-var-label">
                                        COLOR: <strong>{selectedColor || 'Select'}</strong>
                                    </span>
                                    <div className="hb-pd-var-options">
                                        {colorOptions.map((col) => {
                                            const matchingForColor = variants.filter((v) => v.color === col);
                                            const hasStock = matchingForColor.some((v) => v.stock_quantity > 0);
                                            return (
                                                <button
                                                    key={col}
                                                    type="button"
                                                    className={`hb-pd-var-btn ${selectedColor === col ? 'active' : ''}`}
                                                    disabled={!hasStock}
                                                    onClick={() => {
                                                        setSelectedColor(col);
                                                        setCartError('');
                                                        const sameSize = variants.find(
                                                            (v) => v.color === col && v.size === selectedSize && v.stock_quantity > 0
                                                        );
                                                        if (!sameSize) {
                                                            const fallback =
                                                                variants.find((v) => v.color === col && v.stock_quantity > 0) ||
                                                                variants.find((v) => v.color === col);
                                                            if (fallback) setSelectedSize(fallback.size || '');
                                                        }
                                                    }}
                                                >
                                                    {col}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    <p className="hb-pd-desc">{product.description}</p>

                    <div className="hb-pd-highlights">
                        <h3>GARMENT HIGHLIGHTS</h3>
                        <ul>
                            {highlightLines.map((item) => (
                                <li key={item}><Check size={14} /> <span>{item}</span></li>
                            ))}
                        </ul>
                    </div>

                    {attributeEntries.length > 0 && (
                        <div className="hb-pd-attrs">
                            <h3>SARTORIAL SPECIFICATIONS</h3>
                            <div className="hb-pd-attr-grid">
                                {attributeEntries.map(([key, val]) => (
                                    <div key={key} className="hb-pd-attr-item">
                                        <span>{key.replace(/_/g, ' ').toUpperCase()}</span>
                                        <strong>{val}</strong>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {cartError && (
                        <p style={{ color: '#9B1C1C', fontSize: '12.5px', marginBottom: '10px' }}>
                            {cartError}
                        </p>
                    )}

                    <div className="hb-pd-actions">
                        <button
                            type="button"
                            className="hb-pd-cart-btn"
                            onClick={handleAddToCart}
                            disabled={addingToCart || effectiveStock <= 0}
                        >
                            <ShoppingBag size={16} />{' '}
                            {addingToCart
                                ? 'ADDING...'
                                : effectiveStock <= 0
                                ? 'UNAVAILABLE'
                                : 'ADD TO BAG'}
                        </button>
                        <button
                            type="button"
                            className="hb-pd-wish-btn"
                            onClick={handleToggleWishlist}
                            aria-label="Toggle wishlist"
                        >
                            <Heart size={18} fill={isWishlisted(product.id) ? '#142B49' : 'none'} />
                        </button>
                    </div>
                </div>
            </section>

            {/* Customer Reviews */}
            <ProductReviews product={product} />

            {/* Related Products */}
            {product.related_products?.length > 0 && (
                <section className="hb-pd-related">
                    <div className="hb-pd-related-head">
                        <span>COMPLEMENTARY PIECES</span>
                        <h2>YOU MAY ALSO APPRECIATE</h2>
                    </div>
                    <div className="hb-pd-related-grid">
                        {product.related_products.map((rel) => (
                            <ProductCard key={rel.id} product={rel} />
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
}

export default ProductDetail;