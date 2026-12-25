import { useEffect, useRef } from "react";
import type { OriginGroup } from "@/lib/origins";
import { openLayerOf, openOrigin, takeArrival, useViewer } from "@/store/viewer";

/** 366 Brings the row an address opened into view, again once its options have filled it. */
export function useArrival(id: string, isOpen: boolean, isFilled: boolean) {
  const item = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = item.current;
    // The side bar slides, and scrollIntoView would drag it sideways too.
    const body = row?.closest("#editBody");
    if (!isOpen || !row || !body || !takeArrival(id, isFilled)) return;
    body.scrollTop += row.getBoundingClientRect().top - body.getBoundingClientRect().top;
  }, [id, isOpen, isFilled]);
  return item;
}

/** 366 Unfolds the source that holds the address's layer, once per layer opened. */
export function useUnfoldedOrigin(groups: OriginGroup[] | null) {
  const open = useViewer(openLayerOf);
  const key = groups?.find((group) => group.layers.some((each) => each.id.toUpperCase() === open))?.origin.key;
  useEffect(() => {
    if (open && key) openOrigin(key);
  }, [open, key]);
}
