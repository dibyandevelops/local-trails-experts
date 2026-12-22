'use client';

import { useEffect, useRef, type ReactNode } from 'react';

export function TrailScrollGrid({ children, resultsKey }: { children: ReactNode; resultsKey: string }) {
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || !('IntersectionObserver' in window) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        (entry.target as HTMLElement).dataset.reveal = 'visible';
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.08 });

    grid.querySelectorAll<HTMLElement>('[data-trail-scroll-item]').forEach((item) => {
      if (item.dataset.reveal === 'visible') return;
      if (item.getBoundingClientRect().top < window.innerHeight && !item.dataset.reveal) {
        item.dataset.reveal = 'visible';
        return;
      }
      item.dataset.reveal = 'pending';
      observer.observe(item);
    });

    return () => {
      observer.disconnect();
      grid.querySelectorAll<HTMLElement>('[data-reveal="pending"]').forEach((item) => {
        delete item.dataset.reveal;
      });
    };
  }, [resultsKey]);

  return <div ref={gridRef} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{children}</div>;
}
