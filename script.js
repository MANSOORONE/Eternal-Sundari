/* ==========================================================================
   ETERNALSUNDHARI — script.js
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isDesktop = window.matchMedia('(min-width: 901px)').matches && matchMedia('(hover: hover)').matches;

  /* ------------------------------------------------------------------ */
  /* PRELOADER                                                          */
  /* ------------------------------------------------------------------ */
  const preloader = document.getElementById('preloader');
  window.addEventListener('load', () => {
    gsap.to(preloader, {
      opacity: 0,
      duration: 0.6,
      delay: 0.2,
      ease: 'power2.out',
      onComplete: () => {
        preloader.style.display = 'none';
        runHeroIntro();
      }
    });
  });
  // Fallback in case 'load' is slow/blocked
  setTimeout(() => {
    if (preloader && preloader.style.display !== 'none') {
      preloader.style.display = 'none';
      runHeroIntro();
    }
  }, 2500);

  /* ------------------------------------------------------------------ */
  /* LENIS SMOOTH SCROLL + GSAP ScrollTrigger SYNC                      */
  /* ------------------------------------------------------------------ */
  gsap.registerPlugin(ScrollTrigger);

  let lenis;
  if (!prefersReduced && window.Lenis) {
    lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 1.2,
    });

    lenis.on('scroll', ScrollTrigger.update);

    gsap.ticker.add((time) => { lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);

    // In-page anchor links scroll via lenis
    document.querySelectorAll('a[href^="#"]').forEach((link) => {
      link.addEventListener('click', (e) => {
        const targetId = link.getAttribute('href');
        if (targetId.length > 1) {
          const target = document.querySelector(targetId);
          if (target) {
            e.preventDefault();
            lenis.scrollTo(target, { offset: -70, duration: 1.2 });
            closeMobileMenu();
          }
        }
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* HEADER: scrolled state                                             */
  /* ------------------------------------------------------------------ */
  const header = document.getElementById('siteHeader');
  ScrollTrigger.create({
    start: 'top -80',
    onUpdate: (self) => {
      header.classList.toggle('scrolled', self.scroll() > 80);
    }
  });

  /* ------------------------------------------------------------------ */
  /* NAV SCROLL-SPY — three-dot active indicator                        */
  /* ------------------------------------------------------------------ */
  const navLinks = document.querySelectorAll('.primary-nav a');
  const sectionIds = ['collections', 'story', 'lookbook', 'arrivals', 'contact'];

  function updateActiveNav() {
    const scrollMid = window.scrollY + window.innerHeight * 0.4;
    let active = sectionIds[0];
    sectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el && el.offsetTop <= scrollMid) active = id;
    });
    navLinks.forEach((a) => {
      a.classList.toggle('active', a.getAttribute('href') === '#' + active);
    });
  }

  window.addEventListener('scroll', updateActiveNav, { passive: true });
  updateActiveNav(); // set initial state

  /* ------------------------------------------------------------------ */
  /* ANNOUNCEMENT BAR                                                   */
  /* ------------------------------------------------------------------ */
  const announcementMessage = document.getElementById('announcementMessage');
  const announcements = [
    'Free shipping available',
    'Cash on delivery available',
    'Flat \u20b9150 off on pre-orders'
  ];
  let announcementIndex = 0;

  if (announcementMessage) {
    window.setInterval(() => {
      announcementMessage.classList.add('is-changing');

      window.setTimeout(() => {
        announcementIndex = (announcementIndex + 1) % announcements.length;
        announcementMessage.textContent = announcements[announcementIndex];
        announcementMessage.classList.remove('is-changing');
      }, 250);
    }, 5000);
  }

  /* ------------------------------------------------------------------ */
  /* MOBILE MENU                                                        */
  /* ------------------------------------------------------------------ */
  const menuToggle = document.getElementById('menuToggle');
  const mobileMenu = document.getElementById('mobileMenu');

  function closeMobileMenu() {
    menuToggle.classList.remove('open');
    mobileMenu.classList.remove('open');
    menuToggle.setAttribute('aria-expanded', 'false');
  }

  menuToggle.addEventListener('click', () => {
    const open = menuToggle.classList.toggle('open');
    mobileMenu.classList.toggle('open', open);
    menuToggle.setAttribute('aria-expanded', String(open));
  });

  mobileMenu.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeMobileMenu));

  /* ------------------------------------------------------------------ */
  /* HERO INTRO ANIMATION (single orchestrated sequence)                */
  /* ------------------------------------------------------------------ */
  function runHeroIntro() {
    if (prefersReduced) {
      gsap.set(['.hero-label', '.hero-sub', '.hero-actions'], { opacity: 1 });
      gsap.set('.hero-heading .line span', { y: 0 });
      return;
    }

    // Wrap each line's text in a span for reveal (if not already)
    document.querySelectorAll('.hero-heading .line').forEach((line) => {
      if (!line.querySelector('span')) {
        line.innerHTML = `<span>${line.textContent}</span>`;
      }
    });

    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

    tl.set('.hero-heading .line span', { yPercent: 110 })
      .to('.hero-video', { scale: 1.08, duration: 2.4, ease: 'power1.out' }, 0)
      .to('.hero-label', { opacity: 1, duration: 0.8 }, 0.1)
      .to('.hero-heading .line span', {
        yPercent: 0,
        duration: 1.1,
        stagger: 0.12,
      }, 0.15)
      .to('.hero-sub', { opacity: 1, duration: 0.9 }, 0.7)
      .to('.hero-actions', { opacity: 1, duration: 0.9 }, 0.85);
  }

  /* ------------------------------------------------------------------ */
  /* SECTION REVEALS (fade up / blur reveal on scroll)                  */
  /* ------------------------------------------------------------------ */
  if (!prefersReduced) {
    gsap.utils.toArray('.section-head').forEach((el) => {
      gsap.from(el, {
        y: 36,
        opacity: 0,
        duration: 1,
        ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 82%' }
      });
    });

    // Collection cards
    gsap.from('.collection-card', {
      y: 50,
      opacity: 0,
      duration: 0.9,
      ease: 'power3.out',
      stagger: 0.12,
      scrollTrigger: { trigger: '.collections-grid', start: 'top 80%' }
    });

    // Story
    gsap.from('.story-media', {
      x: -40, opacity: 0, duration: 1, ease: 'power3.out',
      scrollTrigger: { trigger: '.story-grid', start: 'top 78%' }
    });
    gsap.from('.story-copy > *', {
      y: 26, opacity: 0, duration: 0.9, stagger: 0.1, ease: 'power3.out',
      scrollTrigger: { trigger: '.story-grid', start: 'top 78%' }
    });

    // Lookbook stagger scale-in
    gsap.from('.lookbook-item', {
      scale: 0.88,
      opacity: 0,
      duration: 0.9,
      ease: 'power3.out',
      stagger: { each: 0.08, grid: 'auto', from: 'start' },
      scrollTrigger: { trigger: '.lookbook-grid', start: 'top 78%' }
    });

    // Product cards
    gsap.from('.product-card', {
      y: 40, opacity: 0, duration: 0.85, stagger: 0.1, ease: 'power3.out',
      scrollTrigger: { trigger: '.arrivals-grid', start: 'top 80%' }
    });

    // Instagram grid
    gsap.from('.insta-item', {
      opacity: 0, scale: 0.9, duration: 0.7, stagger: 0.05, ease: 'power2.out',
      scrollTrigger: { trigger: '.instagram-grid', start: 'top 85%' }
    });

    // Newsletter card float-in
    gsap.from('.newsletter-card', {
      y: 40, opacity: 0, duration: 1, ease: 'power3.out',
      scrollTrigger: { trigger: '.newsletter-card', start: 'top 85%' }
    });

    // Footer
    gsap.from('.footer-top > *', {
      y: 24, opacity: 0, duration: 0.9, stagger: 0.15, ease: 'power3.out',
      scrollTrigger: { trigger: '.footer-top', start: 'top 90%' }
    });

    /* Parallax on story image */
    gsap.to('[data-parallax]', {
      yPercent: -12,
      ease: 'none',
      scrollTrigger: {
        trigger: '.story',
        start: 'top bottom',
        end: 'bottom top',
        scrub: true
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* MAGNETIC BUTTONS                                                    */
  /* ------------------------------------------------------------------ */
  if (isDesktop && !prefersReduced) {
    document.querySelectorAll('.magnetic').forEach((btn) => {
      btn.addEventListener('mousemove', (e) => {
        const rect = btn.getBoundingClientRect();
        const relX = e.clientX - rect.left - rect.width / 2;
        const relY = e.clientY - rect.top - rect.height / 2;
        gsap.to(btn, { x: relX * 0.35, y: relY * 0.5, duration: 0.4, ease: 'power2.out' });
      });
      btn.addEventListener('mouseleave', () => {
        gsap.to(btn, { x: 0, y: 0, duration: 0.6, ease: 'elastic.out(1, 0.4)' });
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* TILT HOVER ON COLLECTION CARDS                                      */
  /* ------------------------------------------------------------------ */
  if (isDesktop && !prefersReduced) {
    document.querySelectorAll('[data-tilt]').forEach((card) => {
      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;
        gsap.to(card, {
          rotateY: px * 8,
          rotateX: -py * 8,
          duration: 0.5,
          ease: 'power2.out',
          transformPerspective: 900,
        });
      });
      card.addEventListener('mouseleave', () => {
        gsap.to(card, { rotateY: 0, rotateX: 0, duration: 0.6, ease: 'power3.out' });
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* CUSTOM CURSOR                                                       */
  /* ------------------------------------------------------------------ */
  if (isDesktop && !prefersReduced) {
    const dot = document.querySelector('.cursor-dot');
    const ring = document.querySelector('.cursor-ring');
    let dotX = 0, dotY = 0, ringX = 0, ringY = 0;

    window.addEventListener('mousemove', (e) => {
      dotX = e.clientX; dotY = e.clientY;
    });

    gsap.ticker.add(() => {
      ringX += (dotX - ringX) * 0.16;
      ringY += (dotY - ringY) * 0.16;
      gsap.set(dot, { x: dotX, y: dotY });
      gsap.set(ring, { x: ringX, y: ringY });
    });

    document.querySelectorAll('a, button, [data-tilt], .lookbook-item').forEach((el) => {
      el.addEventListener('mouseenter', () => ring.classList.add('hovered', 'glow'));
      el.addEventListener('mouseleave', () => ring.classList.remove('hovered', 'glow'));
    });
  }

  /* ------------------------------------------------------------------ */
  /* LIGHTBOX (Lookbook)                                                 */
  /* ------------------------------------------------------------------ */
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxClose = document.getElementById('lightboxClose');

  document.querySelectorAll('[data-lightbox]').forEach((fig) => {
    fig.addEventListener('click', () => {
      const src = fig.querySelector('img').getAttribute('src');
      const alt = fig.querySelector('img').getAttribute('alt');
      lightboxImg.setAttribute('src', src);
      lightboxImg.setAttribute('alt', alt);
      lightbox.classList.add('open');
      document.body.style.overflow = 'hidden';
      if (lenis) lenis.stop();
    });
  });

  function closeLightbox() {
    lightbox.classList.remove('open');
    document.body.style.overflow = '';
    if (lenis) lenis.start();
  }
  lightboxClose.addEventListener('click', closeLightbox);
  lightbox.addEventListener('click', (e) => { if (e.target === lightbox) closeLightbox(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLightbox(); });

  /* ------------------------------------------------------------------ */
  /* TESTIMONIAL SWIPER                                                  */
  /* ------------------------------------------------------------------ */
  if (window.Swiper) {
    new Swiper('.testimonial-swiper', {
      loop: true,
      autoplay: { delay: 5000, disableOnInteraction: false },
      speed: 700,
      spaceBetween: 28,
      slidesPerView: 1,
      pagination: { el: '.swiper-pagination', clickable: true },
      breakpoints: {
        800: { slidesPerView: 2 },
        1200: { slidesPerView: 2 }
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* NEWSLETTER FORM (static site — client-side only)                   */
  /* ------------------------------------------------------------------ */
  const newsletterForm = document.getElementById('newsletterForm');
  const newsletterNote = document.getElementById('newsletterNote');

  newsletterForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = newsletterForm.querySelector('input[type="email"]').value;
    if (email) {
      newsletterNote.textContent = `You're in — welcome to the Eternal Circle, ${email.split('@')[0]}.`;
      newsletterForm.reset();
    }
  });

  /* ------------------------------------------------------------------ */
  /* QUICK VIEW (placeholder interaction for product cards)             */
  /* ------------------------------------------------------------------ */
  document.querySelectorAll('.quick-view').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const card = btn.closest('.product-card');
      const name = card.querySelector('h3').textContent;
      btn.textContent = 'Added to View';
      setTimeout(() => { btn.textContent = 'Quick View'; }, 1800);
      console.log(`Quick view requested: ${name}`);
    });
  });

  /* ------------------------------------------------------------------ */
  /* RESIZE: refresh ScrollTrigger                                      */
  /* ------------------------------------------------------------------ */
  window.addEventListener('resize', () => {
    ScrollTrigger.refresh();
  });

});
