import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetViewer } from "@/store/viewer";
import { AddLayer, addSources, STATION_EXAMPLE } from "./AddLayer";

beforeEach(() => resetViewer());
afterEach(cleanup);

describe("Weather stations in Add layer", () => {
  // 238 TestFlight AOh_: a row of its own, next to API, as the app lists it
  it("is offered after API", () => {
    const sources = addSources();
    if (sources.includes("api")) expect(sources.indexOf("stations")).toBe(sources.indexOf("api") + 1);
    else expect(sources).not.toContain("stations");
  });

  // 238 TestFlight AOh_: it opens the API part on LWD Tirol's network
  it("starts the API part from the example network", () => {
    render(<AddLayer source="stations" />);
    const fields = [...document.querySelectorAll("input")].map((field) => field.value);
    expect(fields).toContain(STATION_EXAMPLE);
  });

  // 238 API itself still starts empty
  it("leaves API's own address empty", () => {
    render(<AddLayer source="api" />);
    const fields = [...document.querySelectorAll("input")].map((field) => field.value);
    expect(fields).not.toContain(STATION_EXAMPLE);
  });
});
