import { Circle } from "lucide-react";
import { describe, expect, it } from "vitest";

import type { Alerta } from "../alertas/tipos";
import { combinarManifiestos } from "./aportes";
import type { AporteDeModulo, ManifiestoModulo } from "./tipos";

function alerta(id: string): Alerta {
  return {
    id,
    regla: "finanzas.prueba",
    etiquetaRegla: "Prueba",
    modulo: "finanzas",
    severidad: "INFO",
    titulo: id,
    detalle: "",
    fecha: "2026-12-13",
    ruta: "/finanzas/cuentas-por-cobrar",
    permiso: "finanzas.cuentas-por-cobrar.ver",
  };
}

const finanzas: ManifiestoModulo = {
  id: "finanzas",
  nombre: "Finanzas",
  descripcion: "",
  icono: Circle,
  area: "Finanzas y SAT",
  esencial: false,
  requiere: [],
  soluciones: ["cuentas-por-cobrar-y-pagar"],
  navegacion: [
    {
      ruta: "/finanzas/cuentas-por-cobrar",
      etiqueta: "Cuentas por cobrar",
      icono: Circle,
      permiso: "finanzas.cuentas-por-cobrar.ver",
      solucion: "cuentas-por-cobrar-y-pagar",
    },
  ],
  recursos: [{ id: "cuentas-por-cobrar", etiqueta: "Cuentas", acciones: ["ver"] }],
  alertas: async () => [alerta("base")],
};

const aporteCobranza: AporteDeModulo = {
  modulo: "finanzas",
  soluciones: ["cobranza-automatica"],
  navegacion: [
    {
      ruta: "/finanzas/cobranza",
      etiqueta: "Cobranza",
      icono: Circle,
      permiso: "finanzas.cobranza.ver",
      solucion: "cobranza-automatica",
    },
  ],
  recursos: [{ id: "cobranza", etiqueta: "Cobranza", acciones: ["ver"] }],
  alertas: async () => [alerta("aporte")],
};

describe("combinarManifiestos", () => {
  it("sin aportes devuelve los mismos manifiestos", () => {
    expect(combinarManifiestos([finanzas], [])).toEqual([finanzas]);
  });

  it("un aporte agrega una pantalla y una solución y encadena sus alertas", async () => {
    const [combinado] = combinarManifiestos([finanzas], [aporteCobranza]);
    expect(combinado.navegacion.map((i) => i.ruta)).toEqual([
      "/finanzas/cuentas-por-cobrar",
      "/finanzas/cobranza",
    ]);
    expect(combinado.recursos.map((r) => r.id)).toEqual([
      "cuentas-por-cobrar",
      "cobranza",
    ]);
    expect(combinado.soluciones).toEqual([
      "cuentas-por-cobrar-y-pagar",
      "cobranza-automatica",
    ]);
    const alertas = await combinado.alertas?.();
    expect(alertas?.map((a) => a.id)).toEqual(["base", "aporte"]);
    expect(finanzas.navegacion).toHaveLength(1);
  });

  it("suma las autorizaciones de demostración", () => {
    const semilla = {
      sucursalId: "suc-001",
      tipo: "finanzas.prueba",
      titulo: "Prueba",
      detalle: "",
      origen: { id: "x", ruta: "/finanzas/cobranza", etiqueta: "X" },
      solicitadaPor: "usr-001",
      motivo: "",
      pasos: [],
      estado: "PENDIENTE" as const,
    };
    const [combinado] = combinarManifiestos(
      [{ ...finanzas, autorizacionesDemo: () => [semilla] }],
      [{ modulo: "finanzas", autorizacionesDemo: () => [semilla, semilla] }],
    );
    expect(combinado.autorizacionesDemo?.("2026-12-13")).toHaveLength(3);
  });

  it("un aporte a un módulo sin manifiesto lanza Error", () => {
    expect(() =>
      combinarManifiestos([finanzas], [{ ...aporteCobranza, modulo: "inmuebles" }]),
    ).toThrow(Error);
  });

  it("una ruta repetida lanza Error", () => {
    const aporte: AporteDeModulo = {
      ...aporteCobranza,
      navegacion: [{ ...finanzas.navegacion[0], permiso: "finanzas.cobranza.ver" }],
    };
    expect(() => combinarManifiestos([finanzas], [aporte])).toThrow(/ruta/);
  });

  it("un permiso repetido lanza Error", () => {
    const aporte: AporteDeModulo = {
      modulo: "finanzas",
      recursos: [{ id: "cuentas-por-cobrar", etiqueta: "Otra", acciones: ["ver"] }],
    };
    expect(() => combinarManifiestos([finanzas], [aporte])).toThrow(/permiso/);
  });

  it("dos aportes al mismo módulo suman tipos de autorización distintos", () => {
    const [combinado] = combinarManifiestos(
      [{ ...finanzas, tiposAutorizacion: { "finanzas.a": "A" } }],
      [
        { modulo: "finanzas", tiposAutorizacion: { "finanzas.b": "B" } },
        { modulo: "finanzas", tiposAutorizacion: { "finanzas.c": "C" } },
      ],
    );
    expect(combinado.tiposAutorizacion).toEqual({
      "finanzas.a": "A",
      "finanzas.b": "B",
      "finanzas.c": "C",
    });
  });

  it("un tipo de autorización repetido lanza Error", () => {
    expect(() =>
      combinarManifiestos(
        [{ ...finanzas, tiposAutorizacion: { "finanzas.a": "A" } }],
        [{ modulo: "finanzas", tiposAutorizacion: { "finanzas.a": "Otra" } }],
      ),
    ).toThrow(/tipo de autorización/);
    expect(() =>
      combinarManifiestos(
        [
          { ...finanzas, tiposAutorizacion: { "x.a": "A" } },
          {
            ...finanzas,
            id: "ventas",
            navegacion: [],
            recursos: [],
            tiposAutorizacion: { "x.a": "B" },
          },
        ],
        [],
      ),
    ).toThrow(/tipo de autorización/);
  });
});
