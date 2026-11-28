import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface SwipeableTabItem<T extends string = string> {
  id: T;
  label: string;
  badge?: React.ReactNode;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
}

interface SwipeableTabStripProps<T extends string> {
  tabs: SwipeableTabItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  ariaLabel: string;
  variant?: 'events' | 'alliance';
}

export function SwipeableTabStrip<T extends string>({
  tabs,
  activeId,
  onSelect,
  ariaLabel,
  variant = 'alliance',
}: SwipeableTabStripProps<T>) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });
  const suppressClickUntilRef = useRef<number>(0);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === activeId)
  );
  const canStepPrev = activeIndex > 0;
  const canStepNext = activeIndex < tabs.length - 1;

  const updateScrollEdges = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScroll - el.scrollLeft > 4);
  }, []);

  // Zentriere den aktiven Reiter beim Wechseln automatisch im Sichtfeld
  useEffect(() => {
    const el = scrollerRef.current;
    const btn = tabRefs.current[activeId];
    if (!el || !btn) return;
    const targetLeft = btn.offsetLeft - el.clientWidth / 2 + btn.clientWidth / 2;
    el.scrollTo({
      left: Math.max(0, Math.min(el.scrollWidth - el.clientWidth, targetLeft)),
      behavior: 'smooth',
    });
    const timer = window.setTimeout(updateScrollEdges, 220);
    return () => window.clearTimeout(timer);
  }, [activeId, tabs.length, updateScrollEdges]);

  useEffect(() => {
    updateScrollEdges();
    const el = scrollerRef.current;
    if (!el) return;
    const onScroll = () => updateScrollEdges();
    el.addEventListener('scroll', onScroll, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => updateScrollEdges());
      ro.observe(el);
    } else {
      window.addEventListener('resize', updateScrollEdges);
    }
    return () => {
      el.removeEventListener('scroll', onScroll);
      if (ro) ro.disconnect();
      else window.removeEventListener('resize', updateScrollEdges);
    };
  }, [tabs.length, updateScrollEdges]);

  const handleStep = (dir: -1 | 1) => {
    const nextIdx = activeIndex + dir;
    if (nextIdx >= 0 && nextIdx < tabs.length) {
      onSelect(tabs[nextIdx].id);
      return;
    }
    const el = scrollerRef.current;
    if (el) {
      el.scrollBy({ left: dir * Math.max(120, Math.round(el.clientWidth * 0.65)), behavior: 'smooth' });
    }
  };

  // Maus-/Stift-Wischen (Touch nutzt natives horizontales Wischen mit Schwung)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    const el = scrollerRef.current;
    if (!el) return;
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    const el = scrollerRef.current;
    if (!el) return;
    const dx = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true;
      setIsDragging(true);
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture error
      }
    }
    if (drag.moved) {
      el.scrollLeft = drag.startScrollLeft - dx;
      updateScrollEdges();
    }
  };

  const finishPointerDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    const wasMoved = drag.moved;
    dragStateRef.current = {
      active: false,
      pointerId: null,
      startX: 0,
      startScrollLeft: 0,
      moved: false,
    };
    setIsDragging(false);
    if (wasMoved) {
      suppressClickUntilRef.current = Date.now() + 180;
    }
    const el = scrollerRef.current;
    if (el) {
      try {
        if (el.hasPointerCapture(e.pointerId)) {
          el.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollerRef.current;
    if (!el) return;
    if (el.scrollWidth <= el.clientWidth + 2) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (delta !== 0) {
      el.scrollLeft += delta;
      updateScrollEdges();
    }
  };

  const handleTabClick = (id: T) => {
    if (Date.now() < suppressClickUntilRef.current) return;
    onSelect(id);
  };

  return (
    <div
      className={`swipe-tabs-shell is-${variant}${canScrollLeft ? ' has-left' : ''}${canScrollRight ? ' has-right' : ''}`}
    >
      <button
        type="button"
        className="swipe-tabs-nav-btn is-prev"
        aria-label="Vorheriger Reiter"
        title="Vorheriger Reiter"
        disabled={!canStepPrev && !canScrollLeft}
        onClick={() => handleStep(-1)}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m15 18-6-6 6-6" />
        </svg>
      </button>

      <div
        ref={scrollerRef}
        className={`swipe-tabs-track${isDragging ? ' is-dragging' : ''}`}
        role="tablist"
        aria-label={ariaLabel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerDrag}
        onPointerCancel={finishPointerDrag}
        onWheel={handleWheel}
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeId;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current[tab.id] = node;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={
                variant === 'events'
                  ? `events-tab-btn${isActive ? ' active' : ''}`
                  : `ali-tab${isActive ? ' active' : ''}`
              }
              onClick={() => handleTabClick(tab.id)}
            >
              {tab.leading}
              <span className={variant === 'events' ? 'events-tab-title' : undefined}>{tab.label}</span>
              {tab.trailing}
              {tab.badge}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        className="swipe-tabs-nav-btn is-next"
        aria-label="Nächster Reiter"
        title="Nächster Reiter"
        disabled={!canStepNext && !canScrollRight}
        onClick={() => handleStep(1)}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m9 18 6-6-6-6" />
        </svg>
      </button>
    </div>
  );
}
