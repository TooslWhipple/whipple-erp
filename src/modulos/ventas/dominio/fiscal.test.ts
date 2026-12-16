import { describe, expect, it } from "vitest";

import { datosFiscales } from "./fiscal";

const EMISION = "2026-12-01";

describe("datosFiscales", () => {
  it("persona moral con cobro pendiente: 601, PPD y 99", () => {
    const datos = datosFiscales(
      { tipoPersona: "MORAL" },
      { saldo: 500, fechaEmision: EMISION },
      [{ fecha: "2026-12-02" }],
    );
    expect(datos.usoCfdi).toBe("G03 Gastos en general");
    expect(datos.regimenReceptor.startsWith("601")).toBe(true);
    expect(datos.metodoPago).toBe("PPD");
    expect(datos.formaPago).toBe("99 Por definir");
  });

  it("persona física saldada el día de la emisión: 612, PUE y 03", () => {
    const datos = datosFiscales(
      { tipoPersona: "FISICA" },
      { saldo: 0, fechaEmision: EMISION },
      [{ fecha: EMISION }, { fecha: EMISION }],
    );
    expect(datos.regimenReceptor.startsWith("612")).toBe(true);
    expect(datos.metodoPago).toBe("PUE");
    expect(datos.formaPago).toBe("03 Transferencia");
  });

  it("saldada pero con un pago posterior a la emisión: PPD", () => {
    const datos = datosFiscales(
      { tipoPersona: "MORAL" },
      { saldo: 0, fechaEmision: EMISION },
      [{ fecha: EMISION }, { fecha: "2026-12-05" }],
    );
    expect(datos.metodoPago).toBe("PPD");
  });

  it("una factura cancelada conserva el uso G03", () => {
    const datos = datosFiscales({ tipoPersona: "MORAL" }, undefined, []);
    expect(datos.usoCfdi).toBe("G03 Gastos en general");
    expect(datos.metodoPago).toBe("PPD");
  });

  it("sin cliente, régimen, método y forma salen «—»", () => {
    const datos = datosFiscales(undefined, { saldo: 0, fechaEmision: EMISION }, []);
    expect(datos.usoCfdi).toBe("G03 Gastos en general");
    expect(datos.regimenReceptor).toBe("—");
    expect(datos.metodoPago).toBe("—");
    expect(datos.formaPago).toBe("—");
  });
});
