import './HeroSection.css';
import heroVideo from '../../assets/hero-video.mp4';

function HeroSection() {
    return (
        <section className="hb-hero">
            <video
                className="hb-hero-video"
                src={heroVideo}
                autoPlay
                muted
                loop
                playsInline
                aria-hidden="true"
            />
            <div className="hb-hero-overlay" aria-hidden="true" />
            <div className="hb-hero-inner">
                <span className="hb-hero-badge">
                    AUTUMN / WINTER 2026 EDITORIAL · NO. 04
                </span>

                <h1>
                    TIMELESS STYLE.
                    <br />
                    <em>MODERN ELEGANCE.</em>
                </h1>

                <p className="hb-hero-desc">
                    Discover refined menswear designed for the art of dressing well.
                    Rooted in Savile Row tradition and tailored with Northern Italian
                    precision.
                </p>

                <div className="hb-hero-actions">
                    <a href="#new-arrivals" className="hb-btn-primary">
                        EXPLORE COLLECTION
                    </a>
                    <a href="#heritage" className="hb-btn-ghost">
                        DISCOVER OUR STORY
                    </a>
                </div>

                <div className="hb-hero-meta">
                    <span>HANDCRAFTED IN BIELLA &amp; SAVILE ROW</span>
                    <span>LAT 45.5665° N, LON 8.0558° E</span>
                </div>
            </div>
        </section>
    );
}

export default HeroSection;
