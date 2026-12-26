import { useState } from "react";
import { useViewer } from "@/store/viewer";

/** The value the page last sent, over the listing's, until the phone has answered all that was sent. */
export function useSentCard<T>(listed: T, place: Record<string, string>): [T, (sent: T) => void] {
  const { waiting, round } = useViewer((state) => state.layoutAsks);
  const at = JSON.stringify(place);
  const listing = JSON.stringify(listed);
  const [last, setLast] = useState<{ at: string; listing: string; round: number; value: T } | null>(null);
  // 375 The listing after the first of two quick changes lacks the second, still on its way.
  const isAwaited = waiting > 0 && last?.round === round;
  const held = last?.at === at && (isAwaited || last.listing === listing) ? last.value : listed;
  return [held, (value) => setLast({ at, listing, round, value })];
}
