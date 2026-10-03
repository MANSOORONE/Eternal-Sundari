import React, { useState, useEffect } from 'react';

const ANNOUNCEMENTS = [
  'Free shipping available',
  'Cash on delivery available',
  'Flat \u20b9150 off on pre-orders'
];

export default function AnnouncementBar() {
  const [index, setIndex] = useState(0);
  const [isChanging, setIsChanging] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setIsChanging(true);
      setTimeout(() => {
        setIndex((prev) => (prev + 1) % ANNOUNCEMENTS.length);
        setIsChanging(false);
      }, 250);
    }, 5000);

    return () => clearInterval(timer);
  }, []);

  return (
    <div className="announcement-bar" aria-label="Store announcements">
      <p
        className={`announcement-message ${isChanging ? 'is-changing' : ''}`}
        id="announcementMessage"
        aria-live="polite"
      >
        {ANNOUNCEMENTS[index]}
      </p>
    </div>
  );
}
