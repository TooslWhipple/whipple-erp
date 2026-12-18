import { beforeEach, describe, expect, it } from "vitest";

import type { FacturaSat } from "@/modulos/finanzas";
import { MODULOS } from "@/modulos/registro";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sistemasEn } from "@/nucleo/modulos/fixtures-origen";
import { resolverRuta } from "@/nucleo/modulos/rutas";

import { cargarContextoFiscal, type ContextoFiscal } from "../datos/fiscal";
import { anomaliasDeCfdi, resumenFiscalDelMes } from "../dominio/fiscal";
import {
  HOY,
  RFC_EMPRESA,
  cfdiDistinto,
  textoDeRespuesta,
  unCfdi,
} from "../dominio/fixtures";
import { emparejar } from "../dominio/motor";
import { MAXIMO_DE_FILAS } from "../dominio/respuestas";
import { INTENCIONES_FISCALES } from "./intenciones";

function contexto(cfdi: readonly FacturaSat[]): ContextoFiscal {
  return {
    hoy: HOY,
    buzon: {
      cfdi,
      anomalias: anomaliasDeCfdi(cfdi, RFC_EMPRESA, () => true, HOY),
      resumen: resumenFiscalDelMes(cfdi, HOY),
    },
    faltantes: [],
  };
}

function responder(id: string, datos: ContextoFiscal) {
  const intencion = INTENCIONES_FISCALES.find((i) => i.id === id);
  if (!intencion) throw new Error(`No existe la intención ${id}`);
  return intencion.responder(datos);
}

const CON_TODAS_LAS_ANOMALIAS = contexto([
  cfdiDistinto(1, { total: 1200 }),
  cfdiDistinto(2, {
    uuid: "x-1",
    rfcEmisor: "OTR100101AB1",
    nombreEmisor: "Proveedor Dos",
  }),
  cfdiDistinto(3, { uuid: "x-1" }),
  cfdiDistinto(4, { iva: 150, total: 1150 }),
  cfdiDistinto(5, { estado: "NUEVA", fecha: "2026-11-01" }),
  cfdiDistinto(6, { estado: "NUEVA", fecha: "2026-12-05" }),
]);

describe("intenciones fiscales", () => {
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));

  it("son cinco, de los perfiles fiscal y dirección, en dos grupos", () => {
    expect(INTENCIONES_FISCALES.map((i) => [i.id, i.grupo])).toEqual([
      ["anomalias", "Revisión"],
      ["duplicados", "Revisión"],
      ["iva", "Impuestos"],
      ["sin-registrar", "Revisión"],
      ["proveedores", "Revisión"],
    ]);
    for (const { perfiles } of INTENCIONES_FISCALES) {
      expect(perfiles).toEqual(["FISCAL", "DIRECCION"]);
    }
  });

  it("cada pregunta sugerida se empareja con su propia intención", () => {
    for (const intencion of INTENCIONES_FISCALES) {
      expect(emparejar(intencion.pregunta, INTENCIONES_FISCALES)?.id).toBe(intencion.id);
    }
    expect(emparejar("¿cuánto iva pago?", INTENCIONES_FISCALES)?.id).toBe("iva");
    expect(emparejar("duplicados", INTENCIONES_FISCALES)?.id).toBe("duplicados");
  });

  it("las anomalías se agrupan por severidad y luego salen una por una", () => {
    const respuesta = responder("anomalias", CON_TODAS_LAS_ANOMALIAS);
    expect(respuesta.titulo).toBe("5 anomalías en 5 CFDI");
    expect(respuesta.filas.slice(0, 3)).toEqual([
      { etiqueta: "Severidad alta", valor: "3 anomalías", tono: "rojo" },
      { etiqueta: "Severidad media", valor: "1 anomalía", tono: "ambar" },
      { etiqueta: "Severidad baja", valor: "1 anomalía", tono: "azul" },
    ]);
    expect(respuesta.filas.slice(3).map((f) => f.tono)).toEqual([
      "rojo",
      "rojo",
      "rojo",
      "ambar",
      "azul",
    ]);
  });

  it("las anomalías salen todas, aunque pasen del tope de filas", () => {
    const cuantas = MAXIMO_DE_FILAS + 3;
    const respuesta = responder(
      "anomalias",
      contexto(Array.from({ length: cuantas }, (_, i) => cfdiDistinto(i, { total: 1 }))),
    );
    expect(respuesta.filas).toHaveLength(cuantas + 1);
  });

  it("los duplicados dicen cuántos UUID se repiten y en qué CFDI", () => {
    const respuesta = responder("duplicados", CON_TODAS_LAS_ANOMALIAS);
    expect(respuesta.titulo).toBe("1 UUID repetido en 2 CFDI");
    expect(respuesta.filas).toHaveLength(2);
    expect(responder("duplicados", contexto([unCfdi()])).resumen).toContain(
      "No hay CFDI duplicados",
    );
  });

  it("el IVA dice «a favor» cuando el acreditable supera al trasladado", () => {
    const aFavor = responder("iva", contexto([unCfdi()]));
    expect(aFavor.titulo).toBe("IVA estimado a favor: $160.00");
    expect(aFavor.resumen).toContain("no una declaración");
    const porPagar = responder(
      "iva",
      contexto([
        unCfdi({ tipo: "EMITIDA" }),
        cfdiDistinto(2, { iva: 100, estado: "NUEVA" }),
      ]),
    );
    expect(porPagar.titulo).toBe("IVA estimado por pagar: $160.00");
  });

  it("los CFDI en dólares se cuentan aparte, concordados", () => {
    const enDolares = (cuantos: number) =>
      Array.from({ length: cuantos }, (_, i) => cfdiDistinto(i, { moneda: "USD" }));
    expect(responder("iva", contexto([unCfdi(), ...enDolares(1)])).resumen).toContain(
      "1 CFDI en dólares queda fuera de la cuenta.",
    );
    const soloDolares = responder("iva", contexto(enDolares(2)));
    expect(soloDolares.resumen).toBe(
      "No hay CFDI en pesos este mes. 2 CFDI en dólares quedan fuera de la cuenta.",
    );
    expect(soloDolares.filas).toEqual([]);
  });

  it("por registrar salen todas las recibidas nuevas, con color las atrasadas", () => {
    const respuesta = responder("sin-registrar", CON_TODAS_LAS_ANOMALIAS);
    expect(respuesta.titulo).toBe("2 facturas recibidas por registrar");
    expect(respuesta.filas.map((f) => [f.etiqueta, f.tono])).toEqual([
      ["R-5 · Proveedor Uno", "azul"],
      ["R-6 · Proveedor Uno", undefined],
    ]);
  });

  it("los proveedores van de mayor a menor y, sin recibidos en el mes, lo dice", () => {
    const respuesta = responder("proveedores", CON_TODAS_LAS_ANOMALIAS);
    expect(respuesta.titulo).toBe("Proveedor Uno es tu principal proveedor del mes");
    expect(respuesta.filas.map((f) => f.etiqueta)).toEqual([
      "Proveedor Uno",
      "Proveedor Dos",
    ]);
    expect(
      responder("proveedores", contexto([unCfdi({ fecha: "2026-11-30" })])),
    ).toMatchObject({
      resumen: "No hay CFDI recibidos en pesos este mes.",
      filas: [],
    });
  });

  it("sin Buzón SAT todas dicen qué falta prender", () => {
    for (const { id } of INTENCIONES_FISCALES) {
      const respuesta = responder(id, { hoy: HOY, faltantes: ["buzon-sat"] });
      expect(respuesta.faltantes, id).toEqual(["Buzón SAT"]);
      expect(respuesta.resumen, id).toContain("«Buzón SAT»");
    }
  });

  it("cita pantallas del menú y no nombra un sistema de origen", async () => {
    for (const datos of [
      await cargarContextoFiscal(),
      CON_TODAS_LAS_ANOMALIAS,
      contexto([]),
    ]) {
      for (const intencion of INTENCIONES_FISCALES) {
        const respuesta = intencion.responder(datos);
        for (const { etiqueta, ruta } of respuesta.fuentes) {
          expect(resolverRuta(ruta, MODULOS)?.item, ruta).toMatchObject({
            etiqueta,
            ruta,
          });
        }
        expect(
          sistemasEn(`${intencion.pregunta}\n${textoDeRespuesta(respuesta)}`),
          intencion.id,
        ).toEqual([]);
      }
    }
  });
});
