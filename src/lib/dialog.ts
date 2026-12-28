import { useEffect, useRef, type RefObject } from 'react';

/** Keyboard behaviour of an open dialog: it takes the focus, keeps Tab inside, closes on Escape and gives the focus back. */
export function useDialog(ref: RefObject<HTMLElement | null>, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      const box = ref.current;
      if (e.key !== 'Tab' || !box) return;
      const f = [...box.querySelectorAll<HTMLElement>('a[href], button, input, summary')];
      if (!f.length) { e.preventDefault(); return; }
      const first = f[0], last = f[f.length - 1], at = document.activeElement;
      // The dialog itself has the focus at first, and a click on its text can leave the focus nowhere.
      const lost = !at || at === box || !box.contains(at);
      if (e.shiftKey && (lost || at === first)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (lost || at === last)) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); prev?.focus(); };
  }, [ref]);
}
