import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';

export default function CustomCursor() {
  const dotRef = useRef(null);
  const ringRef = useRef(null);

  useEffect(() => {
    const isDesktop = window.matchMedia('(min-width: 901px)').matches;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!isDesktop || prefersReduced) return;

    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    let dotX = 0;
    let dotY = 0;
    let ringX = 0;
    let ringY = 0;
    let hasMoved = false;

    const onMouseMove = (e) => {
      dotX = e.clientX;
      dotY = e.clientY;
      if (!hasMoved) {
        hasMoved = true;
        ringX = dotX;
        ringY = dotY;
        gsap.set(dot, { x: dotX, y: dotY });
        gsap.set(ring, { x: ringX, y: ringY });
        dot.classList.add('visible');
        ring.classList.add('visible');
      }
    };

    const onMouseLeaveDoc = () => {
      dot.classList.remove('visible');
      ring.classList.remove('visible');
    };

    const onMouseEnterDoc = () => {
      if (hasMoved) {
        dot.classList.add('visible');
        ring.classList.add('visible');
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseleave', onMouseLeaveDoc);
    document.addEventListener('mouseenter', onMouseEnterDoc);

    const tickerCallback = () => {
      if (!hasMoved) return;
      ringX += (dotX - ringX) * 0.16;
      ringY += (dotY - ringY) * 0.16;
      gsap.set(dot, { x: dotX, y: dotY });
      gsap.set(ring, { x: ringX, y: ringY });
    };

    gsap.ticker.add(tickerCallback);

    const interactiveSelector = 'a, button, [data-tilt], .lookbook-item, .product-card, .luxury-card';

    // Event delegation keeps hover states working for React-rendered cards that
    // mount after this effect (e.g. Collection API results).
    const onMouseOver = (event) => {
      if (event.target.closest(interactiveSelector)) {
        ring.classList.add('hovered', 'glow');
      }
    };

    const onMouseOut = (event) => {
      const from = event.target.closest(interactiveSelector);
      const to = event.relatedTarget?.closest?.(interactiveSelector);
      if (from && from !== to) {
        ring.classList.remove('hovered', 'glow');
      }
    };

    document.addEventListener('mouseover', onMouseOver);
    document.addEventListener('mouseout', onMouseOut);

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeaveDoc);
      document.removeEventListener('mouseenter', onMouseEnterDoc);
      gsap.ticker.remove(tickerCallback);
      document.removeEventListener('mouseover', onMouseOver);
      document.removeEventListener('mouseout', onMouseOut);
    };
  }, []);

  return (
    <>
      <div ref={dotRef} className="cursor-dot" aria-hidden="true" />
      <div ref={ringRef} className="cursor-ring" aria-hidden="true" />
    </>
  );
}