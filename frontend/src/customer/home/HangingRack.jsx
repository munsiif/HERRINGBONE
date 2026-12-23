import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import customerAxios from '../../api/customerAxios';
import rackTrousersImg from '../../assets/rack-1-trousers.jpg';
import rackLoafersImg from '../../assets/rack-2-loafers.jpg';
import rackShirtImg from '../../assets/rack-3-shirt.jpg';
import rackKnitPoloImg from '../../assets/rack-4-knit-polo.jpg';
import rackWatchImg from '../../assets/rack-5-watch.jpg';
import './HangingRack.css';

const RACK_LOCAL_IMAGES = [
    rackTrousersImg,
    rackLoafersImg,
    rackShirtImg,
    rackKnitPoloImg,
    rackWatchImg,
];

function resolveRackItem(item, idx) {
    const localImg = RACK_LOCAL_IMAGES[idx % RACK_LOCAL_IMAGES.length];
    const isOldUnsplash = (url) => !url || url.includes('images.unsplash.com');

    return {
        ...item,
        rack_image_url: isOldUnsplash(item.rack_image_url) ? localImg : item.rack_image_url,
        front_image_url: isOldUnsplash(item.front_image_url) ? localImg : item.front_image_url,
        back_image_url: isOldUnsplash(item.back_image_url) ? localImg : item.back_image_url,
    };
}

const FALLBACK_COLLECTION = {
    title: 'THE CLASSIC COLLECTION',
    slug: 'classic-collection',
    cta_label: 'EXPLORE THE COLLECTION',
    cta_url: '/shop',
    is_active: true,
    items: [
        {
            id: 1,
            product_slug: 'henley-pleated-flannel-trousers',
            title: 'Henley Pinstripe Pleated Trousers',
            subtitle: 'Combed Worsted Flannel · Espresso Pinstripe',
            badge_text: 'ZERO POLYESTER',
            fit_note: 'High-rise double forward pleats with wide tailored drape and crisp chalk pinstripes.',
            rack_image_url: rackTrousersImg,
            front_image_url: rackTrousersImg,
            back_image_url: rackTrousersImg,
            sort_order: 1,
        },
        {
            id: 2,
            product_slug: 'belgravia-penny-loafers',
            title: 'Belgravia Leather Penny Loafers',
            subtitle: 'Pebbled Full-Grain Calfskin · Dark Espresso',
            badge_text: 'HAND-WELTED',
            fit_note: 'Goodyear-welted lug sole paired with supple hand-burnished espresso leather.',
            rack_image_url: rackLoafersImg,
            front_image_url: rackLoafersImg,
            back_image_url: rackLoafersImg,
            sort_order: 2,
        },
        {
            id: 3,
            product_slug: 'savile-poplin-dress-shirt',
            title: 'Savile Sky Textured Shirt',
            subtitle: 'Breathable Cotton-Linen · Riviera Blue',
            badge_text: 'HERITAGE WEAVE',
            fit_note: 'Relaxed spread collar with single-needle side seams and mother-of-pearl buttons.',
            rack_image_url: rackShirtImg,
            front_image_url: rackShirtImg,
            back_image_url: rackShirtImg,
            sort_order: 3,
        },
        {
            id: 4,
            product_slug: 'kensington-merino-knit-polo',
            title: 'Kensington Cable-Knit Quarter-Zip',
            subtitle: 'Extra-Fine Zegna Baruffa Merino · Cream',
            badge_text: 'SEASONAL ESSENTIAL',
            fit_note: 'Chunky heritage cable weave with ribbed cuffs and a structured zip collar.',
            rack_image_url: rackKnitPoloImg,
            front_image_url: rackKnitPoloImg,
            back_image_url: rackKnitPoloImg,
            sort_order: 4,
        },
        {
            id: 5,
            product_slug: 'mayfair-heritage-dress-watch',
            title: 'Mayfair Heritage Tank Watch',
            subtitle: 'Gold-Tone Case · Oxblood Crocodile Strap',
            badge_text: 'ATELIER ARCHIVE',
            fit_note: 'Classic rectangular Roman-numeral dial finished with a hand-stitched leather strap.',
            rack_image_url: rackWatchImg,
            front_image_url: rackWatchImg,
            back_image_url: rackWatchImg,
            sort_order: 5,
        },
    ],
};

function GarmentFallbackIllustration({ title }) {
    return (
        <div className="hb-rack-fallback" aria-label={title}>
            <svg viewBox="0 0 120 150" className="hb-rack-fallback-svg" aria-hidden="true">
                <path
                    d="M42 22 C48 16, 72 16, 78 22 L102 38 L92 64 L78 56 L78 134 L42 134 L42 56 L28 64 L18 38 Z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                />
                <path
                    d="M46 22 L60 48 L74 22"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                />
                <line x1="60" y1="48" x2="60" y2="134" stroke="currentColor" strokeWidth="1.4" strokeDasharray="3 3" />
            </svg>
            <span className="hb-rack-fallback-label">{title}</span>
        </div>
    );
}

function HangingRack({
    collectionSlug = 'classic-collection',
    onNavigateProduct,
    onNavigateCollection,
    showEditorBar = false,
}) {
    const [collection, setCollection] = useState(FALLBACK_COLLECTION);
    const [activeId, setActiveId] = useState(FALLBACK_COLLECTION.items[0]?.id ?? null);
    const [hoveredId, setHoveredId] = useState(null);
    const [expandedItem, setExpandedItem] = useState(null);
    const [viewSide, setViewSide] = useState('front');
    const [brokenImages, setBrokenImages] = useState({});
    const [editorPrompt, setEditorPrompt] = useState('');

    useEffect(() => {
        let isMounted = true;

        const fetchRack = async () => {
            try {
                const res = await customerAxios.get('/rack/', {
                    params: { collection: collectionSlug },
                });
                if (!isMounted) return;
                const data = res.data;
                if (data && Array.isArray(data.items) && data.items.length > 0) {
                    const resolvedItems = data.items.map((item, idx) => resolveRackItem(item, idx));
                    setCollection({ ...data, items: resolvedItems });
                    setActiveId(resolvedItems[0].id);
                    setExpandedItem(null);
                }
            } catch {
                // Keep safe fallback sample data when backend is unseeded or offline
            }
        };

        fetchRack();
        return () => {
            isMounted = false;
        };
    }, [collectionSlug]);

    const items = useMemo(() => collection?.items || [], [collection]);

    const focusedId = hoveredId ?? expandedItem?.id ?? activeId ?? items[0]?.id;
    const focusedItem = useMemo(
        () => items.find((item) => item.id === focusedId) || items[0] || null,
        [items, focusedId]
    );

    const markImageBroken = (key) => {
        setBrokenImages((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
    };

    const handleGarmentClick = (item) => {
        setActiveId(item.id);
        setViewSide('front');
        setExpandedItem((prev) => (prev?.id === item.id ? null : item));
    };

    const handleExploreCollection = () => {
        if (onNavigateCollection && collection?.cta_url) {
            onNavigateCollection(collection.cta_url);
            return;
        }
        if (collection?.cta_url) {
            window.location.href = collection.cta_url;
        }
    };

    const handleInspectProduct = (item) => {
        if (!item?.product_slug) return;
        if (onNavigateProduct) {
            onNavigateProduct(item.product_slug);
        }
    };

    const inspectorImageUrl = expandedItem
        ? viewSide === 'back'
            ? expandedItem.back_image_url || expandedItem.front_image_url || expandedItem.rack_image_url
            : expandedItem.front_image_url || expandedItem.rack_image_url || expandedItem.back_image_url
        : '';

    const inspectorKey = expandedItem ? `inspector-${expandedItem.id}-${viewSide}` : '';

    return (
        <section id="classic-collection" className="hb-rack-section" aria-label="Interactive Hanging Rack Lookbook">
            <div className="hb-rack-container">
                <header className="hb-rack-header">
                    <span className="hb-rack-eyebrow">SIGNATURE SELECTIONS · ARCHIVAL LOOKBOOK</span>
                    <h2 className="hb-rack-title">{collection?.title || 'THE CLASSIC COLLECTION'}</h2>
                    <p className="hb-rack-lead">
                        Hover across the rail to preview silhouette &amp; cloth, or select any garment to inspect front and back tailoring.
                    </p>
                </header>

                {/* Horizontal Hanging Rack Rail */}
                <div className="hb-rack-stage">
                    <div className="hb-rack-rail" aria-hidden="true">
                        <span className="hb-rack-rail-cap hb-rack-rail-cap--left" />
                        <span className="hb-rack-rail-bar" />
                        <span className="hb-rack-rail-cap hb-rack-rail-cap--right" />
                    </div>

                    <div
                        className={`hb-rack-garments ${hoveredId !== null ? 'has-hover' : ''}`}
                        role="list"
                    >
                        {items.map((item) => {
                            const isFocused = focusedId === item.id;
                            const isHovered = hoveredId === item.id;
                            const isDimmed = hoveredId !== null && !isHovered;
                            const isExpanded = expandedItem?.id === item.id;

                            const rackSrc = item.rack_image_url || item.front_image_url;
                            const imgKey = `rack-${item.id}`;
                            const showFallback = !rackSrc || brokenImages[imgKey];

                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    role="listitem"
                                    className={[
                                        'hb-rack-item',
                                        isFocused ? 'is-active' : '',
                                        isHovered ? 'is-hovered' : '',
                                        isDimmed ? 'is-dimmed' : '',
                                        isExpanded ? 'is-expanded' : '',
                                    ]
                                        .filter(Boolean)
                                        .join(' ')}
                                    onMouseEnter={() => {
                                        setHoveredId(item.id);
                                        setActiveId(item.id);
                                    }}
                                    onMouseLeave={() => setHoveredId(null)}
                                    onFocus={() => {
                                        setHoveredId(item.id);
                                        setActiveId(item.id);
                                    }}
                                    onBlur={() => setHoveredId(null)}
                                    onClick={() => handleGarmentClick(item)}
                                    aria-expanded={isExpanded}
                                >
                                    <span className="hb-rack-hook" aria-hidden="true">
                                        <svg viewBox="0 0 36 34" className="hb-rack-hook-svg">
                                            <path
                                                d="M18 3 C18 0.5, 22 0.5, 22 4 C22 7.5, 18 8.5, 18 12 L18 16"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="1.8"
                                                strokeLinecap="round"
                                            />
                                            <path
                                                d="M4 29 L18 16 L32 29"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="2.2"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                            />
                                        </svg>
                                    </span>

                                    <div className="hb-rack-garment-frame">
                                        {showFallback ? (
                                            <GarmentFallbackIllustration title={item.title} />
                                        ) : (
                                            <img
                                                src={rackSrc}
                                                alt={item.title}
                                                className="hb-rack-garment-img"
                                                loading="lazy"
                                                onError={() => markImageBroken(imgKey)}
                                            />
                                        )}
                                    </div>

                                    <span className="hb-rack-item-label">{item.title}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Active Caption & CTA Sync Bar */}
                {focusedItem && (
                    <div className="hb-rack-caption-bar" aria-live="polite">
                        <div className="hb-rack-caption-meta">
                            {focusedItem.badge_text && (
                                <span className="hb-rack-badge">{focusedItem.badge_text}</span>
                            )}
                            <h3 className="hb-rack-caption-title">{focusedItem.title}</h3>
                            {focusedItem.subtitle && (
                                <p className="hb-rack-caption-subtitle">{focusedItem.subtitle}</p>
                            )}
                            {focusedItem.fit_note && (
                                <p className="hb-rack-caption-note">{focusedItem.fit_note}</p>
                            )}
                        </div>

                        <div className="hb-rack-caption-actions">
                            <button
                                type="button"
                                className="hb-rack-inspect-btn"
                                onClick={() => handleGarmentClick(focusedItem)}
                            >
                                {expandedItem?.id === focusedItem.id ? 'CLOSE INSPECTOR' : 'INSPECT GARMENT'}
                            </button>
                            <button
                                type="button"
                                className="hb-rack-cta-btn"
                                onClick={handleExploreCollection}
                            >
                                <span>{collection?.cta_label || 'EXPLORE THE COLLECTION'}</span>
                                <ArrowRight size={14} />
                            </button>
                        </div>
                    </div>
                )}

                {/* Click-to-Inspect Panel */}
                {expandedItem && (
                    <div className="hb-rack-inspector" role="region" aria-label={`Inspect ${expandedItem.title}`}>
                        <button
                            type="button"
                            className="hb-rack-inspector-close"
                            onClick={() => setExpandedItem(null)}
                            aria-label="Close garment inspector"
                        >
                            <X size={18} />
                        </button>

                        <div className="hb-rack-inspector-media">
                            <div className="hb-rack-inspector-stage">
                                {!inspectorImageUrl || brokenImages[inspectorKey] ? (
                                    <GarmentFallbackIllustration title={`${expandedItem.title} (${viewSide})`} />
                                ) : (
                                    <img
                                        src={inspectorImageUrl}
                                        alt={`${expandedItem.title} — ${viewSide} view`}
                                        className="hb-rack-inspector-img"
                                        onError={() => markImageBroken(inspectorKey)}
                                    />
                                )}
                            </div>

                            <div className="hb-rack-side-toggle" role="group" aria-label="Garment angle toggle">
                                <button
                                    type="button"
                                    className={`hb-rack-side-btn ${viewSide === 'front' ? 'is-selected' : ''}`}
                                    onClick={() => setViewSide('front')}
                                >
                                    FRONT VIEW
                                </button>
                                <button
                                    type="button"
                                    className={`hb-rack-side-btn ${viewSide === 'back' ? 'is-selected' : ''}`}
                                    onClick={() => setViewSide('back')}
                                >
                                    BACK VIEW
                                </button>
                            </div>
                        </div>

                        <div className="hb-rack-inspector-details">
                            {expandedItem.badge_text && (
                                <span className="hb-rack-badge">{expandedItem.badge_text}</span>
                            )}
                            <h3 className="hb-rack-inspector-title">{expandedItem.title}</h3>
                            {expandedItem.subtitle && (
                                <p className="hb-rack-inspector-subtitle">{expandedItem.subtitle}</p>
                            )}
                            {expandedItem.fit_note && (
                                <p className="hb-rack-inspector-note">{expandedItem.fit_note}</p>
                            )}

                            <div className="hb-rack-inspector-specs">
                                <span>· ZERO POLYESTER BLENDS</span>
                                <span>· NATURAL BUFFALO HORN</span>
                                <span>· HAND-STITCHED LAPELS</span>
                            </div>

                            {expandedItem.product_slug && (
                                <button
                                    type="button"
                                    className="hb-rack-product-btn"
                                    onClick={() => handleInspectProduct(expandedItem)}
                                >
                                    <span>VIEW GARMENT DETAILS</span>
                                    <ArrowRight size={14} />
                                </button>
                            )}
                        </div>
                    </div>
                )}

                {/* Optional Admin / Staff Editor Overlay */}
                {showEditorBar && (
                    <form
                        className="hb-rack-editor-bar"
                        onSubmit={(e) => {
                            e.preventDefault();
                        }}
                    >
                        <Sparkles size={15} />
                        <input
                            type="text"
                            value={editorPrompt}
                            onChange={(e) => setEditorPrompt(e.target.value)}
                            placeholder="Ask for changes..."
                            aria-label="Ask for changes"
                        />
                        <button type="submit">APPLY</button>
                    </form>
                )}
            </div>
        </section>
    );
}

export default HangingRack;
