import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';

export default function CustomCursor() {
  const dotRef = useRef(null);
  const ringRef = useRef(null);

  useEffect(() => {
    const isDesktop = window.matchMedia('(min-width: 901px)').matches && window.matchMedia('(hover: hover)').matches;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!isDesktop || prefersReduced) return;

    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    let dotX = window.innerWidth / 2;
    let dotY = window.innerHeight / 2;
    let ringX = dotX;
    let ringY = dotY;

    const onMouseMove = (e) => {
      dotX = e.clientX;
      dotY = e.clientY;
    };

    window.addEventListener('mousemove', onMouseMove);

    const tickerCallback = () => {
      ringX += (dotX - ringX) * 0.16;
      ringY += (dotY - ringY) * 0.16;
      gsap.set(dot, { x: dotX, y: dotY });
      gsap.set(ring, { x: ringX, y: ringY });
    };

    gsap.ticker.add(tickerCallback);

    const handleMouseEnter = () => ring.classList.add('hovered', 'glow');
    const handleMouseLeave = () => ring.classList.remove('hovered', 'glow');

    const attachHoverListeners = () => {
      const interactives = document.querySelectorAll('a, button, [data-tilt], .lookbook-item, .product-card');
      interactives.forEach((el) => {
        el.addEventListener('mouseenter', handleMouseEnter);
        el.addEventListener('mouseleave', handleMouseLeave);
      });
      return interactives;
    };

    const interactives = attachHoverListeners();

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      gsap.ticker.remove(tickerCallback);
      interactives.forEach((el) => {
        el.removeEventListener('mouseenter', handleMouseEnter);
        el.removeEventListener('mouseleave', handleMouseLeave);
      });
    };
  }, []);

  return (
    <>
      <div ref={dotRef} className="cursor-dot" aria-hidden="true" />
      <div ref={ringRef} className="cursor-ring" aria-hidden="true" />
    </>
  );
}
