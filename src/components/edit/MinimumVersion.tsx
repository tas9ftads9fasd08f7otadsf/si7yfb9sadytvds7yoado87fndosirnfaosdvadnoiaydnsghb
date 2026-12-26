"use client";

import { useEffect, useRef } from "react";
import { isVersion } from "@/lib/version";
import { change, notice, shownMapOf, useViewer } from "@/store/viewer";
import { CommitField } from "../ui/CommitField";

/** 393 The oldest apps and browser viewer; as on the phone, there in debug mode only. */
export function MinimumVersion() {
  const words = useViewer((state) => state.words);
  const asked = useViewer((state) => shownMapOf(state)?.minimumVersion);
  const isDebugging = useViewer((state) => state.device?.isDebugging === true);
  const app = asked?.app ?? "";
  const nakedEarth = asked?.nakedEarth ?? "";
  const browser = asked?.browser ?? "";
  const typed = useRef({ app, browser, nakedEarth });
  useEffect(() => {
    typed.current = { app, browser, nakedEarth };
  }, [app, browser, nakedEarth]);
  const commit = (part: "app" | "browser" | "nakedEarth", text: string) => {
    typed.current = { ...typed.current, [part]: text.trim() };
    const made = typed.current;
    if ([made.app, made.browser, made.nakedEarth].some((each) => each && !isVersion(each))) {
      notice(words.versionShape);
      return;
    }
    if (made.app === app && made.browser === browser && made.nakedEarth === nakedEarth) return;
    void change({ kind: "minimumVersion", ...made });
  };
  const shared = {
    type: "text",
    placeholder: words.anyVersion,
    inputMode: "decimal",
    autoComplete: "off",
    spellCheck: false,
    maxLength: 20,
  } as const;
  if (!isDebugging) return null;
  return (
    <>
      <h2 className="title">{words.minimumVersion}</h2>
      <div className="card" id="minimumVersion">
        <div className="field">
          <label htmlFor="minimumApp">Riki Maps</label>
          <CommitField
            {...shared}
            id="minimumApp"
            value={app}
            aria-label="Riki Maps"
            onCommit={(text) => commit("app", text)}
          />
        </div>
        <div className="field">
          <label htmlFor="minimumNakedEarth">NakedEarth Maps</label>
          <CommitField
            {...shared}
            id="minimumNakedEarth"
            value={nakedEarth}
            aria-label="NakedEarth Maps"
            onCommit={(text) => commit("nakedEarth", text)}
          />
        </div>
        <div className="field">
          <label htmlFor="minimumBrowser">{words.minimumBrowser}</label>
          <CommitField
            {...shared}
            id="minimumBrowser"
            value={browser}
            aria-label={words.minimumBrowser}
            onCommit={(text) => commit("browser", text)}
          />
        </div>
      </div>
      <div className="foot-note">{words.minimumNote}</div>
    </>
  );
}
