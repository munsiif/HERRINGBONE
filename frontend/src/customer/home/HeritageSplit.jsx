import { ArrowRight } from 'lucide-react';
import heritageImg from '../../assets/heritage-split.jpg';

function HeritageSplit() {
    return (
        <section id="heritage" className="hb-section hb-heritage-section">
            <div className="hb-heritage-grid">
                <div className="hb-heritage-media">
                    <img
                        src={heritageImg}
                        alt="Herringbone Heritage"
                        loading="lazy"
                    />
                    <div className="hb-heritage-caption">
                        <span>MILANO ARCHIVE · BIELLA WEAVERS ATELIER</span>
                        <span>EST. 1984</span>
                    </div>
                </div>

                <div className="hb-heritage-content">
                    <span className="hb-eyebrow">OUR BESPOKE HERITAGE</span>
                    <h2>
                        BEYOND TRENDS.
                        <br />
                        <em>BEYOND SEASONS.</em>
                    </h2>

                    <p>
                        True style is never temporary. Discover timeless pieces crafted to become
                        part of your everyday wardrobe. Built upon generations of Italian weaving
                        ateliers and Savile Row architectural precision.
                    </p>
                    <p>
                        Every shoulder is hand-set, every buttonhole hand-stitched with silk thread
                        from Como. We reject disposable fashion in pursuit of clothing that retains
                        its dignity year after year.
                    </p>

                    <div className="hb-heritage-stats">
                        <div className="hb-stat-box">
                            <strong>100%</strong>
                            <span>NATURAL FIBERS EXCLUSIVELY</span>
                        </div>
                        <div className="hb-stat-box">
                            <strong>38 hrs</strong>
                            <span>HANDWORK PER SUIT JACKET</span>
                        </div>
                    </div>

                    <a href="#pillars" className="hb-btn-navy">
                        OUR PHILOSOPHY <ArrowRight size={14} />
                    </a>
                </div>
            </div>
        </section>
    );
}

export default HeritageSplit;
