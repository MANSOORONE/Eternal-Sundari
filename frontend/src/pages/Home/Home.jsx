import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';

import AnnouncementBar from '../../components/AnnouncementBar/AnnouncementBar';
import ProductCard from '../../components/ProductCard/ProductCard';
import Lightbox from '../../components/Lightbox/Lightbox';
import { getProducts } from '../../services/api';

gsap.registerPlugin(ScrollTrigger);

export default function Home() {
  const [products, setProducts] = useState([]);
  const [counts, setCounts] = useState({ sarees: 1, kurtis: 1, 'western-wear': 1 });
  const [lightboxData, setLightboxData] = useState({ isOpen: false, src: '', alt: '' });
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterNote, setNewsletterNote] = useState('');

  const heroHeadingRef = useRef(null);
  const homeRef = useRef(null);

  useEffect(() => {
    getProducts().then((data) => {
      setProducts(data);
      const catMap = {};
      data.forEach((p) => {
        const cat = p.category?.toLowerCase();
        if (cat) catMap[cat] = (catMap[cat] || 0) + 1;
      });
      setCounts((prev) => ({ ...prev, ...catMap }));
    });
  }, []);

  // GSAP Animations & Parallax
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isDesktop = window.matchMedia('(min-width: 901px)').matches;

    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      // 1. Hero Reveal
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
      tl.set('.hero-heading .line', { overflow: 'hidden' })
        .fromTo('.hero-heading .line', { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, stagger: 0.15 }, 0.1)
        .fromTo('.hero-sub', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.9 }, 0.5)
        .fromTo('.hero-actions', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.9 }, 0.7);

      // 2. Section Headings Reveal
      gsap.utils.toArray('.section-head').forEach((el) => {
        gsap.from(el, {
          y: 36,
          opacity: 0,
          duration: 1,
          ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 82%' }
        });
      });

      // 3. Collection Cards
      gsap.from('.collection-card', {
        y: 50,
        opacity: 0,
        duration: 0.9,
        ease: 'power3.out',
        stagger: 0.12,
        scrollTrigger: { trigger: '.collections-grid', start: 'top 80%' }
      });

      // 4. Story
      gsap.from('.story-media', {
        x: -40,
        opacity: 0,
        duration: 1,
        ease: 'power3.out',
        scrollTrigger: { trigger: '.story-grid', start: 'top 78%' }
      });
      gsap.from('.story-copy > *', {
        y: 26,
        opacity: 0,
        duration: 0.9,
        stagger: 0.1,
        ease: 'power3.out',
        scrollTrigger: { trigger: '.story-grid', start: 'top 78%' }
      });

      // 5. Lookbook
      gsap.from('.lookbook-item', {
        scale: 0.9,
        opacity: 0,
        duration: 0.9,
        ease: 'power3.out',
        stagger: { each: 0.08, grid: 'auto', from: 'start' },
        scrollTrigger: { trigger: '.lookbook-grid', start: 'top 78%' }
      });

      // 6. Product Cards
      gsap.from('.product-card', {
        y: 40,
        opacity: 0,
        duration: 0.85,
        stagger: 0.1,
        ease: 'power3.out',
        scrollTrigger: { trigger: '.arrivals-grid', start: 'top 80%' }
      });

      // 7. Parallax Story Media
      gsap.to('[data-parallax]', {
        yPercent: -10,
        ease: 'none',
        scrollTrigger: {
          trigger: '.story',
          start: 'top bottom',
          end: 'bottom top',
          scrub: true
        }
      });
    }, homeRef);

    // 3D Tilt on Collection Cards
    if (isDesktop && !prefersReduced) {
      const cards = document.querySelectorAll('[data-tilt]');
      const handleMouseMove = (e) => {
        const card = e.currentTarget;
        const rect = card.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;
        gsap.to(card, {
          rotateY: px * 8,
          rotateX: -py * 8,
          duration: 0.5,
          ease: 'power2.out',
          transformPerspective: 900
        });
      };
      const handleMouseLeave = (e) => {
        const card = e.currentTarget;
        gsap.to(card, { rotateY: 0, rotateX: 0, duration: 0.6, ease: 'power3.out' });
      };

      cards.forEach((c) => {
        c.addEventListener('mousemove', handleMouseMove);
        c.addEventListener('mouseleave', handleMouseLeave);
      });

      return () => {
        ctx.revert();
        cards.forEach((c) => {
          c.removeEventListener('mousemove', handleMouseMove);
          c.removeEventListener('mouseleave', handleMouseLeave);
        });
      };
    }

    return () => ctx.revert();
  }, []);

  const handleNewsletterSubmit = (e) => {
    e.preventDefault();
    if (newsletterEmail) {
      setNewsletterNote(`You're in — welcome to the Eternal Circle, ${newsletterEmail.split('@')[0]}.`);
      setNewsletterEmail('');
    }
  };

  const openLightbox = (src, alt) => {
    setLightboxData({ isOpen: true, src, alt });
  };

  return (
    <div ref={homeRef} id="smooth-wrapper">
      <div id="smooth-content">
        {/* SECTION 1 — HERO */}
        <section className="hero" id="hero">
          <video
            className="hero-video"
            autoPlay
            muted
            loop
            playsInline
            poster="/assets/hero-bg.png"
          >
            <source
              src="https://cdn.coverr.co/videos/coverr-a-woman-walking-in-slow-motion-2631/1080p.mp4"
              type="video/mp4"
            />
          </video>

          <div className="hero-content">
            <h1 className="hero-heading" ref={heroHeadingRef}>
              <span className="line">Where Elegance</span>
              <span className="line">Meets Eternity</span>
            </h1>
            <p className="hero-sub">Timeless fashion crafted for the modern woman.</p>

            <div className="hero-actions">
              <Link to="/collections" className="btn btn-primary magnetic">
                Shop Collection
              </Link>
              <a href="#lookbook" className="btn btn-primary magnetic">
                Explore Lookbook
              </a>
            </div>
          </div>
        </section>

        {/* ANNOUNCEMENT BAR */}
        <AnnouncementBar />

        {/* SECTION 2 — FEATURED COLLECTIONS */}
        <section className="collections" id="collections">
          <div className="section-head container">
            <h2 className="section-heading">Featured Collections</h2>
            <p className="section-sub">
              Four expressions of the EternalSundari woman — chosen for every mood, every occasion.
            </p>
          </div>

          <div className="collections-grid container">
            <article className="collection-card" data-tilt>
              <Link to="/collections?category=sarees" className="collection-media">
                <img src="/assets/traditional.jpg" alt="Sarees collection" loading="lazy" />
              </Link>
              <div className="collection-info">
                <h3>Sarees</h3>
                <p className="collection-count">
                  <span>{counts['sarees'] || 1} Curated Piece{counts['sarees'] === 1 ? '' : 's'}</span>
                </p>
                <Link to="/collections?category=sarees" className="text-link">
                  View Collection
                </Link>
              </div>
            </article>

            <article className="collection-card" data-tilt>
              <Link to="/collections?category=kurtis" className="collection-media">
                <img src="/assets/casual.jpg" alt="Kurtis collection" loading="lazy" />
              </Link>
              <div className="collection-info">
                <h3>Kurtis</h3>
                <p className="collection-count">
                  <span>{counts['kurtis'] || 1} Curated Piece{counts['kurtis'] === 1 ? '' : 's'}</span>
                </p>
                <Link to="/collections?category=kurtis" className="text-link">
                  View Collection
                </Link>
              </div>
            </article>

            <article className="collection-card" data-tilt>
              <Link to="/collections?category=western-wear" className="collection-media">
                <img src="/assets/premium.jpg" alt="Western Wear collection" loading="lazy" />
              </Link>
              <div className="collection-info">
                <h3>Western Wear</h3>
                <p className="collection-count">
                  <span>{counts['western wear'] || counts['western-wear'] || 1} Curated Piece</span>
                </p>
                <Link to="/collections?category=western-wear" className="text-link">
                  View Collection
                </Link>
              </div>
            </article>
          </div>
        </section>

        {/* SECTION 3 — BRAND STORY */}
        <section className="story" id="story">
          <div className="story-grid container">
            <div className="story-media">
              <img
                src="/assets/story-founder.png"
                alt="EternalSundari founder in traditional saree"
                loading="lazy"
                data-parallax="true"
              />
            </div>
            <div className="story-copy">
              <h2 className="section-heading">The Story Behind EternalSundari</h2>
              <p>
                EternalSundari began with a simple belief: that elegance shouldn't fade with the
                seasons. What started as a small atelier has grown into a house devoted to timeless
                silhouettes, considered fabrics, and clothing that moves with the women who wear it.
              </p>
              <p>
                Every piece we make is built to outlast trend cycles — designed for the woman who
                values grace over noise, and confidence over comparison. This is fashion as a quiet
                form of self-respect, made to be worn for years, not seasons.
              </p>
              <a href="#story" className="text-link">Read Our Full Story</a>
            </div>
          </div>
        </section>

        {/* SECTION 4 — LOOKBOOK */}
        <section className="lookbook" id="lookbook">
          <div className="section-head container">
            <h2 className="section-heading">Luxury Lookbook</h2>
            <p className="section-sub">A visual journal of the collection, styled for real life.</p>
          </div>

          <div className="lookbook-grid container" id="lookbookGrid">
            <figure
              className="lookbook-item span-tall"
              onClick={() => openLightbox('/assets/luxury-book/casual-wear-01.png', 'Lookbook look 1')}
            >
              <img src="/assets/luxury-book/casual-wear-01.png" alt="Lookbook look 1" loading="lazy" />
            </figure>
            <figure
              className="lookbook-item"
              onClick={() => openLightbox('/assets/luxury-book/saree-01.jpg', 'Lookbook look 2')}
            >
              <img src="/assets/luxury-book/saree-01.jpg" alt="Lookbook look 2" loading="lazy" />
            </figure>
            <figure
              className="lookbook-item span-wide"
              onClick={() => openLightbox('/assets/luxury-book/default-image-01.jpg', 'Lookbook look 3')}
            >
              <img src="/assets/luxury-book/default-image-01.jpg" alt="Lookbook look 3" loading="lazy" />
            </figure>
            <figure
              className="lookbook-item"
              onClick={() => openLightbox('/assets/luxury-book/traditional-wear-01.jpg', 'Lookbook look 4')}
            >
              <img src="/assets/luxury-book/traditional-wear-01.jpg" alt="Lookbook look 4" loading="lazy" />
            </figure>
            <figure
              className="lookbook-item span-tall"
              onClick={() => openLightbox('/assets/luxury-book/casual-wear-02.png', 'Lookbook look 5')}
            >
              <img src="/assets/luxury-book/casual-wear-02.png" alt="Lookbook look 5" loading="lazy" />
            </figure>
            <figure
              className="lookbook-item"
              onClick={() => openLightbox('/assets/luxury-book/casual-wear-03.png', 'Lookbook look 6')}
            >
              <img src="/assets/luxury-book/casual-wear-03.png" alt="Lookbook look 6" loading="lazy" />
            </figure>
            <figure
              className="lookbook-item span-wide"
              onClick={() => openLightbox('/assets/luxury-book/collection-01.png', 'Lookbook look 7')}
            >
              <img src="/assets/luxury-book/collection-01.png" alt="Lookbook look 7" loading="lazy" />
            </figure>
            <figure
              className="lookbook-item"
              onClick={() => openLightbox('/assets/luxury-book/traditional-wear-02.jpg', 'Lookbook look 8')}
            >
              <img src="/assets/luxury-book/traditional-wear-02.jpg" alt="Lookbook look 8" loading="lazy" />
            </figure>
          </div>

          <Lightbox
            isOpen={lightboxData.isOpen}
            src={lightboxData.src}
            alt={lightboxData.alt}
            onClose={() => setLightboxData({ isOpen: false, src: '', alt: '' })}
          />
        </section>

        {/* SECTION 5 — NEW ARRIVALS */}
        <section className="arrivals" id="arrivals">
          <div className="section-head container">
            <h2 className="section-heading">New Arrivals</h2>
            <p className="section-sub">Fresh from the atelier — this week's edit.</p>
          </div>

          <div className="arrivals-grid container">
            {products.length > 0 ? (
              products.map((p) => <ProductCard key={p.id} product={p} />)
            ) : (
              <p>Loading curated pieces...</p>
            )}
            <article className="product-card">
              <div className="product-media">
                <Link to="/collections">
                  <img src="/assets/luxury-book/saree-02.png" alt="Eterna Heritage Weaves" loading="lazy" />
                </Link>
                <Link to="/collections" className="quick-view">
                  View All
                </Link>
              </div>
              <div className="product-info">
                <h3>
                  <Link to="/collections">Eterna Heritage Weaves</Link>
                </h3>
                <p className="price">Explore Collection</p>
              </div>
            </article>
          </div>
        </section>

        {/* SECTION 6 — TESTIMONIALS */}
        <section className="testimonials">
          <div className="section-head container">
            <h2 className="section-heading">What Our Women Say</h2>
          </div>

          <div className="container">
            <Swiper
              modules={[Autoplay, Pagination]}
              loop={true}
              autoplay={{ delay: 5000, disableOnInteraction: false }}
              speed={700}
              spaceBetween={28}
              slidesPerView={1}
              pagination={{ clickable: true }}
              breakpoints={{
                800: { slidesPerView: 2 },
                1200: { slidesPerView: 2 }
              }}
              className="testimonial-swiper"
            >
              <SwiperSlide>
                <div className="testimonial-card">
                  <p className="quote">
                    "Every piece feels considered. I've had my Amara gown for two years and it
                    still turns heads exactly the way it did the first time I wore it."
                  </p>
                  <div className="testimonial-meta">
                    <span className="name">Priya Nair</span>
                    <span className="location">Hyderabad, India</span>
                  </div>
                </div>
              </SwiperSlide>

              <SwiperSlide>
                <div className="testimonial-card">
                  <p className="quote">
                    "The tailoring is unlike anything I've bought locally. It's rare to find a
                    brand this consistent between what you see online and what arrives."
                  </p>
                  <div className="testimonial-meta">
                    <span className="name">Ananya Rao</span>
                    <span className="location">Bengaluru, India</span>
                  </div>
                </div>
              </SwiperSlide>

              <SwiperSlide>
                <div className="testimonial-card">
                  <p className="quote">
                    "EternalSundari is my go-to for anything formal now. The Eterna Saree got more
                    compliments at my sister's wedding than the bride's outfit, almost."
                  </p>
                  <div className="testimonial-meta">
                    <span className="name">Meera Iyer</span>
                    <span className="location">Chennai, India</span>
                  </div>
                </div>
              </SwiperSlide>

              <SwiperSlide>
                <div className="testimonial-card">
                  <p className="quote">
                    "Soft fabrics, sharp fit, and packaging that already feels like a gift. This
                    brand understands what luxury actually means."
                  </p>
                  <div className="testimonial-meta">
                    <span className="name">Kavya Reddy</span>
                    <span className="location">Mumbai, India</span>
                  </div>
                </div>
              </SwiperSlide>
            </Swiper>
          </div>
        </section>

        {/* SECTION 7 — INSTAGRAM */}
        <section className="instagram">
          <div className="section-head container">
            <h2 className="section-heading">Follow Our Journey</h2>
            <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" className="text-link">
              @EternalSundari
            </a>
          </div>

          <div className="instagram-grid">
            <div className="insta-item">
              <img
                src="https://images.unsplash.com/photo-1445205170230-053b83016050?w=500&q=80"
                alt="Instagram post"
                loading="lazy"
              />
            </div>
            <div className="insta-item">
              <img
                src="https://images.unsplash.com/photo-1552374196-1ab2a1c593e8?w=500&q=80"
                alt="Instagram post"
                loading="lazy"
              />
            </div>
            <div className="insta-item">
              <img
                src="https://images.unsplash.com/photo-1490481651871-ab68de25d43d?w=500&q=80"
                alt="Instagram post"
                loading="lazy"
              />
            </div>
            <div className="insta-item">
              <img
                src="https://images.unsplash.com/photo-1469334031218-e382a71b716b?w=500&q=80"
                alt="Instagram post"
                loading="lazy"
              />
            </div>
            <div className="insta-item">
              <img
                src="https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?w=500&q=80"
                alt="Instagram post"
                loading="lazy"
              />
            </div>
            <div className="insta-item">
              <img
                src="https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?w=500&q=80"
                alt="Instagram post"
                loading="lazy"
              />
            </div>
          </div>
        </section>

        {/* SECTION 8 — NEWSLETTER */}
        <section className="newsletter">
          <div className="newsletter-card container">
            <h2 className="section-heading">Join the Eternal Circle</h2>
            <p>
              Early access to new collections, private previews, and stories from the atelier —
              straight to your inbox.
            </p>
            <form className="newsletter-form" id="newsletterForm" onSubmit={handleNewsletterSubmit}>
              <input
                type="email"
                placeholder="Email Address"
                required
                aria-label="Email Address"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
              />
              <button type="submit" className="btn btn-primary magnetic">
                Subscribe
              </button>
            </form>
            {newsletterNote && (
              <p className="newsletter-note" id="newsletterNote" aria-live="polite">
                {newsletterNote}
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
