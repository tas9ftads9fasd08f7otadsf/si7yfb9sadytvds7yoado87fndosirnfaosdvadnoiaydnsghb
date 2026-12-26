import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import account from "../e2e/fixtures/cloud-account.json";
import { fakeCoreWasm } from "../e2e/fake-core.mjs";
import {
  CONTRACT,
  SCRATCH,
  SIZE_BUDGET,
  SOURCE,
  checkoutFor,
  checkoutProblem,
  cloneSteps,
  pinFor,
  readPin,
  sha256Of,
  sizes,
  smoke,
  sourceFor,
  stepLine,
  swiftBuildArgs,
  builtModule,
  verifyPinned,
  verifySize,
  verifySum,
  wasmOptArgs,
} from "./build-core.mjs";

const shimArgs = vi.hoisted(() => []);
vi.mock("@bjorn3/browser_wasi_shim", async (original) => {
  const real = await original();
  class Recorded extends real.WASI {
    constructor(...made) {
      shimArgs.push(made[0]);
      super(...made);
    }
  }
  return { ...real, WASI: Recorded };
});

// 396 bug: binaryen 132 wrote imports in a form node and browsers refuse to compile
describe("the module wasm-opt writes", () => {
  it("compiles with two imports of one module", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "wasm-opt-"));
    const [built, wasm] = [path.join(dir, "built.wasm"), path.join(dir, "small.wasm")];
    const imports = [2, 1, 0x6d, 1, 0x61, 0, 0, 1, 0x6d, 1, 0x62, 0, 0];
    const exports = [2, 1, 0x61, 0, 0, 1, 0x62, 0, 1];
    const sections = [1, 4, 1, 0x60, 0, 0, 2, imports.length, ...imports, 7, exports.length, ...exports];
    writeFileSync(built, Uint8Array.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...sections]));
    execFileSync(path.join("node_modules", ".bin", "wasm-opt"), wasmOptArgs(built, wasm));
    const module = await WebAssembly.compile(readFileSync(wasm));
    expect(WebAssembly.Module.imports(module).map((each) => each.name)).toEqual(["a", "b"]);
  }, 60_000);
});

// 88 the pieces of the core's build that need no Swift
describe("the pin", () => {
  it("is nothing while no commit is pinned", () => {
    expect(readPin({ ref: null, sha256: null })).toEqual({ ref: null, sha256: null });
    expect(readPin(undefined)).toEqual({ ref: null, sha256: null });
    expect(readPin({ ref: "abc123", sha256: "f".repeat(64) })).toEqual({ ref: "abc123", sha256: "f".repeat(64) });
  });

  // 96 bug: the asked ref kept the pinned sum, so another commit's module was always refused
  it("drops the pinned sum for another commit and keeps it for the pinned one, short or full", () => {
    const pinned = { ref: "b60e9e4c95a00d747580d89a777fdc34818324ff", sha256: "f".repeat(64) };
    expect(pinFor(pinned, "0123456789abcdef0123456789abcdef01234567")).toEqual({
      ref: "0123456789abcdef0123456789abcdef01234567",
      sha256: null,
    });
    expect(pinFor(pinned, undefined)).toEqual(pinned);
    expect(pinFor(pinned, "b60e9e4c95")).toEqual(pinned);
    expect(pinFor(pinned, pinned.ref)).toEqual(pinned);
    expect(pinFor(undefined, "abc123")).toEqual({ ref: "abc123", sha256: null });
  });

  // 228 the module is where SwiftPM says, as 6.4.1 moved it from 6.2's folder
  it("finds the module in the folder swift build prints", () => {
    const bin = "/tmp/riki-core-build/build/wasm32-unknown-wasip1/release";
    expect(builtModule(`warning: one\n${bin}\n`)).toBe(`${bin}/riki-core.wasm`);
  });

  // 218, 228 the contract is maps-core's Wasm/README.md, on Swift 6.4.1
  it("names the contract maps-core documents: the package, the product, both downloads and their sums", () => {
    expect(CONTRACT.package).toBe("Wasm");
    expect(CONTRACT.product).toBe("riki-core");
    expect(CONTRACT.sdk.id).toBe("swift-6.4.1-RELEASE_wasm");
    expect(CONTRACT.sdk.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(CONTRACT.toolchain.sha256).toMatch(/^[0-9a-f]{64}$/);
    // 158 rikimaps 3560 lists riki_people, 175 3650 riki_switches, 176 3651 riki_export; others are refused
    // 195 rikimaps 3731's module lists the ten calls 3671 to 3702 added, which the site does not ask yet
    // 209 rikimaps 3774's module adds riki_layer_options, which the site asks since 207
    // 243 bug: maps-core 35's module lists riki_details, which core.ts asks, so the smoke refused it
    // 275 maps-core 113's module adds six calls the site does not ask yet, which the smoke refused
    // 353 maps-core 565's module adds the four calls of the saved servers, which core.ts asks since 346
    expect(CONTRACT.calls).toHaveLength(32);
    expect(CONTRACT.calls.slice(-11)).toEqual([
      "riki_details",
      "riki_show_when",
      "riki_ruled_count",
      "riki_asset_uses",
      "riki_asset_rename",
      "riki_asset_delete",
      "riki_picture",
      "riki_servers",
      "riki_server_layer",
      "riki_server_layers",
      "riki_server_file",
    ]);
  });
});

// 99 bug: the pinned sum came from one machine, and GitHub's runner built other bytes from the same commit
describe("the build's flags", () => {
  it("keep paths out of the module: no debug info, and a scratch that does not move with the checkout", () => {
    const here = swiftBuildArgs("/home/runner/work/site/maps-core");
    const there = swiftBuildArgs("/Users/someone/maps-core");
    expect(here).toContain("--swift-sdk");
    expect(here.join(" ")).toContain("-debug-info-format none");
    // 178 PeerWebArrange.swift.o's .swift_modhash differed between two builds of one commit
    expect(here.join(" ")).toContain("-Xswiftc -Xfrontend -Xswiftc -disable-incremental-llvm-codegen");

    // 218 maps-core's checkout builds as /maps-core
    expect(here.join(" ")).toContain("-file-prefix-map -Xswiftc /home/runner/work/site/maps-core=/maps-core");
    expect(here[here.indexOf("--scratch-path") + 1]).toBe(`${SCRATCH}/build`);
    // 228 Swift 6.4.1 defaults to Swift Build, whose layout the sums were not made on
    expect(here.join(" ")).toContain("--build-system native");
    expect(there[there.indexOf("--scratch-path") + 1]).toBe(here[here.indexOf("--scratch-path") + 1]);
  });
});

describe("checksums", () => {
  it("takes a download whose sum is the pinned one and fails, naming both, on another", () => {
    const bytes = Buffer.from("abc");
    expect(sha256Of(bytes)).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(() => verifySum(bytes, sha256Of(bytes), "the SDK")).not.toThrow();
    expect(() => verifySum(bytes, "0".repeat(64), "the SDK")).toThrow(/the SDK is ba7816.*pinned sha256 is 0{64}/);
  });

  // 218 the pin is mapsCore's
  it("holds a module to mapsCore.sha256 once there is one", () => {
    expect(() => verifyPinned("a".repeat(64), null)).not.toThrow();
    expect(() => verifyPinned("a".repeat(64), "a".repeat(64))).not.toThrow();
    expect(() => verifyPinned("a".repeat(64), "b".repeat(64))).toThrow("mapsCore.sha256");
  });

  // 156 the module weighed 12.2 MB brotli while it carried ICU's language data
  it("holds the module to its budget, which a module with ICU's data is over", () => {
    expect(() => verifySize({ raw: 13_127_197, brotli: 3_508_066 })).not.toThrow();
    expect(() => verifySize({ raw: 44_707_889, brotli: 12_150_233 })).toThrow(/over the budget of 6000000.*ICU/);
    expect(SIZE_BUDGET).toBe(6_000_000);
    expect(() => verifySize({ raw: 10, brotli: 11 }, 10)).toThrow("11 bytes brotli");
  });

  // 269 at 4,967,482 bytes after maps-core 107, the module could not grow under 5 MB
  it("lets the module grow half a megabyte past 5 MB", () => {
    expect(() => verifySize({ raw: 13_127_197, brotli: 5_500_000 })).not.toThrow();
  });

  it("counts a module's bytes raw and brotli", () => {
    const size = sizes(Buffer.alloc(10_000));
    expect(size.raw).toBe(10_000);
    expect(size.brotli).toBeLessThan(100);
  });
});

describe("the maps-core checkout's commit", () => {
  const checkout = (git) => {
    const dir = mkdtempSync(path.join(tmpdir(), "maps-core-"));
    mkdirSync(path.join(dir, CONTRACT.package), { recursive: true });
    writeFileSync(path.join(dir, CONTRACT.package, "Package.swift"), "// package");
    if (git) mkdirSync(path.join(dir, ".git"));
    return dir;
  };

  it("is taken at the pinned commit, by a short or a full sha", () => {
    expect(checkoutProblem(checkout(true), "abc1234", () => "abc1234def5678")).toBeNull();
    expect(checkoutProblem(checkout(true), "abc1234def5678", () => "abc1234def5678")).toBeNull();
  });

  it("is refused at another commit, naming both", () => {
    expect(checkoutProblem(checkout(true), "abc1234", () => "fff9999")).toMatch(
      /is at fff9999, but mapsCore.ref pins abc1234/,
    );
  });

  it("is refused without the core's package, and an export without git cannot be told from the pin", () => {
    expect(checkoutProblem(mkdtempSync(path.join(tmpdir(), "nothing-")), "abc")).toMatch(/no Wasm\/Package.swift/);
    expect(checkoutProblem(checkout(false), "abc")).toBeNull();
  });
});

describe("the module loaded as the site loads it", () => {
  const calls = account.core.riki_version.calls;
  const notReady = Object.fromEntries(calls.map((name) => [name, { refused: "coreNotReady", call: name }]));

  it("is accepted with every call ready, as the stand-in core has them", async () => {
    expect((await smoke(fakeCoreWasm(account.core))).version).toBe("0.1.0");
  });

  it("is accepted where the calls that are not ready answer coreNotReady", async () => {
    const bytes = fakeCoreWasm({ ...notReady, riki_version: { ...account.core.riki_version, ready: [] } });
    expect((await smoke(bytes)).ready).toEqual([]);
  });

  it("is refused where a call that is not ready answers something else", async () => {
    const bytes = fakeCoreWasm({ riki_version: { ...account.core.riki_version, ready: [] } });
    await expect(smoke(bytes)).rejects.toThrow(/riki_maps answered .* where its rules are not in yet/);
  });

  // 155 riki_maps answers for real once listed as ready, loaded with argv[0] as the site loads it
  it("is refused where riki_maps is listed as ready but refuses, and given its name as argv[0]", async () => {
    const version = { ...account.core.riki_version, ready: ["riki_maps"] };
    const refusing = fakeCoreWasm({ ...notReady, riki_version: version });
    await expect(smoke(refusing)).rejects.toThrow("riki_maps is listed as ready but lists no maps");
    const listing = fakeCoreWasm({ ...notReady, riki_maps: account.core.riki_maps, riki_version: version });
    expect((await smoke(listing)).ready).toEqual(["riki_maps"]);
    expect(shimArgs.at(-1)).toEqual(["riki-core"]);
  });

  it("is refused when it lists other calls than the site asks, or says no version", async () => {
    await expect(
      smoke(fakeCoreWasm({ riki_version: { version: "0.1.0", calls: ["riki_maps"], ready: [] } })),
    ).rejects.toThrow("it lists the calls");
    await expect(smoke(fakeCoreWasm({ riki_version: { version: "x", calls, ready: calls } }))).rejects.toThrow(
      "riki_version says",
    );
  });
});

// 218 maps-core is the module's only source; rikimaps keeps the words, glyphs and sprite
describe("the source the pin names", () => {
  const maps = { ref: "def5678", sha256: "b".repeat(64) };

  it("is maps-core, with its package, names and asked ref", () => {
    const { source, pin } = sourceFor({ mapsCore: maps, rikimaps: { ref: "abc1234" } });
    expect(source).toBe(SOURCE);
    expect(pin).toEqual(maps);
    expect(source).toMatchObject({ package: "Wasm", dirEnv: "MAPS_CORE_DIR", refEnv: "MAPS_CORE_REF" });
    expect(sourceFor({ mapsCore: maps }, { MAPS_CORE_REF: "0123abc" }).pin).toEqual({ ref: "0123abc", sha256: null });
    expect(sourceFor({}, { MAPS_CORE_REF: "0123abc" }).pin).toEqual({ ref: "0123abc", sha256: null });
  });

  it("fails while no maps-core commit is named, and on a rikiCore pin left behind", () => {
    expect(() => sourceFor({})).toThrow("pins no mapsCore.ref and MAPS_CORE_REF is not set");
    expect(() => sourceFor({ mapsCore: { ref: "" } })).toThrow("pins no mapsCore.ref");
    expect(() => sourceFor({ rikiCore: { ref: "abc" }, mapsCore: maps })).toThrow("still pins rikiCore");
  });

  it("maps the checkout to its fixed name, so a module's bytes do not move with the path", () => {
    expect(swiftBuildArgs("/elsewhere").join(" ")).toContain("/elsewhere=/maps-core");
  });

  it("takes the maps-core checkout only with Wasm/Package.swift, at its pin", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "maps-core-"));
    expect(checkoutProblem(dir, "abc")).toMatch(/no Wasm\/Package.swift/);
    mkdirSync(path.join(dir, "Wasm"));
    writeFileSync(path.join(dir, "Wasm", "Package.swift"), "// package");
    mkdirSync(path.join(dir, ".git"));
    expect(checkoutProblem(dir, "abc", () => "abc999")).toBeNull();
    expect(checkoutProblem(dir, "abc", () => "fff999")).toMatch("but mapsCore.ref pins abc");
  });
});

describe("the maps-core checkout", () => {
  const source = SOURCE;
  const pin = { ref: "def5678", sha256: null };
  const token = "ghs_secretToken123";

  it("is MAPS_CORE_DIR when set, cloning nothing", () => {
    const run = vi.fn();
    expect(checkoutFor(source, pin, { MAPS_CORE_DIR: "/m", MAPS_CORE_TOKEN: token }, run)).toBe("/m");
    expect(run).not.toHaveBeenCalled();
    expect(() => checkoutFor(source, pin, {}, run)).toThrow("neither MAPS_CORE_DIR nor MAPS_CORE_TOKEN is set");
  });

  it("is cloned at the pin with the token, which no argument and no log line carries", () => {
    const run = vi.fn();
    const dir = checkoutFor(source, pin, { MAPS_CORE_TOKEN: token }, run);
    const steps = run.mock.calls.map(([step]) => step);
    expect(steps.map((step) => step.args.slice(-4))).toEqual([
      ["init", "--quiet", dir],
      ["--depth", "1", "https://github.com/nakedearth-maps/app-core.git", "def5678"],
      ["checkout", "--quiet", "--detach", "FETCH_HEAD"],
    ]);
    const basic = Buffer.from(`x-access-token:${token}`).toString("base64");
    expect(steps[1].env.GIT_CONFIG_VALUE_0).toBe(`AUTHORIZATION: basic ${basic}`);
    expect(steps[1].env.GIT_TERMINAL_PROMPT).toBe("0");
    for (const step of cloneSteps(source, pin.ref, dir, token)) {
      expect(stepLine(step)).toMatch(/^git /);
      expect(stepLine(step)).not.toContain(token);
      expect(stepLine(step)).not.toContain(basic);
    }
  });
});
