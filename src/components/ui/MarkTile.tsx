import type { CSSProperties } from "react";
import { Sym } from "./Sym";
import { ground } from "./ground";

interface Props {
  symbol?: string | null;
  tint?: string | null;
  /** 301 The glyph's own colour on its ground; none is the label's. */
  ink?: string | null;
  small?: boolean;
  picture?: string | null;
  /** Its picture is still being read. */
  pending?: boolean;
  /** 214 TestFlight AGAs: a server's tile is a barrel, unlike a map's or a layer's. */
  barrel?: boolean;
}

/** 214 The app's barrel: narrower than the tile, its ends curved; 237 one filled shape. */
export const BARREL: CSSProperties = { position: "relative", borderRadius: "50% / 13%", transform: "scaleX(0.84)" };

/** The glyph undoes the barrel's narrowing. */
const BARREL_GLYPH: CSSProperties = { display: "inline-flex", transform: "scale(0.98, 0.82)" };

export function MarkTile({ symbol, tint, ink, small, picture, pending, barrel }: Props) {
  const isBarrel = barrel === true && !picture;
  const style = {
    ...ground(tint),
    ...(/^#[0-9a-f]{6}$/i.test(ink ?? "") ? { color: ink as string } : {}),
    ...(picture ? { backgroundImage: `url("${picture}")` } : {}),
    ...(isBarrel ? BARREL : {}),
  };
  const name = `mark${small ? " small" : ""}${pending ? " pending" : ""}${isBarrel ? " barrel" : ""}`;
  if (isBarrel) {
    return (
      <span className={name} style={style}>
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
