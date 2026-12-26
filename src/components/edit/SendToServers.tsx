"use client";

import { useState } from "react";
import { offers, sendLayerToServers, useViewer } from "@/store/viewer";
import { LookCard } from "../Servers";
import { Sym } from "../ui/Sym";

/** 4684 Edit layer's Send to Servers: the phone reads the layer's address and keeps it as a server, then named and marked here. */
export function SendToServers({ layer }: { layer: string }) {
  const words = useViewer((state) => state.words);
  const [asking, setAsking] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const server = useViewer((state) => state.servers?.servers.find((each) => each.id === sent));
  // 346 The layer's address is read before it is kept
  if (!offers("serverReading")) return null;
  const send = async () => {
    setAsking(true);
    setSent(await sendLayerToServers(layer));
    setAsking(false);
  };
  return (
    <>
      <button
        type="button"
        className="row add"
        data-send-to-servers={layer}
        disabled={asking || sent != null}
        onClick={() => void send()}
      >
        <Sym name="server.rack" />
        <span className="words">
          {words.sendToServers}
          <small>{sent ? words.sentToServers : words.sendToServersNote}</small>
        </span>
      </button>
      {server ? <LookCard server={server} /> : null}
    </>
  );
}
