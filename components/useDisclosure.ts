"use client";

import { useEffect, useRef, useState } from "react";

/**
 * For a button that opens a form or a panel in its place. `hide()` closes it
 * and puts the keyboard focus back on the button, which React renders again,
 * so a keyboard user doesn't restart from the top of the page (WCAG 2.4.3).
 */
export function useDisclosure() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  useEffect(() => {
    if (!open && returnFocus.current) {
      returnFocus.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  return {
    open,
    triggerRef,
    show: () => setOpen(true),
    hide: () => {
      returnFocus.current = true;
      setOpen(false);
    },
  };
}
