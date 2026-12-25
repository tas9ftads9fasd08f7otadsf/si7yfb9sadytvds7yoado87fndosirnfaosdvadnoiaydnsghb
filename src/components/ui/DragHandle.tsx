import type { DragEvent } from "react";
import { Sym } from "./Sym";

/** What a drag carries, so a layer dropped on a Details section is not taken for a block. */
export type Dragged = "text/x-riki-layer" | "text/x-riki-block";

export const isDragging = (event: DragEvent, kind: Dragged) => event.dataTransfer.types.includes(kind);

/** The three lines a row is dragged by, beside its Move up and Move down. */
export function DragHandle({
  kind,
  value,
  title,
  movable,
  onStart,
  onEnd,
  onClick,
}: {
  kind: Dragged;
  value: string;
  title: string;
  movable: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onClick?: () => void;
}) {
  return (
    <span
      className="handle"
      draggable={movable}
      title={title}
      onDragStart={(event) => {
        event.dataTransfer.setData(kind, value);
        event.dataTransfer.effectAllowed = "move";
        onStart?.();
      }}
      onDragEnd={onEnd}
      onClick={onClick}
    >
      <Sym name="line.3.horizontal" />
    </span>
  );
}
