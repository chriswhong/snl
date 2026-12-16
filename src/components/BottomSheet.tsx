import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** True while a media query matches (updates live, e.g. on rotation). */
export function useMediaQuery(query: string) {
  const [match, setMatch] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const on = () => setMatch(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return match;
}

/**
 * Non-modal panel pinned to the bottom of the screen, for touch / small screens where a floating
 * popover doesn't fit. The page stays usable behind it: tapping another circle swaps the content.
 * Close with the card's own button, a downward swipe on the handle, or Escape.
 */
export default function BottomSheet({
  open,
  onClose,
  label,
  onHeight,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  /** Reports the sheet's height, so the page can keep the selected item above it. */
  onHeight?: (h: number) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);
  const [dy, setDy] = useState(0);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [open, onClose]);

  useEffect(() => {
    const el = ref.current;
    if (!open || !el || !onHeight) return onHeight?.(0);
    const ro = new ResizeObserver(() => onHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, onHeight]);

  if (!open) return null;
  // Portalled: a fixed element inside the blurred sticky bar would be positioned relative to the bar.
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      style={dy ? { transform: `translateY(${dy}px)` } : undefined}
      className={
        'fixed inset-x-0 bottom-0 z-50 flex max-h-[min(72vh,560px)] flex-col rounded-t-2xl border-t border-faint bg-panel ' +
        'shadow-[0_-12px_40px_rgba(0,0,0,.55)] animate-[sheet-up_220ms_ease-out] motion-reduce:animate-none ' +
        (drag.current ? '' : 'transition-transform duration-150')
      }
    >
      {/* Drag handle: swipe down to close. */}
      <div
        className="flex flex-none cursor-grab touch-none justify-center pt-2.5 pb-2"
        onPointerDown={(e) => {
          drag.current = { y: e.clientY, dy: 0 };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          drag.current.dy = Math.max(0, e.clientY - drag.current.y);
          setDy(drag.current.dy);
        }}
        onPointerUp={() => {
          const d = drag.current?.dy ?? 0;
          drag.current = null;
          setDy(0);
          if (d > 60) onClose();
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDy(0);
        }}
      >
        <span className="h-1 w-10 rounded-full bg-faint" />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(16px,env(safe-area-inset-bottom))]">{children}</div>
    </div>,
    document.body,
  );
}
