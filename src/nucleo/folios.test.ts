import { describe, expect, it } from "vitest";

import { siguienteFolio } from "./folios";

describe("siguienteFolio", () => {
  it("empieza en 0001", () => {
    expect(siguienteFolio("COT", [], 2026)).toBe("COT-2026-0001");
  });

  it("sigue al mayor del mismo prefijo y año", () => {
    expect(siguienteFolio("COT", ["COT-2026-0006", "COT-2026-0002"], 2026)).toBe(
      "COT-2026-0007",
    );
    expect(siguienteFolio("PRY-MTY", ["PRY-MTY-2026-0002"], 2026)).toBe(
      "PRY-MTY-2026-0003",
    );
  });

  it("ignora otros prefijos y otros años", () => {
    expect(
      siguienteFolio("PRY-MTY", ["PRY-GDL-2026-0009", "PRY-MTY-2025-0005"], 2026),
    ).toBe("PRY-MTY-2026-0001");
  });
});
