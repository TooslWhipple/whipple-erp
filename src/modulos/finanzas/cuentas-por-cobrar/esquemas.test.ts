import { describe, expect, it } from "vitest";

import { TASA_IVA } from "@/nucleo/dinero";

import { esquemaPago } from "../comun/esquemas";
import { MODO_MONTO_FIJO } from "../comun/iva";
import type { CuentaPorCobrar } from "../dominio/tipos";
import {
  cambiosDeCuentaPorCobrar,
  cuentaPorCobrarVacia,
  entradaDeCuentaPorCobrar,
  esquemaCuentaPorCobrar,
  esquemaSeguimiento,
  type CuentaPorCobrarFormulario,
} from "./esquemas";

const HOY = "2026-12-07";

const VALIDA: CuentaPorCobrarFormulario = {
  ...cuentaPorCobrarVacia(HOY),
  clienteId: "cli-0001",
  folio: "M-2026-0500",
  descripcion: "Mantenimiento",
  subtotal: 1000,
};

const EXISTENTES = [
  { id: "cxc-0001", folio: "M-2026-0001" },
  { id: "cxc-0002", folio: "M-2026-0002", cancelada: true },
];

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

describe("esquemaCuentaPorCobrar", () => {
  it("rechaza un folio repetido en la sucursal salvo el de la propia cuenta o uno cancelado", () => {
    const repetido = esquemaCuentaPorCobrar(EXISTENTES).safeParse({
      ...VALIDA,
      folio: "m-2026-0001",
    });
    expect(mensajes(repetido).folio).toBe(
      "Ya hay una cuenta por cobrar con ese folio en esta sucursal.",
    );
    expect(
      esquemaCuentaPorCobrar(EXISTENTES, "cxc-0001").safeParse({
        ...VALIDA,
        folio: "M-2026-0001",
      }).success,
    ).toBe(true);
    expect(
      esquemaCuentaPorCobrar(EXISTENTES).safeParse({ ...VALIDA, folio: "M-2026-0002" })
        .success,
    ).toBe(true);
  });

  it("pide cliente y subtotal, y no deja el vencimiento antes de la emisión", () => {
    const resultado = esquemaCuentaPorCobrar([]).safeParse({
      ...VALIDA,
      clienteId: "",
      subtotal: Number.NaN,
      fechaVencimiento: "2026-12-01",
    });
    const errores = mensajes(resultado);
    expect(errores.clienteId).toBe("Elige el cliente.");
    expect(errores.subtotal).toBe("Escribe el subtotal.");
  });

  it("el alta lleva el IVA como monto según el modo", () => {
    const validada = esquemaCuentaPorCobrar([]).parse(VALIDA);
    expect(entradaDeCuentaPorCobrar(validada)).toMatchObject({
      subtotal: 1000,
      iva: 160,
      origen: "MANUAL",
    });
    const fijo = esquemaCuentaPorCobrar([]).parse({
      ...VALIDA,
      modoIva: MODO_MONTO_FIJO,
      ivaMonto: 37.5,
    });
    expect(entradaDeCuentaPorCobrar(fijo).iva).toBe(37.5);
    expect(VALIDA.modoIva).toBe(String(TASA_IVA));
  });

  it("en una cuenta de otro módulo solo manda descripción, notas, categoría y vencimiento", () => {
    const venta = {
      id: "cxc-0003",
      origen: "FACTURA_VENTA",
      pagado: 0,
      subtotal: 1000,
      iva: 160,
    } as CuentaPorCobrar;
    const cambios = cambiosDeCuentaPorCobrar(
      esquemaCuentaPorCobrar([]).parse(VALIDA),
      venta,
    );
    expect(Object.keys(cambios).sort()).toEqual(
      ["categoriaId", "descripcion", "fechaVencimiento", "notas"].sort(),
    );
  });
});

describe("esquemaPago (cobro)", () => {
  const esquema = esquemaPago({
    saldo: 500,
    moneda: "MXN",
    fechaEmision: "2026-11-01",
    hoy: HOY,
    referenciaObligatoria: false,
  });
  const base = {
    monto: 200,
    fecha: HOY,
    metodo: "TRANSFERENCIA" as const,
    referencia: "",
    cuentaBancariaId: "",
    notas: "",
  };

  it("valida contra el saldo y no exige referencia", () => {
    expect(esquema.safeParse(base).success).toBe(true);
    expect(mensajes(esquema.safeParse({ ...base, monto: 500.01 })).monto).toContain(
      "pasa del saldo",
    );
    expect(mensajes(esquema.safeParse({ ...base, fecha: "2026-12-08" })).fecha).toBe(
      "La fecha no puede ser futura.",
    );
  });
});

describe("esquemaSeguimiento", () => {
  it("pide la descripción y no acepta una próxima fecha pasada", () => {
    const errores = mensajes(
      esquemaSeguimiento(HOY).safeParse({
        tipo: "LLAMADA",
        resultado: "PROMESA_DE_PAGO",
        descripcion: " ",
        proximaFecha: "2026-12-01",
      }),
    );
    expect(errores.descripcion).toBe("Escribe qué se habló o qué se acordó.");
    expect(errores.proximaFecha).toBe("La próxima fecha no puede ser anterior a hoy.");
  });
});
