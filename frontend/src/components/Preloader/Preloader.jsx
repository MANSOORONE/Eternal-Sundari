import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';

export default function Preloader({ onComplete }) {
  const preloaderRef = useRef(null);

  useEffect(() => {
    const el = preloaderRef.current;
    if (!el) return;

    const timer = setTimeout(() => {
      gsap.to(el, {
        opacity: 0,
        duration: 0.6,
        ease: 'power2.out',
        onComplete: () => {
          if (el) el.style.display = 'none';
          if (onComplete) onComplete();
        }
      });
    }, 600);

    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <div ref={preloaderRef} className="preloader" id="preloader">
      <span className="preloader-mark">ES</span>
    </div>
  );
}
