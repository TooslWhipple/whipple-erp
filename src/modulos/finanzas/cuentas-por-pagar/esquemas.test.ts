import { describe, expect, it } from "vitest";

import { esquemaPago } from "../comun/esquemas";
import type { CuentaPorPagar } from "../dominio/tipos";
import {
  cambiosDeCuentaPorPagar,
  cuentaPorPagarVacia,
  entradaDeCuentaPorPagar,
  esquemaCuentaPorPagar,
  type CuentaPorPagarFormulario,
} from "./esquemas";

const HOY = "2026-12-07";

const EXISTENTES = [
  { id: "cxp-0001", folio: "F-100", proveedorId: "prov-0001" },
  { id: "cxp-0002", folio: "F-200", proveedorId: "prov-0002" },
];

const VALIDA: CuentaPorPagarFormulario = {
  ...cuentaPorPagarVacia(HOY),
  proveedorId: "prov-0001",
  folio: "F-300",
  descripcion: "Concreto premezclado",
  subtotal: 5000,
  clasificacion: "MATERIALES",
};

function mensajes(resultado: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return Object.fromEntries(
    (resultado.error?.issues ?? []).map((issue) => [
      String(issue.path[0]),
      issue.message,
    ]),
  );
}

describe("esquemaCuentaPorPagar", () => {
  it("rechaza un folio repetido para el mismo proveedor", () => {
    const resultado = esquemaCuentaPorPagar(EXISTENTES).safeParse({
      ...VALIDA,
      folio: "f-100",
    });
    expect(mensajes(resultado).folio).toBe(
      "Este proveedor ya tiene una cuenta con ese folio en la sucursal.",
    );
  });

  it("acepta el mismo folio con otro proveedor y el propio al editar", () => {
    expect(
      esquemaCuentaPorPagar(EXISTENTES).safeParse({ ...VALIDA, folio: "F-200" }).success,
    ).toBe(true);
    expect(
      esquemaCuentaPorPagar(EXISTENTES, "cxp-0001").safeParse({
        ...VALIDA,
        folio: "F-100",
      }).success,
    ).toBe(true);
  });

  it("el alta lleva proveedor, clasificación e IVA como monto", () => {
    const validada = esquemaCuentaPorPagar(EXISTENTES).parse(VALIDA);
    expect(entradaDeCuentaPorPagar(validada)).toMatchObject({
      proveedorId: "prov-0001",
      clasificacion: "MATERIALES",
      subtotal: 5000,
      iva: 800,
    });
    const sinClasificacion = esquemaCuentaPorPagar([]).parse({
      ...VALIDA,
      clasificacion: "",
    });
    expect(entradaDeCuentaPorPagar(sinClasificacion).clasificacion).toBeUndefined();
  });

  it("en una cuenta de orden de compra no manda importes, proveedor ni clasificación", () => {
    const orden = { origen: "ORDEN_COMPRA", pagado: 0 } as CuentaPorPagar;
    const cambios = cambiosDeCuentaPorPagar(
      esquemaCuentaPorPagar([]).parse(VALIDA),
      orden,
    );
    expect(Object.keys(cambios).sort()).toEqual(
      ["categoriaId", "descripcion", "fechaVencimiento", "notas"].sort(),
    );
  });
});

describe("pago a proveedor", () => {
  const esquema = esquemaPago({
    saldo: 1000,
    moneda: "MXN",
    fechaEmision: "2026-11-01",
    hoy: HOY,
    referenciaObligatoria: true,
  });
  const base = {
    monto: 400,
    fecha: HOY,
    metodo: "TRANSFERENCIA" as const,
    referencia: "SPEI 1234567",
    cuentaBancariaId: "",
    notas: "",
  };

  it("un pago sin referencia se rechaza", () => {
    expect(esquema.safeParse(base).success).toBe(true);
    expect(mensajes(esquema.safeParse({ ...base, referencia: "  " })).referencia).toBe(
      "Escribe la referencia del pago (folio SPEI, número de cheque…).",
    );
  });

  it("no acepta una fecha anterior a la emisión", () => {
    expect(mensajes(esquema.safeParse({ ...base, fecha: "2026-10-31" })).fecha).toBe(
      "La fecha no puede ser anterior a la emisión de la cuenta.",
    );
  });
});
