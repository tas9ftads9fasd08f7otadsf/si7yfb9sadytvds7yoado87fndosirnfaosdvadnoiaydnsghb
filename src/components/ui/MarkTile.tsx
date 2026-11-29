import type { CSSProperties } from "react";
import { Sym } from "./Sym";
import { ground } from "./ground";

interface Props {
  symbol?: string | null;
  tint?: string | null;
  small?: boolean;
  picture?: string | null;
  /** Its picture is still being read. */
  pending?: boolean;
  /** 214 TestFlight AGAs: a server's tile is a barrel, unlike a map's or a layer's. */
  barrel?: boolean;
}

/** 214 The app's barrel: narrower than the tile, its ends the rim's ellipse. */
export const BARREL: CSSProperties = { position: "relative", borderRadius: "50% / 13%", transform: "scaleX(0.84)" };

const RIM: CSSProperties = {
  position: "absolute",
  inset: "0 0 auto",
  height: "26%",
  borderRadius: "50%",
  border: "1px solid color-mix(in srgb, var(--label) 22%, transparent)",
};

/** The glyph undoes the barrel's narrowing and sits below its rim. */
const BARREL_GLYPH: CSSProperties = { display: "inline-flex", transform: "scale(0.98, 0.82) translateY(6%)" };

export function MarkTile({ symbol, tint, small, picture, pending, barrel }: Props) {
  const isBarrel = barrel === true && !picture;
  const style = {
    ...ground(tint),
    ...(picture ? { backgroundImage: `url("${picture}")` } : {}),
    ...(isBarrel ? BARREL : {}),
  };
  const name = `mark${small ? " small" : ""}${pending ? " pending" : ""}${isBarrel ? " barrel" : ""}`;
  if (isBarrel) {
    return (
      <span className={name} style={style}>
        <span style={RIM} aria-hidden="true" />
        <span style={BARREL_GLYPH}>
          <Sym name={symbol} />
        </span>
      </span>
    );
  }
  return (
    <span className={name} style={style}>
      {picture ? null : <Sym name={symbol} />}
    </span>
  );
}
