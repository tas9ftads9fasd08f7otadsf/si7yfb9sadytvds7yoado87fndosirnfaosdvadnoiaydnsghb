import { create } from "zustand";
import { isLargeEnough, simplified, type Spot } from "@/lib/trace";
import { mapControl } from "@/map/control";
import { loadOffline, useViewer } from "./viewer";

/** 374 Whether a press on the map draws the area to download, and whether the last shape was too small. */
export interface Tracing {
  isOn: boolean;
  wasTooSmall: boolean;
}

const FIRST: Tracing = { isOn: false, wasTooSmall: false };

export const useTrace = create<Tracing>(() => FIRST);

export const startTrace = () => useTrace.setState({ isOn: true, wasTooSmall: false });
export const endTrace = () => useTrace.setState(FIRST);

/** The path as drawn, in the map's pixels, made the area the phone counts. */
export async function finishTrace(path: Spot[]) {
  const control = mapControl();
  if (!isLargeEnough(path) || !control) {
    useTrace.setState({ wasTooSmall: true });
    return;
  }
  const ring = simplified(path).map((spot) => control.placeAt(spot.x, spot.y));
  endTrace();
  const { offlineAsk } = useViewer.getState();
  const lngs = ring.map(([lng]) => lng);
  const lats = ring.map(([, lat]) => lat);
  const box = [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
  await loadOffline({ ...offlineAsk, box, chosen: true, outline: ring });
}

/** The traced ring over the map while Download tiles is open, or nothing. */
export function showTraced(outline: [number, number][] | null) {
  mapControl()?.showTraced(outline);
}
