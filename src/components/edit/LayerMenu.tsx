"use client";

import type { StackLayer } from "@/lib/types";
import { change, openLayerOf, removeLayer, toggleOptions, useViewer } from "@/store/viewer";
import { ContextMenu, type OpenMenu } from "../ui/ContextMenu";

/** 344 A layer row's menu: what its switch, its › and its General part already do. */
export function LayerMenu({
  layer,
  open,
  place,
  count,
  moveBy,
  onClose,
}: {
  layer: StackLayer;
  open: OpenMenu;
  /** Where it stands among the rows it moves past, and how many they are. */
  place: number;
  count: number;
  moveBy: (by: -1 | 1) => unknown;
  onClose: () => void;
}) {
  const words = useViewer((state) => state.words);
  const isHidden = useViewer((state) => state.hidden.has(layer.id));
  const isOpen = useViewer((state) => openLayerOf(state) === layer.id.toUpperCase());
  const actions = [
    {
      id: "shown",
      title: isHidden ? words.show : words.hide,
      symbol: isHidden ? "eye" : "eye.slash",
      run: () => change({ kind: "layerShown", layer: layer.id, shown: isHidden }),
    },
    {
      id: "open",
      title: isOpen ? words.close : words.open,
      symbol: isOpen ? "chevron.down" : "chevron.forward",
      run: () => toggleOptions(layer.id),
    },
    { id: "up", title: words.moveUp, symbol: "chevron.up", isDisabled: place <= 0, run: () => moveBy(-1) },
    {
      id: "down",
      title: words.moveDown,
      symbol: "chevron.down",
      isDisabled: place < 0 || place >= count - 1,
      run: () => moveBy(1),
    },
    { id: "delete", title: words.deleteLayer, symbol: "trash", isDanger: true, run: () => removeLayer(layer) },
  ];
  return <ContextMenu open={open} label={layer.name} actions={actions} onClose={onClose} />;
}
