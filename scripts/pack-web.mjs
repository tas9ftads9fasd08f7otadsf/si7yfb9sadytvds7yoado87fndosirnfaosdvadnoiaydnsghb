// Turns the site's build (`npm run build:web`) into dist/web-site.zip, all a server's deploy takes.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PAGE_SEGMENTS } from "../src/lib/segments.ts";
import { ENGLISH } from "../src/lib/words.ts";
import { pinFor } from "./build-core.mjs";
import { dumps } from "./build-words.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** The server's files at the zip's root; config.php is written by the deploy, never shipped. */
export const SERVER_FILES = ["index.php", "Site.php", "Regions.php", "config.example.php", ".htaccess"];

/** What of the phone's page would ship on the site: its API, its bundle or its asset prefix. */
export function siteLeaks(files) {
  return files
    .filter(
      ({ name, text }) => /Info\.plist$|WebEditor\.bundle/.test(name) || /\/riki\/v1|\/web\/app\//.test(text ?? ""),
    )
    .map(({ name }) => name);
}

/** 164 The core's pin, or the maps-core commit MAPS_CORE_REF names, whose module has no sum to be held to. */
export const packPin = (pinned, env = process.env) => pinFor(pinned, env.MAPS_CORE_REF);

/** 218 The rikimaps commit the words, glyphs and sprite come from: its pin, or the one RIKIMAPS_REF names. */
export const appPin = (pinned, env = process.env) => pinFor(pinned, env.RIKIMAPS_REF);

/**
 * The riki-core.wasm `npm run build:core` made, checked against its .sha256 and the pin's; null with a message while
 * no maps-core commit is pinned, and a failure once one is pinned but the module is missing or altered.
 */
export async function pinnedCore(pin, dir, { optional = false } = {}) {
  if (!pin?.ref)
    return {
      wasm: null,
      said: "riki-core.wasm is not pinned in package.json (mapsCore.ref): the site is packed without it and cannot read maps yet",
    };
  const wasm = path.join(dir, "riki-core.wasm");
  let bytes;
  let sums;
  try {
    [bytes, sums] = await Promise.all([readFile(wasm), readFile(`${wasm}.sha256`, "utf8")]);
  } catch {
    // CI packs the site for its browser specs, which stand in for the core; a release never does.
    if (optional)
      return {
        wasm: null,
        said: `riki-core.wasm is pinned to maps-core ${pin.ref.slice(0, 10)} but was not built: the site is packed without it`,
      };
    throw new Error(
      `riki-core.wasm is pinned to maps-core ${pin.ref} but ${wasm} and its .sha256 are not there: run npm run build:core first`,
    );
  }
  const wanted = sums.trim().split(/\s+/)[0];
  const got = createHash("sha256").update(bytes).digest("hex");
  if (got !== wanted) throw new Error(`riki-core.wasm is ${got}, but its .sha256 says ${wanted}`);
  if (pin.sha256 && got !== pin.sha256)
    throw new Error(`riki-core.wasm is ${got}, but mapsCore.sha256 in package.json is ${pin.sha256}`);
  return { wasm, said: `riki-core.wasm from maps-core ${pin.ref.slice(0, 10)}` };
}

/**
 * The site's words: what `npm run build:words` made in dist/words, or English alone, from the page's own sentences,
 * while no rikimaps commit is pinned. A pinned set that is missing fails, unless the pack says it is for the specs.
 */
export async function pinnedWords(pin, dir, { optional = false } = {}) {
  const english = { "words/en.json": dumps({ language: "en", words: ENGLISH }), "words/languages.json": dumps(["en"]) };
  if (!pin?.ref)
    return {
      files: english,
      said: "the site's words are not pinned in package.json (rikimaps.ref): the site is packed with English only",
      englishOnly: true,
    };
  let names;
  try {
    names = (await readdir(dir)).filter((name) => name.endsWith(".json"));
    if (!names.includes("languages.json") || !names.includes("en.json")) throw new Error("incomplete");
  } catch {
    if (optional)
      return {
        files: english,
        said: `the site's words are pinned to rikimaps ${pin.ref.slice(0, 10)} but were not built: the site is packed with English only`,
        englishOnly: true,
      };
    throw new Error(
      `the site's words are pinned to rikimaps ${pin.ref} but ${dir} has no languages.json and en.json: run npm run build:words first`,
    );
  }
  const files = {};
  for (const name of names) files[`words/${name}`] = await readFile(path.join(dir, name), "utf8");
  return { files, said: `${names.length - 1} languages of words from rikimaps ${pin.ref.slice(0, 10)}` };
}

/**
 * The glyphs and base sprite `npm run build:assets` made in dist/assets, as {path under out/: file}; none while no
 * rikimaps commit is pinned, and a failure once one is pinned but they are missing, unless the pack is for the specs.
 */
export async function pinnedAssets(pin, dir, { optional = false } = {}) {
  if (!pin?.ref)
    return {
      files: {},
      said: "the site's glyphs and sprite are not pinned in package.json (rikimaps.ref): the site is packed without them",
    };
  const files = {};
  try {
    for (const each of (await readdir(dir, { recursive: true, withFileTypes: true })).filter((entry) =>
      entry.isFile(),
    )) {
      const file = path.join(each.parentPath, each.name);
      files[path.relative(dir, file).split(path.sep).join("/")] = file;
    }
    if (!Object.keys(files).some((name) => name.startsWith("glyphs/")) || !files["sprites/temaki-sprite.json"])
      throw new Error("incomplete");
  } catch {
    if (optional)
      return {
        files: {},
        said: `the site's glyphs and sprite are pinned to rikimaps ${pin.ref.slice(0, 10)} but were not made: the site is packed without them`,
      };
    throw new Error(
      `the site's glyphs and sprite are pinned to rikimaps ${pin.ref} but ${dir} has none: run npm run build:assets first`,
    );
  }
  return { files, said: `${Object.keys(files).length} glyph and sprite files from rikimaps ${pin.ref.slice(0, 10)}` };
}

async function main() {
  const out = path.join(ROOT, "out");
  const work = path.join(ROOT, "dist", "web-site");
  await rm(work, { recursive: true, force: true });
  await mkdir(work, { recursive: true });

  const page = await readFile(path.join(out, "index.html"), "utf8");
  if (!page.includes("/__riki_base__/")) throw new Error("out/ is not the site's build: run npm run build:web first");

  const files = (await readdir(out, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(out, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .filter((file) => file === "index.html" || file.startsWith("_next/static/") || file.startsWith("licenses/"));
  const read = await Promise.all(
    files.map(async (name) => ({
      name,
      text: /\.(html|js|css|json|txt)$/.test(name) ? await readFile(path.join(out, name), "utf8") : null,
    })),
  );
  const leaked = siteLeaks(read);
  if (leaked.length) throw new Error(`The phone's page would ship on the site: ${leaked.join(", ")}`);

  for (const file of files) await cp(path.join(out, file), path.join(work, "out", file));
  for (const file of SERVER_FILES) await cp(path.join(ROOT, "server", file), path.join(work, file));

  const own = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8"));
  const pin = packPin(own.mapsCore);
  const app = appPin(own.rikimaps);
  const core = await pinnedCore(pin, process.env.RIKI_CORE_DIR || path.join(ROOT, "dist", "riki-core"), {
    optional: process.env.RIKI_PACK_WITHOUT_CORE === "1",
  });
  if (core.wasm) await cp(core.wasm, path.join(work, "out", "riki-core.wasm"));
  else console.warn(`warning: ${core.said}`);
  const optional = process.env.RIKI_PACK_WITHOUT_CORE === "1";
  const words = await pinnedWords(app, process.env.RIKI_WORDS_DIR || path.join(ROOT, "dist", "words"), { optional });
  if (words.englishOnly) console.warn(`warning: ${words.said}`);
  for (const [file, text] of Object.entries(words.files)) {
    await mkdir(path.dirname(path.join(work, "out", file)), { recursive: true });
    await writeFile(path.join(work, "out", file), text);
  }
  const assets = await pinnedAssets(app, process.env.RIKI_ASSETS_DIR || path.join(ROOT, "dist", "assets"), {
    optional,
  });
  if (!Object.keys(assets.files).length) console.warn(`warning: ${assets.said}`);
  for (const [file, source] of Object.entries(assets.files)) await cp(source, path.join(work, "out", file));
  const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  const site = {
    version: process.env.WEB_EDITOR_VERSION || own.version,
    commit,
    core: pin.ref,
    app: app.ref,
    pageSegments: PAGE_SEGMENTS,
  };
  await writeFile(path.join(work, "site.json"), `${JSON.stringify(site, null, 2)}\n`);

  const zip = path.join(ROOT, "dist", "web-site.zip");
  await rm(zip, { force: true });
  execFileSync("zip", ["-qrX", zip, "."], { cwd: work });
  const sum = createHash("sha256")
    .update(await readFile(zip))
    .digest("hex");
  await writeFile(`${zip}.sha256`, `${sum}  web-site.zip\n`);
  console.log(`site ${site.version} (${commit}): ${files.length} files, sha256 ${sum}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
