import { useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';

export interface UseTabSwipeOptions<T extends string> {
  tabs: readonly T[];
  activeId: T;
  onSelect: (id: T) => void;
  enabled?: boolean;
  /** Minimum horizontal drag distance in px to switch tabs. Defaults to 48. */
  threshold?: number;
}

const INTERACTIVE_BLOCK_SELECTOR =
  'button, a, input, textarea, select, option, [contenteditable="true"], [role="slider"], [data-no-tab-swipe]';

function findHorizontalScrollParent(
  target: EventTarget | null,
  boundary: EventTarget | null
): HTMLElement | null {
  if (!(target instanceof HTMLElement)) return null;
  let el: HTMLElement | null = target;
  while (el && el !== boundary) {
    if (el.scrollWidth > el.clientWidth + 4) {
      const style = window.getComputedStyle(el);
      if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
        return el;
      }
    }
    el = el.parentElement;
  }
  return null;
}

function isBlockedStartTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest(INTERACTIVE_BLOCK_SELECTOR));
}

export function useTabSwipe<T extends string>({
  tabs,
  activeId,
  onSelect,
  enabled = true,
  threshold = 48,
}: UseTabSwipeOptions<T>) {
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);

  const latestRef = useRef({ tabs, activeId, onSelect, enabled, threshold });
  latestRef.current = { tabs, activeId, onSelect, enabled, threshold };

  const gestureMetaRef = useRef<{
    blocked: boolean;
    scrollParent: HTMLElement | null;
  }>({ blocked: false, scrollParent: null });

  const bind = useDrag(
    ({
      first,
      active,
      last,
      canceled,
      axis,
      movement: [mx, my],
      velocity: [vx],
      event,
      currentTarget,
    }) => {
      const { tabs: curTabs, activeId: curId, onSelect: selectTab, enabled: isEnabled, threshold: minDist } =
        latestRef.current;

      if (!isEnabled || curTabs.length <= 1) {
        if (dragOffsetX !== 0) setDragOffsetX(0);
        if (isSwiping) setIsSwiping(false);
        return;
      }

      if (first) {
        const target = event?.target ?? null;
        gestureMetaRef.current = {
          blocked: isBlockedStartTarget(target),
          scrollParent: findHorizontalScrollParent(target, currentTarget),
        };
      }

      if (gestureMetaRef.current.blocked) {
        if (last || canceled) {
          setDragOffsetX(0);
          setIsSwiping(false);
        }
        return;
      }

      // If starting inside a horizontally scrollable child that still has scroll room
      // in the swipe direction, yield to native scrolling.
      const sp = gestureMetaRef.current.scrollParent;
      if (sp && Math.abs(mx) > 6) {
        const swipingLeft = mx < 0;
        const canScrollRight = sp.scrollLeft + sp.clientWidth < sp.scrollWidth - 2;
        const canScrollLeft = sp.scrollLeft > 2;
        if ((swipingLeft && canScrollRight) || (!swipingLeft && canScrollLeft)) {
          gestureMetaRef.current.blocked = true;
          setDragOffsetX(0);
          setIsSwiping(false);
          return;
        }
      }

      if (axis === 'y') {
        if (dragOffsetX !== 0) setDragOffsetX(0);
        if (isSwiping) setIsSwiping(false);
        return;
      }

      const activeIdx = curTabs.indexOf(curId);
      if (activeIdx < 0) return;

      const atLeftEdge = activeIdx === 0 && mx > 0;
      const atRightEdge = activeIdx === curTabs.length - 1 && mx < 0;

      if (active && axis === 'x') {
        const damped = (atLeftEdge || atRightEdge ? mx * 0.14 : mx * 0.28);
        const clamped = Math.max(-28, Math.min(28, damped));
        setIsSwiping(true);
        setDragOffsetX(clamped);
        return;
      }

      if (last || canceled) {
        setDragOffsetX(0);
        setIsSwiping(false);

        if (canceled || axis !== 'x') return;

        const absX = Math.abs(mx);
        const absY = Math.abs(my);
        const horizontalEnough = absX > absY * 1.15;
        const passedThreshold = absX >= minDist || (absX >= 24 && vx >= 0.35);

        if (horizontalEnough && passedThreshold) {
          if (mx < 0 && activeIdx < curTabs.length - 1) {
            selectTab(curTabs[activeIdx + 1]);
          } else if (mx > 0 && activeIdx > 0) {
            selectTab(curTabs[activeIdx - 1]);
          }
        }
      }
    },
    {
      // Ohne "filterTaps": Damit verwirft die Bibliothek jeden Klick, den sie nicht selbst als Fingertipp gesehen hat
      // (Maus am Touch-Laptop, Finger mit mehr als 3 Pixeln Wackeln). Die Schwelle reicht, um Tippen und Wischen zu trennen.
      axis: 'lock',
      threshold: 10,
      pointer: { touch: true },
    }
  );

  return {
    bind,
    dragOffsetX,
    isSwiping,
  };
}
