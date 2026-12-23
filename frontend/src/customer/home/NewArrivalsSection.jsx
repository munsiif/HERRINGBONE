import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { getStoreProducts } from '../../api/catalogService';
import ProductCard from '../components/ProductCard';
import { newArrivals as mockNewArrivals } from '../data/homeMockData';

function NewArrivalsSection() {
    const [products, setProducts] = useState([]);
    const [totalCount, setTotalCount] = useState(0);

    useEffect(() => {
        getStoreProducts({ sort: 'newest', page_size: 4 })
            .then((data) => {
                if (data?.results?.length > 0) {
                    setProducts(data.results.slice(0, 4));
                    setTotalCount(data.count || data.results.length);
                }
            })
            .catch(() => {});
    }, []);

    const items = products.length > 0 ? products : mockNewArrivals;

    return (
        <section id="new-arrivals" className="hb-section hb-sand-bg">
            <div className="hb-section-header-row">
                <div>
                    <span className="hb-eyebrow">SEASONAL RELEASES</span>
                    <h2>NEW ARRIVALS</h2>
                    <p>Discover the latest additions to our permanent collection.</p>
                </div>
                <Link to="/shop?sort=newest" className="hb-view-all">
                    VIEW ALL {totalCount > 0 ? `(${totalCount})` : ''} <ArrowUpRight size={14} />
                </Link>
            </div>

            <div className="hb-product-grid">
                {items.map((product) => (
                    <ProductCard key={product.id} product={product} />
                ))}
            </div>
        </section>
    );
}

export default NewArrivalsSection;
