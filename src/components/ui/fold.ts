import type { KeyboardEvent } from "react";

/** 340 Escape anywhere in an open fold shuts it and hands focus back to the button that opened it. */
export const foldsOnEscape = (isOpen: boolean, fold: () => void) => (event: KeyboardEvent<HTMLElement>) => {
  if (event.key !== "Escape" || !isOpen || event.defaultPrevented) return;
  event.preventDefault();
  fold();
  event.currentTarget.querySelector<HTMLElement>("[aria-expanded]")?.focus();
};
