const NOT_TYPED = ["checkbox", "radio", "range", "button", "submit", "reset", "file", "color"];

/** Whether an element takes typed text, so the browser's own paste and menu stay with it. */
export function isTyped(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return !NOT_TYPED.includes(target.type);
  return target.matches(
    "textarea, select, [contenteditable]:not([contenteditable=false]) *, [contenteditable]:not([contenteditable=false])",
  );
}
