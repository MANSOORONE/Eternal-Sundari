import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';

export default function Preloader({ onComplete }) {
  const preloaderRef = useRef(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const el = preloaderRef.current;
    if (!el) return;

    const timer = setTimeout(() => {
      if (el) el.style.pointerEvents = 'none';
      gsap.to(el, {
        opacity: 0,
        duration: 0.6,
        ease: 'power2.out',
        onComplete: () => {
          if (el) {
            el.style.display = 'none';
            el.style.pointerEvents = 'none';
          }
          if (onCompleteRef.current) onCompleteRef.current();
        }
      });
    }, 600);

    return () => clearTimeout(timer);
  }, []);

  return (
    <div ref={preloaderRef} className="preloader" id="preloader">
      <span className="preloader-mark">ES</span>
    </div>
  );
}
