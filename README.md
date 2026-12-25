# mapeditor-fe

The map editor a sharing phone serves to browsers on its network. A Next.js static export that the
Riki Maps app ships inside itself; nothing here runs on a server.

## How it fits together

- One source builds two targets (rikimaps' `.planning/web-icloud.md`): the phone's page, the
  default, and the iCloud site, `RIKI_TARGET=web`. The store and screens ask `@backend`, which
  `next.config.ts` points at `src/targets/<target>/`; the other target is never bundled.
- The rail's foot shows the version, `WEB_EDITOR_VERSION` at `next build` (else `package.json`'s), so set the
  same one for the build and the pack.
- `next build` writes a static export to `out/`. The page lives at `/`, its assets under `/web/app/`.
- `npm run pack` cuts that to `dist/WebEditor.bundle` and adds `web-editor.json` (the version, and
  what the app's tests hold a served style against) and the `Info.plist` an App Store upload expects.
- Every merge to `master` publishes the zip as a GitHub release, and the release then opens the pull request in
  Riki Maps that pins it (`.github/workflows/update-app.yml` runs that repository's `tools/web-editor-release.sh`),
  closing the older ones. Actions › Update the app › Run workflow does it again by hand. It needs the repository
  secret `RIKIMAPS_PR_TOKEN`: a fine-grained token of `nakedearth-maps` for `app-rikimaps` alone, with Contents and
  Pull requests read and write.
- At run time the page reads everything from the phone: `/web/words` for its language, `/web/session`
  for who is let in, `/riki/v1/*` for maps. With no phone's words it speaks English.
- A map taken from a map repository carries `origin` in `GET /maps/<id>` and in every edit's answer
  (`src/lib/repository.ts`: `host`, `repository`, `branch`, `path`, `blobSHA`, `changedHere`, optional
  `url`), and `repository` in the device listing. Edit map shows one card from `origin`, else from
  `repository`. The phone sets `changedHere` and sends the map back; the editor never does.

## Working on it

Node 24 (`.nvmrc`).

```sh
npm ci
npm run phone                 # the stand-in phone, on :8765 unless PORT says otherwise
PORT=8799 npm run phone & npm run dev
PHONE_URL=http://192.168.1.20:8765 npm run dev   # against a real phone
```

| Command | What it does |
|---|---|
| `npm run lint` / `typecheck` | ESLint, TypeScript |
| `npm test` | Vitest: logic, the store, components |
| `npm run test:ftps` | The deploy and server checks on stand-in FTPS servers: OpenSSL 1.1.1+ and `pip install pyftpdlib pyopenssl`; CI runs them |
| `npm run build` | The phone's static export; `npm run build:web` the site's |
| `npm run test:e2e` | Playwright against the build and `e2e/mock-phone.mjs`; build first |
| `npm run pack` | The bundle and zip in `dist/` |
| `npm run check` | All of it, as CI runs it |

`src/targets/web/real-core.test.ts` runs the real `riki-core.wasm` (`dist/riki-core/`, or `RIKI_CORE_WASM`, which must
then exist) on `e2e/fixtures/recorded-records.json`, records rikimaps' own encoders wrote, read through `rowOf` as the site
reads them; the browser specs stand in for the core, so this is where the contract meets the real module. The Core
workflow runs it after `npm run build:core`; `npm test` skips it while no module is built.

`e2e/console.spec.mjs` and `e2e/site-console.spec.mjs` open every screen, looking and editing, signed in and
out, and fail on any console error, thrown error or refused request, so neither a pull request nor a release
passes CI with one. The one exception is Apple's 421 to a signed-out visitor's sign-in check (`users/caller`).

`e2e/accessibility.spec.mjs` reads every screen and window with axe, light and dark, at a computer's size
and a phone's, and fails on what axe calls serious or critical; `e2e/keyboard.spec.mjs` tabs through them.
The palette's contrast is held by `src/app/contrast.test.ts`.

`npm run real-region` downloads Bratislavský kraj from maptiles' `maps.json` into `e2e/real/`, and
`npm run phone:real` then opens the Riki Maps map over it first, drawn as the app draws it.

`BASE_URL=http://192.168.1.20:8765/ npx playwright test` runs the specs that need no `/__test` side
against a real phone.

## The site

`npm run build:web && npm run pack:web` writes `dist/web-site.zip`: the site's build under `out/`,
`index.php`, `Site.php` and `Regions.php`, `.htaccess`, `config.example.php` and `site.json`. Unpack it anywhere a web
server runs PHP 8.1 or later, at a domain's root or under a path, and send every request to `index.php`. Apache does
so by the zip's `.htaccess` (`mod_rewrite`, and `AllowOverride All` for the folder; no `RewriteBase`, so it works at a
root and under a path). nginx has no `.htaccess` and needs `try_files $uri /index.php;`; `php -S host:port index.php`
needs nothing. `config.php` is the one file tied to the address and is not in the zip: the deploy writes it
(below); by hand, copy `config.example.php` to `config.php`. The server only serves files:
`composer install --working-dir=server` and `npm run test:php` run its PHPUnit tests, and
`npm run test:e2e:web` runs the browser specs against the zip at `/` and under `/editor/`, with
`e2e/mock-cloud.mjs` standing in for CloudKit and `e2e/fake-core.mjs` for `riki-core.wasm`. The site's zip carries the
core only once `mapsCore.ref` in `package.json` pins a commit of nakedearth-maps/app-core (private): `npm run build:core`
builds `riki-core.wasm` from its `Wasm/`, cloned with `MAPS_CORE_TOKEN`, which it never prints, or taken from
`MAPS_CORE_DIR`, a checkout at that commit, read only; the build writes `dist/riki-core/` here: the module, its
`.sha256` and its size. It runs maps-core's documented swift build (`Wasm/README.md`, Swift 6.4.1 and its WebAssembly
SDK, both checked against their pinned sums), `wasm-opt -Oz` from the `binaryen` package, holds it to 6 MB brotli
(`SIZE_BUDGET`; 4.97 MB after maps-core 107, without ICU's data since rikimaps 3551), and loads the module as the
site does, its name as the shim's one argument (Foundation traps without an `argv[0]`), calling `riki_version` and,
once it is ready, `riki_maps`. The order is `npm run build:core`, `npm run build:web`, `npm run pack:web`; until a
commit is pinned `pack:web` says so and packs without a core, and the deploy refuses such a zip unless it is run by
hand for a test address (`without_core`). CI passes the secret `MAPS_CORE_READ_TOKEN`, a token that reads maps-core.

**Taking a newer core** (maps-core's `README.md`, "How a change reaches the app and the site"): after a maps-core PR
merges, a PR here sets `mapsCore.ref` to the merged commit (`git ls-remote https://github.com/nakedearth-maps/app-core
master`) and `mapsCore.sha256` to the sum GitHub's runner builds for it: run Core on demand with that commit and
take the sum its summary prints. Another machine's `npm run build:core` can build other bytes from the same commit
(a Linux container gave `9aced583…` where the runner gave `83397ca8…`, 221), and the Core workflow refuses a module
that is not the pinned one. `MAPS_CORE_REF=<sha>` tries a commit
before it is pinned. Nothing follows maps-core's `master` by itself, and nobody pushes to it.
The site's words come from rikimaps, which `rikimaps.ref` pins apart from the core: `npm run build:words` (`RIKIMAPS_DIR`
a checkout of rikimaps at that commit, read only; `RIKIMAPS_REF` tries another) reads rikimaps' key list
(`web-words.json`) and the `<lang>.lproj` tables and writes `dist/words/<lang>.json` and `languages.json`, which `pack:web`
puts under `out/words/` (English alone, from the page's own sentences, while nothing is pinned; the contract is §2 of
rikimaps' `.planning/web-icloud.md`). The page takes the language `languages.json` offers for `navigator.languages`:
exact, then the language alone, `zh-TW`/`zh-HK` as `zh-Hant`, other `zh` as `zh-Hans`, `sr-Latn-*` as `sr-Latn`,
else English. `scripts/build-words.test.mjs` reproduces rikimaps' old generator's output at `5a7200c4fb` (hash
`c80d8253675b`) when `RIKIMAPS_WORDS_CHECK_DIR` is a checkout of it.
CI builds them in `.github/workflows/core.yml`, which Deploy latest calls before it packs; rikimaps is private, so the
repository secret `RIKIMAPS_READ_TOKEN` (a token that reads it) has to exist. With a commit pinned, `pack:web` fails
where the module was not built; `RIKI_PACK_WITHOUT_CORE=1` packs without it for the browser specs, which stand in for the
core (CI does, and `npm run check`).
The pinned module answers `riki_maps` (rikimaps 3549): the iCloud maps the rows hold, as a phone's `/device` lists
them; `riki_map` (3557), a map as a phone's `GET /maps/<id>` answers it, refusing one the rows lack, which `core.ts`
throws as `NoSuchMap`, as the phone's 404 is thrown; and `riki_changes` (3557), every map's history lines, newest first. `riki_people` (item 108, rikimaps 3560) is the call that reads who holds a map; `CONTRACT.calls` in
`scripts/build-core.mjs` and `riki_version` list it, and a module from before 3560 makes the People card answer
"The site's map rules are not ready yet." It takes `{rows, id}`, the rows being
those every call gets plus a shared map's `Share` row (a `cloudkit.share` record: its `cloudkit.title` and other text fields,
and `participants`, `owner`, `currentUserParticipant`, `publicPermission` as CloudKit answers them) and its
`SharedMapMember` rows (`participantID`, `roleRaw`, `displayName`, `addedAt`, `map`), and answers
`{shared, role, people: [{id, name, role, hasAccepted, isYou}], linkRole}` by `MapShareService`'s rules: owner for the
owner, reader for a read-only participant, else the member row's `roleRaw` (not owner), else editor; a member row keyed
`invite:<address>` is an invited person; `name` is null where neither CloudKit nor the row names them; people come in
`MapSharePeople.ordered`'s order; `linkRole` is reader or editor for a `publicPermission` of `READ_ONLY` or
`READ_WRITE`, else null. The `Share` and member rows of a map are those of its own zone.
`riki_switches` (rikimaps 3650, ABI 0.6.0) takes `{rows, id}` and answers a map's switches as a phone's
`GET /maps/<id>/switches` does, for Edit map and the Styles rows; what only a phone holds (Settings › Map, removed
built-in styles, Delete, the lock) is off.
`riki_export` (rikimaps 3651, ABI 0.7.0) takes `{rows, id}` and answers `{name, text}`, the `.mapson` a phone's
`GET /maps/<id>/mapson` hands out: signed, keys left out and named, no servers, proxies or header values.
`riki_details` (maps-core 35, ABI 0.21.0) takes `{rows, id, layer, values}` and answers a drawn feature's sheet as a
phone's `GET /maps/<id>/details` does, `null` where its layer lays nothing out; its `weather` blocks are the weather card
the tap card draws without charts. A module from before it has none, and the site's tap card and Details preview stay plain.
From rikimaps 3731 the module carries no field or case names (Swift's reflection metadata), only the type names Swift's runtime needs and the JSON keys of its answers; `real-core.test.ts` checks a few that only reflection would carry. The pinned module also lists the ten calls rikimaps 3671 to 3702 added (`riki_duplicate` to `riki_read_tiles`) and the six maps-core 113 added (`riki_show_when` to `riki_picture`), which the site does not ask yet. `riki_read_tiles` reads a tile address for Add layer: the page fetches each tile or TileJSON it names, asks again, and saves the layer with `riki_apply`.
A map the person shares is moved by Core Data into a private zone of its own, `com.apple.coredata.cloudkit.share.<UUID>`, so the site reads that zone beside the mirror zone and the shared database's.
Without Swift, run `.github/workflows/core-on-demand.yml` by hand (`gh workflow run core-on-demand.yml`, with
`-f ref=<maps-core commit, branch or tag>` for another than the pin): it builds and loads the core and prints its
size and sha256. No workflow publishes the module, since this repository is public and maps-core is private; only
Deploy latest hands it from job to job, kept a day.
The site's glyphs and base sprite (item 110) come from the words' pin, `rikimaps.ref`: `npm run build:assets` (same `RIKIMAPS_DIR`) copies the
checkout's `Resources/Glyphs` and `temaki-sprite{,@2x}.{json,png}` into `dist/assets/glyphs/<font stack>/<range>.pbf` (the
stack's folder named with spaces, as the app's `GlyphStore` places it) and `dist/assets/sprites/`, and `pack:web` puts them
under `out/`, where `index.php` serves them (`application/x-protobuf` for glyphs). `riki_style`'s catalog is
`{glyphsBase, spriteBase, stored, theme, hidden, tiles}`: the core makes the style's `glyphs`
`<glyphsBase>/{fontstack}/{range}.pbf` and its `sprite` `<spriteBase>`, both absolute addresses of those files. A pinned
pack without them fails, as for the core, unless `RIKI_PACK_WITHOUT_CORE=1` (the specs put stand-ins in place), and the
deploy refuses such a zip like one without the core.

The API token (CloudKit Console, the container's API Access) needs two settings: **Sign-In Callback** set to
`postMessage`, and the site's origin (scheme, host and port) in its allowed origins, once per address. CloudKit JS keeps the sign-in in a cookie scoped to the page's path, so a site under `/editor/` and
its nested routes are worth checking in a real browser once, signing in on a nested screen and reloading it.

### Saved servers (item 346)

With a core from maps-core 565 on (`riki_servers`, `riki_server_layer`, `riki_server_layers`, `riki_server_file`), the
site lists the account's saved servers; renames, restyles, duplicates and deletes them; adds and removes layers typed
in by hand; shows a layer's page; adds their layers to a map; and imports and exports `.servson`, without header values.
An older module leaves Servers out. What reads a server's address is still the phone's: adding one by address or from a
website, its address, headers and login form, the preview, Test, Send to Servers and an API layer's look editor.

### Region packages (item 112)

A map whose style draws from Riki region data the browser does not hold says so over the map and in Edit map ("Download
Vysoké Tatry (263 MB) to see it on this map"); one tap fetches it. The browser never asks the packages' host itself: the
site's server is the one thing that fetches for it (the plan's "no relay", excepted for region packages only).

- **The server** (`server/Regions.php`, set up by `REGIONS_CATALOG`, an https address of maptiles' `maps.json`; unset, the routes
  answer 404 and the site offers no downloads). `GET <base>/regions/catalog.json` is the catalog, fetched by the server and
  kept in `cache/` beside the site for 15 minutes (asked again by its ETag, served stale when the host fails).
  `GET <base>/regions/file/<id>` streams that Drive file only if the id is a download id in the cached catalog, from
  `drive.usercontent.google.com/download?id=<id>&export=download&confirm=t`; GET and HEAD only, a `Range` header of the
  form `bytes=N-M` passed on and nothing else of the browser's, a web page from the host (Drive's quota or confirmation page)
  or a size other than the catalog's refused as a 502 whose JSON says why. It needs PHP's `allow_url_fopen`. Google Drive may
  throttle or refuse heavy downloads ("quota exceeded"); the page then says the host did not give the package, and the
  person can try again.
- **The browser** takes each piece's zip (the app reads `.aar`, which a browser cannot), unpacks it as it arrives with
  fflate and keeps its files in the origin's private file system (`navigator.storage.getDirectory()`, IndexedDB where
  there is none), asking the browser once to keep them. A package counts once its mark is written; a newer catalog build
  (`updated_ts`) is offered as an update and replaces the older only when whole; Remove frees it. No download ends before
  its byte count is the catalog's, which is how a page of the host's is told from a package.
- **The core** says what a style needs. `riki_style`'s catalog gains `stored: [{region, piece, version, files, contents}]`
  (`contents` is the package's `contents.json` text), and the style it answers names the region data it would draw from
  and the browser lacks in `metadata["riki:needs"]: [{region, piece}]`, `region` being the catalog's key (the app's
  `regionId`) and `piece` the key under its `maps`. For a stored package the style's sources are
  `pmtiles://riki-store/<region>/<piece>/<path in the zip>` and its sprite sheets
  `riki-store://<region>/<piece>/<path without extension>` (paths unencoded), which the page reads from where it keeps them.
  The pinned module does not do this yet; until it does a style carries no needs and the site shows no offer.

### Deploying it

A release carries only the app's `web-editor.zip`: this repository is public and maps-core is private, so no
release builds the core, packs the site or deploys it.
Actions › Deploy site › Run workflow (`.github/workflows/deploy-site.yml`, `scripts/deploy-site.sh`) puts a
release's `web-site.zip` on the PHP server over FTPS, for the older releases that have one.
Actions › Deploy latest › Run workflow (`.github/workflows/deploy-latest.yml`) skips the pins: it builds the core
from maps-core's newest commit and the words and glyphs from rikimaps' (or the newest on the branches it is given),
runs the unit tests with that core, packs `master` with them (`MAPS_CORE_REF` and `RIKIMAPS_REF`; `site.json` names
the commits as `core` and `app`) and deploys the zip. It cuts
no release, so the app keeps its bundle. It passes the core and the site between its jobs as artifacts, kept a
day, which anyone signed in to GitHub can download while this repository is public.
No step is left to do on the server: every deploy writes `config.php` itself, from the settings below, and
replaces the one there. The deploy generates it with `php` (`var_export`, so no setting can end up as code; the
workflow installs `php-cli`) and refuses to deploy when `ICLOUD_API_TOKEN` is empty, naming it. The CloudKit
environment is always `production`; there is no setting for it. There is no tiles host: Riki's region data comes
only from the packages `REGIONS_CATALOG` lists, and a `TILES_BASE` left on the environment is not read. The zip must
not carry a `config.php` of its own.

Upload order: new assets and the page's `out/` first, then `Site.php`, `Regions.php`, `config.example.php` and `.htaccess`, then
`config.php` (sent as `config.php.new` and renamed, so no request reads half of it), then `index.php` and
`site.json`, then the assets no page names any more. A request reaches the new entry point last, so it never meets
new code without its config, and a failed config upload stops the deploy with the old `index.php` still serving.
Afterwards the deploy reads `site.json` and `config.php` back and compares them.

Set it up once in Settings › Environments › `site`:

| Name | Kind | What |
|---|---|---|
| `FTPS_HOST` | secret | the server's host name |
| `FTPS_USER` | secret | the FTP account |
| `FTPS_PASSWORD` | secret | its password |
| `FTPS_DIR` | variable | the site's folder on the server, `/` when unset |
| `FTPS_PORT` | variable | `21` when unset (explicit FTPS) |
| `FTPS_CERT_NAME` | variable | a name the server's certificate holds, accepted in place of `FTPS_HOST`; `*.r5.websupport.sk` when unset |
| `ICLOUD_API_TOKEN` | variable (a secret works too) | the container's CloudKit JS API token; every browser sends it, so it is no secret; required |
| `ICLOUD_CONTAINER` | variable | `iCloud.com.rikimaps.rikimaps.maps` when unset |
| `SITE_URL` | variable | the site's address, whose `site.json` the server check reads; optional |
| `REGIONS_CATALOG` | variable | the region catalog (maptiles' `maps.json`), `https://…`, whose packages are Riki's region data; optional, and without it the site offers no region downloads and draws none |
| `RIKIMAPS_READ_TOKEN` | repository secret | reads the private rikimaps repository for the words and glyphs |

Until the three FTPS secrets are set, the deploy job says so and skips. The server's certificate must
be signed by a trusted authority and issued for `FTPS_HOST` or `FTPS_CERT_NAME`: shared hosting shows one
certificate for every site on the server, which never names the site's own host. Add required reviewers to the `site` environment to approve each
deploy by hand.

#### Checking the server

`.github/workflows/check-server.yml` runs `scripts/check-server.sh` each morning, by hand (Actions › Check
server › Run workflow), and as the deploy's step before it uploads anything. It checks, in order: that
`FTPS_HOST` resolves, that `FTPS_PORT` answers, that the certificate is issued for `FTPS_HOST` or `FTPS_CERT_NAME`
(naming the names it does hold when not), trusted and not expiring within 14 days (a warning), that `FTPS_USER` logs in
and can write and remove a file in `FTPS_DIR`, and, with `SITE_URL` set, which release the site serves (a warning when it serves none). Each
line reads `ok`, `warn`, `skip` or `FAIL`, and any `FAIL` fails the run, so GitHub mails it. Locally, with the
same variables set: `bash scripts/check-server.sh`.

What stays in CloudKit Console, for the container: Web Services on for it; the API token's **Sign-In Callback** set
to `postMessage` and the site's origin (scheme, host and port) among its allowed origins; the schema deployed to
Production, since the site always uses it.

## Layout

- `src/app`: the root layout, the one page, the stylesheet.
- `src/components`: the page in React; `edit/` is Edit map, `ui/` the small shared parts.
- `src/store/viewer.ts`: all state; it asks `@backend`, never `fetch`.
- `src/backend/types.ts`: the `Backend` every target answers; `src/lib/edit.ts`, the edits it takes.
- `src/targets/phone`: today's calls to the phone. `src/targets/web`: the site's: `config.ts`, `cloud.ts` (CloudKit JS, sign-in), `zones.ts` and
  `records.ts` (the zones' rows, kept in IndexedDB), `writes.ts` (a change saved with its change tags), `core.ts`
  (`riki-core.wasm`) and `backend.ts`. It reads and edits a map; the other writes wait for later steps.
- `server`: the site's `index.php`, `Site.php`, `Regions.php` and their PHPUnit tests.
- `src/map`: MapLibre, loaded on the client after the phone's words.
- `src/lib`: logic with no framework in it.
- `e2e`: browser specs and the stand-in phone, which must answer as the app's `PeerRouter` does.

MapLibre stays on 4.7.1 until an upgrade is checked against what the phone serves: one unknown
layer type or property stops a whole style loading (`src/lib/drawable.ts`).
