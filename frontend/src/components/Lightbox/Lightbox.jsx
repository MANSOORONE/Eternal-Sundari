import React, { useEffect } from 'react';

export default function Lightbox({ isOpen, src, alt, onClose }) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    } else {
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className={`lightbox ${isOpen ? 'open' : ''}`}
      id="lightbox"
      onClick={(e) => {
        if (e.target.id === 'lightbox' || e.target.classList.contains('lightbox')) {
          onClose();
        }
      }}
    >
      <button
        className="lightbox-close"
        id="lightboxClose"
        aria-label="Close Lightbox"
        onClick={onClose}
      >
        &times;
      </button>
      <img src={src} alt={alt || 'Lookbook full view'} id="lightboxImg" />
    </div>
  );
}
