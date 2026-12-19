import { afterEach, describe, expect, it } from "vitest";

import { storeConfiguracion } from "./configuracion";
import { solucionPrendida } from "./solucion-prendida";

describe("solucionPrendida", () => {
  const original = storeConfiguracion.getState().solucionesActivas;
  afterEach(() => storeConfiguracion.setState({ solucionesActivas: original }));

  it("dice si la solución está entre las activas, y vuelve a lo de antes al restaurar", async () => {
    expect(await solucionPrendida("cobranza-automatica")).toBe(
      original.includes("cobranza-automatica"),
    );
    storeConfiguracion.setState({ solucionesActivas: ["ventas-y-crm"] });
    expect(await solucionPrendida("ventas-y-crm")).toBe(true);
    expect(await solucionPrendida("cobranza-automatica")).toBe(false);
    storeConfiguracion.setState({ solucionesActivas: original });
    expect(await solucionPrendida("ventas-y-crm")).toBe(
      original.includes("ventas-y-crm"),
    );
  });
});
