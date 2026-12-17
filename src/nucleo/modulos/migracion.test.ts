import { describe, expect, it } from "vitest";

import { MODULOS_ORIGINALES as MODULOS } from "@/modulos/pruebas";

import { migrarConfiguracion, normalizarConfiguracion } from "./migracion";
import { solucionesDePaquete } from "./paquetes";

const DIEZ = [
  "tablero",
  "proyectos",
  "obra",
  "finanzas",
  "ventas",
  "compras",
  "inventario",
  "contabilidad",
  "catalogos",
  "administracion",
];

describe("migración de la configuración", () => {
  it("un estado versión 1 con ocho módulos pasa a personalizado con sus soluciones base", () => {
    const v1 = {
      tema: "oscuro",
      densidad: "compacta",
      modulosActivos: DIEZ.filter((id) => id !== "proyectos" && id !== "obra"),
      perfil: "comercializadora",
    };
    expect(migrarConfiguracion(v1, 1, MODULOS)).toEqual({
      tema: "oscuro",
      densidad: "compacta",
      paquete: "personalizado",
      solucionesActivas: [
        "tablero-ejecutivo",
        "cuentas-por-cobrar-y-pagar",
        "buzon-sat",
        "ventas-y-crm",
        "compras",
        "inventario-y-almacenes",
        "contabilidad",
        "administracion-y-roles",
      ],
    });
  });

  it("un estado versión 1 con los diez módulos pasa al paquete completo", () => {
    const migrado = migrarConfiguracion({ modulosActivos: DIEZ }, 1, MODULOS);
    expect(migrado.paquete).toBe("completo");
  });

  it("un estado versión 2 no cambia", () => {
    const v2 = { paquete: "plazas", solucionesActivas: [] };
    expect(migrarConfiguracion(v2, 2, MODULOS)).toEqual(v2);
  });
});

describe("normalizarConfiguracion", () => {
  it("con un paquete elegido recalcula sus soluciones", () => {
    const normal = normalizarConfiguracion(
      { paquete: "distribuidora", solucionesActivas: ["tablero-ejecutivo"] },
      MODULOS,
    );
    expect(normal.paquete).toBe("distribuidora");
    expect(normal.solucionesActivas).toEqual(
      solucionesDePaquete("distribuidora", MODULOS),
    );
  });

  it("personalizado descarta ids desconocidos y agrega los esenciales", () => {
    const normal = normalizarConfiguracion(
      { paquete: "personalizado", solucionesActivas: ["no-existe", "buzon-sat"] },
      MODULOS,
    );
    expect(normal.paquete).toBe("personalizado");
    expect(normal.solucionesActivas).toEqual([
      "tablero-ejecutivo",
      "buzon-sat",
      "administracion-y-roles",
    ]);
  });

  it("personalizado con exactamente las soluciones de un paquete pasa a ese paquete", () => {
    const normal = normalizarConfiguracion(
      {
        paquete: "personalizado",
        solucionesActivas: solucionesDePaquete("completo", MODULOS),
      },
      MODULOS,
    );
    expect(normal.paquete).toBe("completo");
    expect(normal.solucionesActivas).toEqual(solucionesDePaquete("completo", MODULOS));
  });

  it("recalcula siempre modulosActivos", () => {
    const normal = normalizarConfiguracion(
      {
        paquete: "personalizado",
        solucionesActivas: ["buzon-sat"],
        modulosActivos: ["obra", "ventas"],
      },
      MODULOS,
    );
    expect(normal.modulosActivos).toEqual([
      "tablero",
      "finanzas",
      "catalogos",
      "administracion",
    ]);
  });

  it("sin estado guardado arranca con el paquete completo", () => {
    const normal = normalizarConfiguracion(undefined, MODULOS);
    expect(normal.paquete).toBe("completo");
    expect(normal.solucionesActivas).toEqual(solucionesDePaquete("completo", MODULOS));
    expect(normal.modulosActivos).toEqual(MODULOS.map((m) => m.id));
  });
});
