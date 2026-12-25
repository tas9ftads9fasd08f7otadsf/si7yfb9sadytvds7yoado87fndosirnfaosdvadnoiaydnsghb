"use client";

import { useEffect, useRef, useState } from "react";
import { type Role, ROLES, roleOf, usedAs } from "@/lib/api";
import { type AnswerNode, answerChildren, answerNode, answerTrail, answerUp } from "@/lib/answer";
import {
  candidates,
  firstItem,
  namesAPosition,
  orderNamed,
  orderOf,
  pairOf,
  placeOf,
  type Place,
} from "@/lib/position";
import type { APIChoice, APIReading } from "@/lib/types";
import { type Words, filledIn } from "@/lib/words";
import { mapControl } from "@/map/control";
import { useViewer } from "@/store/viewer";
import { Sym } from "../ui/Sym";

const ROLE_WORDS = {
  place: "apiRolePlace",
  latitude: "apiRoleLatitude",
  longitude: "apiRoleLongitude",
  name: "apiRoleName",
  picture: "apiRolePicture",
  colour: "apiRoleColour",
} as const;
const KIND_WORDS = { text: "apiKindText", number: "apiKindNumber", empty: "apiKindEmpty" } as const;

/** What a stop in the answer is, as the row says it. */
export function describe(node: AnswerNode, words: Words): string {
  if (node.kind === "object") return filledIn(words.apiPartsCount, "count", String(node.count));
  if (node.kind === "list")
    return node.count ? filledIn(words.apiItemsCount, "count", String(node.count)) : words.apiEmptyList;
  const kind = words[KIND_WORDS[node.kind]];
  return node.sample ? `${kind} · ${node.sample}` : kind;
}

/** 339 The first point under a pin on the shown map's own style, its numbers beside it. */
function PointPreview({ lat, lon }: Place) {
  const words = useViewer((state) => state.words);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => (box.current ? mapControl()?.pointPreview?.(box.current, { lat, lon }) : undefined), [lat, lon]);
  return (
    <figure id="apiCoordinatesPreview">
      <div ref={box} role="img" aria-label={words.apiFirstPoint} />
      <figcaption id="apiCoordinatesValue">
        {lat.toFixed(5)}, {lon.toFixed(5)}
      </figcaption>
    </figure>
  );
}

/** 339 ANG4: where each point is, picked from the answer and shown on the map. */
function RequiredData({
  answer,
  reading,
  orders,
  pick,
}: {
  answer: unknown;
  reading: APIReading;
  orders: APIChoice[];
  pick: (change: Partial<APIReading>) => void;
}) {
  const words = useViewer((state) => state.words);
  const first = firstItem(answer, reading);
  const pair = pairOf(reading);
  const oneKey = reading.spelling === "position";
  const picked = pair || (oneKey ? reading.positionKey : "");
  const keys = candidates(answer, reading);
  const place = placeOf(first, reading);
  const placedBy = (key: string) => {
    if (key !== pair || !pair) pick({ spelling: "position", positionKey: key, positionOrder: orderNamed(key) });
  };
  return (
    <>
      <h2 className="title">{words.apiRequired}</h2>
      <div className="card" id="apiRequired">
        <div className="field">
          <label htmlFor="apiCoordinatesKey">{words.coordinates}</label>
          <select id="apiCoordinatesKey" value={picked} onChange={(event) => placedBy(event.target.value)}>
            <option value="">{words.apiChoose}</option>
            {[...new Set([pair, ...keys, picked].filter(Boolean))].map((key) => (
              <option key={key} value={key}>
                {key}
              </option>
            ))}
          </select>
        </div>
        {place ? <PointPreview lat={place.lat} lon={place.lon} /> : null}
        {oneKey && namesAPosition(reading) && orders.length ? (
          <div className="field">
            <label htmlFor="apiCoordinatesOrder">{words.apiOrder}</label>
            <select
              id="apiCoordinatesOrder"
              value={orderOf(reading, first)}
              onChange={(event) => pick({ positionOrder: event.target.value })}
            >
              {orders
                .filter((each) => each.value)
                .map((each) => (
                  <option key={each.value} value={each.value}>
                    {each.title}
                  </option>
                ))}
            </select>
          </div>
        ) : null}
      </div>
      <div className="foot-note" id="apiCoordinatesNote">
        {!namesAPosition(reading)
          ? words.apiCoordinatesPick
          : place
            ? words.apiCoordinatesShown
            : words.apiCoordinatesNowhere}
      </div>
    </>
  );
}

/** 171 Board 7: the answer as a tree; go into a list or object, Up goes back; read the points from a list, use a key. */
export function APIPoints({
  answer,
  reading,
  orders = [],
  pick,
  onDone,
}: {
  answer: unknown;
  reading: APIReading;
  orders?: APIChoice[];
  pick: (change: Partial<APIReading>) => void;
  onDone: () => void;
}) {
  const words = useViewer((state) => state.words);
  // it opens beside the list the points are read from, so the choice of lists is in view
  const [path, setPath] = useState(() =>
    answerNode(answer, reading.itemsPath) ? (answerUp(reading.itemsPath) ?? "") : "",
  );
  const here = answerNode(answer, path);
  const trail = answerTrail(answer, path);
  const list = [...trail].reverse().find((node) => node.holdsThings);
  const up = answerUp(path);
  const key = (node: AnswerNode) => (list ? node.path.slice(list.path.length + (list.path ? 1 : 0)) : "");
  const roleHere = (node: AnswerNode): Role | "" =>
    list && list.path === reading.itemsPath ? (roleOf(reading, key(node)) ?? "") : "";
  return (
    <>
      <h2 className="title">{words.apiPoints}</h2>
      {answerNode(answer, reading.itemsPath) ? (
        <RequiredData answer={answer} reading={reading} orders={orders} pick={pick} />
      ) : null}
      <div className="trail" id="apiTrail">
        {up !== null ? (
          <button type="button" id="apiUp" aria-label={words.apiUp} onClick={() => setPath(up)}>
            <Sym name="chevron.backward" />
            {words.apiUp}
          </button>
        ) : null}
        {trail.map((node) => (
          <button
            type="button"
            key={node.path}
            data-step={node.path}
            aria-current={node.path === path ? "location" : undefined}
            onClick={() => setPath(node.path)}
          >
            {node.name || words.apiAnswerRoot}
          </button>
        ))}
      </div>
      <div className="card" id="apiTree">
        {answerChildren(answer, path).map((node) => (
          <div className="row" key={node.path} data-node={node.path}>
            {node.kind === "object" || node.kind === "list" ? (
              <button type="button" className="words" disabled={!node.count} onClick={() => setPath(node.path)}>
                {node.name}
                <small>{describe(node, words)}</small>
              </button>
            ) : (
              <span className="words">
                {node.name}
                <small>{describe(node, words)}</small>
              </span>
            )}
            {list && node.kind !== "object" && node.kind !== "list" ? (
              <select
                aria-label={`${words.apiUseAs} · ${node.name}`}
                value={roleHere(node)}
                onChange={(event) =>
                  pick(usedAs(reading, list.path, key(node), (event.target.value || null) as Role | null))
                }
              >
                <option value="">{words.apiNotUsed}</option>
                {ROLES.map((role) => (
                  <option key={role} value={role}>
                    {words[ROLE_WORDS[role]]}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        ))}
      </div>
      {here?.holdsThings ? (
        path === reading.itemsPath ? (
          <div className="foot-note" id="apiReadingFrom">
            {words.apiReadFromHere}
          </div>
        ) : (
          <button
            type="button"
            className="action"
            id="apiReadFrom"
            onClick={() => pick(usedAs(reading, path, "", null))}
          >
            {words.apiReadFrom}
          </button>
        )
      ) : null}
      <button type="button" className="action" id="apiPointsDone" onClick={onDone}>
        {words.apiDone}
      </button>
    </>
  );
}
