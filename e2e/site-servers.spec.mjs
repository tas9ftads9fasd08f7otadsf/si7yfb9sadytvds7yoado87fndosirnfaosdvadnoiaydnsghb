import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { addFrom } from "./phone.mjs";
import { answerCoreWith, loadAccount, mockCloud, recordCoreCalls } from "./mock-cloud.mjs";

// 346 the site lists and changes the account's saved servers; reading an address stays on the phone
const [TILES, ESRI, SHOPS] = [1, 2, 3].map((each) => `0A000000-0000-4000-8000-00000000000${each}`);
const ZONE = "com.apple.coredata.cloudkit.zone";

/** `riki_servers` as a change answers it, over the recorded listing and the rows it was given. */
const changing = (listing) => `(request) => {
  const list = ${JSON.stringify(listing)};
  if (!request.action) return list;
  const at = list.servers.findIndex((each) => each.id === request.server);
  const server = list.servers[at];
  const id = request.rows.find((row) => row.entity === "ServerRecord" && row.fields.id === request.server).id;
  const change = (fields) => [{ entity: "ServerRecord", id, fields: { ...fields, updatedAt: 1790000000000 } }];
  const kept = () => change({ payload: JSON.stringify({ id: server.id, name: server.name, rows: server.rows.length }) });
  if (request.action === "edit") {
    server.name = request.query.name ?? server.name;
    return { ...list, write: kept() };
  }
  if (request.action === "duplicate") {
    const copy = { ...server, id: "0A000000-0000-4000-8000-00000000000C", name: server.name + " copy" };
    list.servers.push(copy);
    return { ...list, opened: copy.id, write: [{ entity: "ServerRecord", id: "server-copy",
      fields: { id: copy.id, rank: "d", schemaVersion: 1, payload: "{}", updatedAt: 1790000000000 } }] };
  }
  if (request.action === "delete") {
    list.servers.splice(at, 1);
    return { ...list, remove: [id] };
  }
  if (request.action === "add-layer") {
    server.rows.push({ kind: "layer", title: request.query.name, depth: 0, byHand: true, pick: { layer: "new" } });
  } else {
    server.rows = server.rows.filter((row) => row.pick.layer !== request.query.layer);
  }
  return { ...list, write: kept() };
}`;

/** The site signed in with the fixture's server rows in the account's mirror zone. */
async function open(page, { answers, path = "./" } = {}) {
  const { core } = await loadAccount();
  await answerCoreWith(page, "riki_servers", changing(core.riki_servers));
  return signedIn(page, answers, path);
}

async function signedIn(page, answers, path = "./") {
  const account = await loadAccount();
  const cloud = await mockCloud(page, { signedIn: true, answers: { ...account.core, ...answers } });
  for (const record of account.serverRecords) cloud.add("private", ZONE, record);
  await page.goto(path);
  await page.locator("#current .hero").waitFor();
  return { account, cloud };
}

async function openServer(page, id, part) {
  await page.locator("#railServers").click();
  await page.locator(`#viewServer_${id}`).click();
  await expect(page.locator("#serverLayers")).toBeVisible();
  if (part) await page.getByRole("tab", { name: part }).click();
}

async function openAddServers(page) {
  await page.locator("#editButton").click();
  await page.locator("#addLayer").click();
  await addFrom(page, "server");
  await expect(page.locator(`#addLayerPart [data-server="${TILES}"]`)).toBeVisible();
}

const modifies = (cloud) => cloud.asked.filter((each) => each.endpoint === "records/modify");
const operations = async (cloud) => {
  await expect.poll(() => modifies(cloud).length).toBe(1);
  return modifies(cloud)[0].body.operations;
};

test("the account's servers are listed, and one opens with nothing that reads an address", async ({ page }) => {
  await open(page);
  await openServer(page, ESRI);
  await expect(page.locator("#serverTitle")).toHaveText("Example Esri");
  await expect(page.locator('#serverLayers [data-row-kind="heading"]')).toHaveText("Transport");
  await page.getByRole("tab", { name: "General" }).click();
  await expect(page.locator("#serverGeneral")).toContainText("https://gis.example.org/arcgis/rest/services");
  for (const id of ["#serverForm", "#serverHeaders", "#serverLogin", "#serverFormSave"]) {
    await expect(page.locator(id)).toHaveCount(0);
  }
  await expect(page.locator("#serverCards [data-server-card]")).toHaveCount(3);
});

test("a server is renamed, and CloudKit gets its row's new payload", async ({ page }) => {
  const { cloud } = await open(page);
  await openServer(page, TILES, "General");
  await page.locator("#serverName").fill("Our tiles");
  await page.locator("#serverName").press("Enter");
  await expect(page.locator("#serverTitle")).toHaveText("Our tiles");
  const [update] = await operations(cloud);
  expect(update.operationType).toBe("update");
  expect(update.record.recordName).toBe("server-tiles");
  const payload = Buffer.from(update.record.fields.CD_payload.value, "base64").toString();
  expect(JSON.parse(payload).name).toBe("Our tiles");
});

test("a server is duplicated, and the copy opens on General", async ({ page }) => {
  const { cloud } = await open(page);
  await openServer(page, TILES, "General");
  await page.locator("#duplicateServer").click();
  await expect(page.locator("#serverTitle")).toHaveText("Example tiles copy");
  const [create] = await operations(cloud);
  expect([create.operationType, create.record.recordName]).toEqual(["create", "server-copy"]);
  expect(create.record.fields.CD_entityName.value).toBe("ServerRecord");
});

test("a server is deleted on a second press, and its row goes", async ({ page }) => {
  const { cloud } = await open(page);
  await openServer(page, TILES, "General");
  await page.locator("#deleteServer").click();
  await page.locator("#deleteServer").click();
  await expect(page.locator(`[data-server-card="${TILES}"]`)).toHaveCount(0);
  const [gone] = await operations(cloud);
  expect([gone.operationType, gone.record.recordName]).toEqual(["delete", "server-tiles"]);
});

test("a layer is typed in on a server and saved to its row", async ({ page }) => {
  const { cloud } = await open(page);
  await openServer(page, TILES);
  await page.locator("#serverNewLayerName").fill("Hills");
  await page.locator("#serverNewLayerAddress").fill("https://tiles.example.org/hills/{z}/{x}/{y}.png");
  await page.locator("#serverNewLayerAdd").click();
  await expect(page.locator("#serverLayers")).toContainText("Hills");
  const [update] = await operations(cloud);
  expect(update.record.recordName).toBe("server-tiles");
});

test("a layer typed in is removed from its server", async ({ page }) => {
  const { cloud } = await open(page);
  await openServer(page, SHOPS);
  await page.getByRole("button", { name: "Remove from this server Cafes" }).click();
  await expect(page.locator('#serverLayers [data-layer="cafes"]')).toHaveCount(0);
  const [update] = await operations(cloud);
  expect(update.record.recordName).toBe("server-shops");
});

test("an API layer's page shows its address and maps, with no connection or look editor", async ({ page }) => {
  await open(page);
  await openServer(page, SHOPS);
  await page.locator("#serverLayers").getByRole("button", { name: "Shops" }).click();
  await expect(page.locator("#serverLayerAddress")).toHaveText("https://api.example.org/shops.json");
  await expect(page.locator("#serverLayerMaps")).toContainText("High Tatras");
  await expect(page.locator("#serverLayerConnection")).toHaveCount(0);
  await expect(page.locator("#serverLookEditor")).toHaveCount(0);
});

test("a server is exported as the core's .servson", async ({ page }) => {
  const { account } = await open(page);
  await openServer(page, TILES, "Sharing");
  const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#exportServer").click()]);
  expect(download.suggestedFilename()).toBe(account.core.riki_server_file.name);
  expect(await readFile(await download.path(), "utf8")).toBe(account.core.riki_server_file.text);
});

test("a .servson picked in Add layer goes to the core with the account's rows", async ({ page }) => {
  const calls = await recordCoreCalls(page, ["riki_server_file"]);
  await open(page);
  await openAddServers(page);
  const text = '{"servers":[{"name":"Imported"}]}';
  await page
    .locator("#serversFile")
    .setInputFiles({ name: "a.servson", mimeType: "application/json", buffer: Buffer.from(text) });
  await expect.poll(async () => (await calls()).length).toBe(1);
  const [{ request }] = await calls();
  expect(request.text).toBe(text);
  expect(request.rows.filter((row) => row.entity === "ServerRecord")).toHaveLength(3);
});

test("a server's ticked layer is added to the map through the core", async ({ page }) => {
  const calls = await recordCoreCalls(page, ["riki_server_layers", "riki_apply"]);
  const { core } = await loadAccount();
  const { cloud } = await open(page, { answers: { riki_apply: core.riki_add_layer } });
  await openAddServers(page);
  for (const id of ["#addServer", "#serverAddress", "#serverKind", "#serverWebsite", "#serverNew"]) {
    await expect(page.locator(id)).toHaveCount(0);
  }
  await page.locator("#addLayerPart").getByRole("button", { name: /Roads/ }).click();
  await page.locator('#addLayerPart [data-tune="0"]').click();
  await expect(page.locator(".server-layer-page")).toBeVisible();
  await expect(page.locator("#serverLayerPreview")).toHaveCount(0);
  await page.locator("#addTunedServerLayer").click();
  await expect.poll(() => modifies(cloud).length).toBe(1);
  const [taken, applied] = await calls();
  expect(taken.request.picks).toEqual([{ layer: "0", service: "Transport/Roads" }]);
  expect(applied.request.layers).toEqual(core.riki_server_layers.layers);
});

test("a layer the core will not take says why, and nothing is saved", async ({ page }) => {
  const said = "Add this API layer in the app first.";
  const { cloud } = await open(page, { answers: { riki_server_layers: { refused: "notTaken", status: 409, said } } });
  await openAddServers(page);
  await page
    .locator("#addLayerPart")
    .getByRole("button", { name: /^Shops/ })
    .click();
  await page.locator("#addServerLayers").click();
  await expect(page.locator("#notice")).toHaveText(said);
  expect(modifies(cloud)).toHaveLength(0);
});

test("with no saved server, Maps says so and still offers import", async ({ page }) => {
  const { core } = await loadAccount();
  await mockCloud(page, { signedIn: true, answers: { ...core, riki_servers: { ...core.riki_servers, servers: [] } } });
  await page.goto("./");
  await page.locator("#current .hero").waitFor();
  await page.locator("#railServers").click();
  await expect(page.locator("#serverCards")).toContainText("No server saved yet.");
  await expect(page.locator("#serverCardsImport")).toBeVisible();
});

// 406: the site shows a credit but keeps no change of it, which only the phone carries into the maps' layers
test("a server's credits are read, and every layer joins a map the way picked", async ({ page }) => {
  const { core } = await loadAccount();
  const servers = structuredClone(core.riki_servers);
  const esri = servers.servers.find((each) => each.id === ESRI);
  esri.credit = { holder: "Example Roads", license: "CC BY 4.0" };
  esri.every = [
    { take: { id: "image", title: "Image", explains: "A picture." }, layers: ["0", "1"] },
    { take: { id: "live", title: "Live", explains: "Asked as the map moves." }, layers: ["0"] },
  ];
  const calls = await recordCoreCalls(page, ["riki_server_layers"]);
  // the site reads the map again from the rows it saved
  const { id } = core.riki_add_layer.write[0];
  await answerCoreWith(
    page,
    "riki_map",
    `({ rows }) => {
    const isSaved = rows.some((each) => each.id === ${JSON.stringify(id)});
    return isSaved ? ${JSON.stringify(core.riki_add_layer.map)} : ${JSON.stringify(core.riki_map)};
  }`,
  );
  await answerCoreWith(page, "riki_servers", `() => (${JSON.stringify(servers)})`);
  const { cloud } = await signedIn(page, { riki_apply: core.riki_add_layer });
  await openServer(page, ESRI, "General");
  await expect(page.locator("#serverCredits")).toContainText("Example Roads");
  await expect(page.locator("#serverCredits input")).toHaveCount(0);
  await page.getByRole("tab", { name: "Sharing" }).click();
  await expect(page.locator("#serverICloud")).toHaveCount(0);
  await page.getByRole("tab", { name: "Layers" }).click();
  await page.locator('#serverEveryTakes [data-take="live"]').click();
  await page.locator('#serverAddEvery [data-every-map]:not([data-every-map="new"])').first().click();
  await expect.poll(() => modifies(cloud).length).toBe(1);
  expect((await calls())[0].request.picks).toEqual([{ server: ESRI, layer: "0", take: "live" }]);
  await expect(page.locator("#serverEverySaid")).toHaveText("Layers added to “High Tatras”: 1.");
});
