import { useState } from "react";

/** The value the page last sent, over the listing's, until the phone's listing changes. */
export function useSentCard<T>(listed: T, place: Record<string, string>): [T, (sent: T) => void] {
  const identity = JSON.stringify([place, listed]);
  const [last, setLast] = useState<{ identity: string; value: T } | null>(null);
  const held = last?.identity === identity ? last.value : listed;
  return [held, (sent) => setLast({ identity, value: sent })];
}
