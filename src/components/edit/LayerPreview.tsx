"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ServerLayerKey } from "@/lib/route";
import type { ServerPreviewRead } from "@/lib/types";
import { readServerLayer, serverPreviewTile, useViewer } from "@/store/viewer";
import { Sym } from "../ui/Sym";

type Tile = { z: number; x: number; y: number };

const COLUMNS = 5;
const ROWS = 3;

/** 190 A tile moved by whole tiles, wrapped round the world and held inside its rows. */
export function moved(tile: Tile, dx: number, dy: number): Tile {
  const count = 2 ** tile.z;
  return { z: tile.z, x: (((tile.x + dx) % count) + count) % count, y: Math.min(count - 1, Math.max(0, tile.y + dy)) };
}

/** 190 One zoom in or out over the same ground, within the zooms the layer has. */
export function zoomed(tile: Tile, by: 1 | -1, zooms: { minZoom: number; maxZoom: number }): Tile {
  const z = tile.z + by;
  if (z < zooms.minZoom || z > zooms.maxZoom) return tile;
  return by > 0 ? { z, x: tile.x * 2, y: tile.y * 2 } : { z, x: tile.x >> 1, y: tile.y >> 1 };
}

/** What is asked of the phone for one tile, which is also its name in the list. */
const askedAs = ({ z, x, y }: Tile, take?: string) => `${take ?? ""}/${z}/${x}/${y}`;

const isOnTheMap = ({ z, y }: Tile) => y >= 0 && y < 2 ** z;

/** 367 The tiles round the centre, blank past the poles, each place with a name of its own. */
export function frameOf(centre: Tile): { place: string; tile: Tile | null }[] {
  return Array.from({ length: COLUMNS * ROWS }, (_, at) => {
    const x = centre.x + (at % COLUMNS) - (COLUMNS >> 1);
    const y = centre.y + Math.floor(at / COLUMNS) - (ROWS >> 1);
    const tile = { z: centre.z, x, y };
    return { place: `${centre.z}/${x}/${y}`, tile: isOnTheMap(tile) ? moved(tile, 0, 0) : null };
  });
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function TilePicture({
  server,
  keyed,
  tile,
  take,
  onAnswer,
}: {
  server: string;
  keyed: ServerLayerKey;
  tile: Tile;
  take?: string;
  onAnswer: (asked: string, isDrawn: boolean) => void;
}) {
  const [address, setAddress] = useState<string | null>(null);
  const { z, x, y } = tile;
  useEffect(() => {
    let live = true;
    let made: string | null = null;
    void serverPreviewTile(server, keyed, { z, x, y }, take).then((blob) => {
      if (!live) return;
      // a phone that did not answer has not said that there is nothing
      if (blob !== undefined) onAnswer(askedAs({ z, x, y }, take), blob != null);
      if (!blob) return;
      made = URL.createObjectURL(blob);
      setAddress(made);
    });
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [server, keyed, z, x, y, take, onAnswer]);
  return (
    <span
      className={address ? "tile drawn" : "tile"}
      data-tile={`${tile.z}/${tile.x}/${tile.y}`}
      style={address ? { backgroundImage: `url(${JSON.stringify(address)})` } : undefined}
    />
  );
}

/**
 * 190 The app's preview and Read again: the phone reads the layer, then draws its tiles as they are moved;
 * 367 `take` is how an Esri layer would be taken, whose picture or shapes it draws.
 */
export function LayerPreview({ server, keyed, take }: { server: string; keyed: ServerLayerKey; take?: string }) {
  const words = useViewer((state) => state.words);
  const [read, setRead] = useState<ServerPreviewRead | null>(null);
  const [reading, setReading] = useState(true);
  const [centre, setCentre] = useState<Tile | null>(null);
  const drag = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const [slid, setSlid] = useState({ x: 0, y: 0 });
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const onAnswer = useCallback(
    (asked: string, isDrawn: boolean) => setAnswers((was) => ({ ...was, [asked]: isDrawn })),
    [],
  );
  const frame = useRef<HTMLDivElement>(null);
  const ask = async () => {
    setReading(true);
    const found = await readServerLayer(server, keyed);
    setRead(found);
    setCentre(found.picture ? { z: found.picture.z, x: found.picture.x, y: found.picture.y } : null);
    setReading(false);
  };
  useEffect(() => {
    let live = true;
    void readServerLayer(server, keyed).then((found) => {
      if (!live) return;
      setRead(found);
      setCentre(found.picture ? { z: found.picture.z, x: found.picture.x, y: found.picture.y } : null);
      setReading(false);
    });
    return () => {
      live = false;
    };
  }, [server, keyed]);
  const picture = read?.picture;
  const state = reading ? words.readingNow : read?.works ? words.readDone : words.noReply;
  const frameTiles = centre ? frameOf(centre) : [];
  const asked = frameTiles.flatMap(({ tile }) => (tile ? [askedAs(tile, take)] : []));
  const isEmpty = asked.length > 0 && asked.every((each) => answers[each] === false);
  const move = (dx: number, dy: number) => setCentre((was) => was && moved(was, dx, dy));
  const zoom = (by: 1 | -1) => setCentre((was) => (was && picture ? zoomed(was, by, picture) : was));
  const letGo = () => {
    drag.current = null;
    setSlid({ x: 0, y: 0 });
  };
  return (
    <div id="serverLayerPreview">
      {picture && centre ? (
        <>
          <div className="preview-frame">
            <div
              className="preview-tiles"
              role="application"
              aria-label={words.previewMoves}
              tabIndex={0}
              ref={frame}
              style={slid.x || slid.y ? { translate: `${slid.x}px ${slid.y}px` } : undefined}
              onKeyDown={(event) => {
                if (event.ctrlKey || event.metaKey || event.altKey) return;
                const step = ARROWS[event.key];
                if (step) move(...step);
                else if (event.key === "+" || event.key === "=") zoom(1);
                else if (event.key === "-") zoom(-1);
                else return;
                event.preventDefault();
              }}
              onPointerDown={(event) => {
                // the first finger moves it; a second beside it is no drag of its own
                if (drag.current || event.button > 0) return;
                drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
                event.currentTarget.setPointerCapture?.(event.pointerId);
              }}
              onPointerMove={(event) => {
                const from = drag.current;
                if (from?.pointer === event.pointerId)
                  setSlid({ x: event.clientX - from.x, y: event.clientY - from.y });
              }}
              onPointerCancel={(event) => {
                if (drag.current?.pointer === event.pointerId) letGo();
              }}
              onPointerUp={(event) => {
                const from = drag.current;
                if (from?.pointer !== event.pointerId) return;
                letGo();
                const side = (frame.current?.clientWidth || COLUMNS * 256) / COLUMNS;
                const dx = Math.round((from.x - event.clientX) / side);
                const dy = Math.round((from.y - event.clientY) / side);
                if (dx || dy) move(dx, dy);
              }}
            >
              {frameTiles.map(({ place, tile }) =>
                tile ? (
                  <TilePicture
                    key={`${take ?? ""}/${place}`}
                    server={server}
                    keyed={keyed}
                    tile={tile}
                    take={take}
                    onAnswer={onAnswer}
                  />
                ) : (
                  <span key={place} className="tile" />
                ),
              )}
            </div>
            <div className="preview-zoom">
              <button
                type="button"
                className="icon-button"
                aria-label={words.previewZoomIn}
                disabled={centre.z >= picture.maxZoom}
                onClick={() => zoom(1)}
              >
                <Sym name="plus" />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={words.previewZoomOut}
                disabled={centre.z <= picture.minZoom}
                onClick={() => zoom(-1)}
              >
                <Sym name="minus" />
              </button>
            </div>
          </div>
          <div className="foot-note preview-empty" role="status">
            {isEmpty ? words.previewEmpty : null}
          </div>
        </>
      ) : !reading && read?.works ? (
        <div className="foot-note" id="serverLayerNoPicture">
          {words.noPicture}
        </div>
      ) : null}
      <div className="card">
        <div
          className="row read-row"
          id="serverLayerRead"
          data-works={reading ? undefined : String(read?.works ?? false)}
        >
          <span className="dot" aria-hidden="true" />
          <span className="words">
            {state}
            {!reading && read?.said ? <small>{read.said}</small> : null}
          </span>
          <button
            type="button"
            className="capsule"
            id="serverLayerReadAgain"
            disabled={reading}
            onClick={() => void ask()}
          >
            {words.readAgain}
          </button>
        </div>
      </div>
    </div>
  );
}
