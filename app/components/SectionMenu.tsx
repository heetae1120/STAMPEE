import { useId, useLayoutEffect, useRef, useState, type ReactNode, type KeyboardEvent, type MouseEvent } from 'react';
import { useLocation } from '../router';

// Inline disclosures keep desktop navigation in the normal tab order.
export function useSectionMenu() {
  const { full } = useLocation();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => setOpen(false), [full]);
  function close() {
    if (!open) return;
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      close();
      trigger.current?.scrollIntoView({ block: 'nearest' });
    }
  }
  function onClick(event: MouseEvent) {
    if ((event.target as Element).closest('a[href]')) close();
  }
  return { open, toggle: { ref: trigger, 'aria-expanded': open, onClick: () => setOpen(!open) }, onKeyDown, onClick };
}

export function SectionMenu({ label, current, className, children }: {
  label: string; current?: string; className: string; children: ReactNode;
}) {
  const id = useId();
  const menu = useSectionMenu();
  const nav = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = nav.current!;
    // Only scroll the sidebar itself. The router owns page scrolling.
    const reveal = () => {
      const link = el.querySelector<HTMLElement>('[aria-current="page"]');
      if (!link || el.scrollHeight <= el.clientHeight) return;
      const box = el.getBoundingClientRect(), item = link.getBoundingClientRect();
      if (item.top < box.top || item.bottom > box.bottom)
        el.scrollTop += item.top - box.top - (el.clientHeight - item.height) / 2;
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(el);
    reveal();
    return () => observer.disconnect();
  }, [current]);
  return <nav className={className} ref={nav} aria-label={label} onKeyDown={menu.onKeyDown}>
    <button type="button" className="ui-section-toggle" aria-controls={id} {...menu.toggle}>
      <strong>{current || label}</strong>
      <span>{menu.open ? '메뉴 닫기' : '전체 메뉴'}</span>
    </button>
    <div id={id} className="ui-section-links" data-open={menu.open} onClick={menu.onClick}>{children}</div>
  </nav>;
}
