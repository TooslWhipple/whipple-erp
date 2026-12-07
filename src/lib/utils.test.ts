import { describe, expect, it } from "vitest";

import { cn } from "./utils";

describe("cn", () => {
  it("deja la última de dos clases de Tailwind en conflicto", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });

  it("ignora valores falsos", () => {
    expect(cn("texto", false, undefined, null, "otro")).toBe("texto otro");
  });
});
