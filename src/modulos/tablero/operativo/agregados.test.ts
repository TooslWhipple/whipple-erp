import { describe, expect, it } from "vitest";

import type { Alerta } from "@/nucleo/alertas/tipos";

import { etiquetaDeVencimiento, resumenDeTareas, tareasDelTablero } from "./agregados";

const HOY = "2026-01-16";

const MODULOS = [
  { id: "finanzas", nombre: "Finanzas" },
  { id: "obra", nombre: "Control de obra" },
  { id: "compras", nombre: "Compras" },
] as const;

function alerta(parcial: Partial<Alerta> & Pick<Alerta, "id">): Alerta {
  return {
    regla: "finanzas.cuenta-vencida",
    etiquetaRegla: "Cuenta vencida",
    modulo: "finanzas",
    severidad: "URGENTE",
    titulo: "Cuenta vencida",
    detalle: "CXC-0001",
    fecha: HOY,
    ruta: "/finanzas/cuentas-por-cobrar",
    permiso: "finanzas.cuentas-por-cobrar.ver",
    ...parcial,
  };
}

describe("tablero operativo", () => {
  it("una alerta del 3 de enero con hoy el 16 dice «Vencida hace 13 d»", () => {
    expect(etiquetaDeVencimiento("2026-01-03", HOY)).toBe("Vencida hace 13 d");
    expect(etiquetaDeVencimiento(HOY, HOY)).toBe("Vence hoy");
    expect(etiquetaDeVencimiento("2026-01-19", HOY)).toBe("Vence en 3 d");
  });

  it("una alerta informativa no entra a los grupos pero sí al total", () => {
    const alertas = [
      alerta({ id: "a" }),
      alerta({ id: "b", severidad: "INFO", modulo: "compras" }),
      alerta({ id: "c", severidad: "ATENCION" }),
    ];
    const grupos = tareasDelTablero(alertas, HOY, MODULOS);
    expect(grupos.map((g) => g.modulo)).toEqual(["finanzas"]);
    expect(grupos[0].nombre).toBe("Finanzas");
    expect(resumenDeTareas(grupos, alertas)).toEqual({
      urgentes: 1,
      atencion: 1,
      masAntigua: 0,
      total: 3,
    });
  });

  it("los grupos y sus tarjetas salen de la más vencida a la menos", () => {
    const alertas = [
      alerta({ id: "f1", fecha: "2026-01-10" }),
      alerta({ id: "f2", fecha: "2026-01-02" }),
      alerta({ id: "o1", modulo: "obra", fecha: "2025-12-20" }),
      alerta({ id: "c1", modulo: "compras", fecha: "2026-01-20" }),
    ];
    const grupos = tareasDelTablero(alertas, HOY, MODULOS);
    expect(grupos.map((g) => g.modulo)).toEqual(["obra", "finanzas", "compras"]);
    expect(grupos[1].tareas.map((t) => t.alerta.id)).toEqual(["f2", "f1"]);
    expect(grupos[2].tareas[0].etiqueta).toBe("Vence en 4 d");
    expect(resumenDeTareas(grupos, alertas).masAntigua).toBe(27);
  });

  it("dos alertas de la misma fecha conservan un orden estable", () => {
    const alertas = [
      alerta({ id: "z", fecha: "2026-01-05" }),
      alerta({ id: "m", fecha: "2026-01-05" }),
    ];
    const ida = tareasDelTablero(alertas, HOY, MODULOS);
    const vuelta = tareasDelTablero([...alertas].reverse(), HOY, MODULOS);
    expect(ida[0].tareas.map((t) => t.alerta.id)).toEqual(["m", "z"]);
    expect(vuelta[0].tareas.map((t) => t.alerta.id)).toEqual(["m", "z"]);
  });

  it("un módulo sin manifiesto usa su id como nombre", () => {
    const grupos = tareasDelTablero(
      [alerta({ id: "x", modulo: "personal" })],
      HOY,
      MODULOS,
    );
    expect(grupos[0].nombre).toBe("personal");
  });

  it("sin alertas el resumen trae ceros y masAntigua nulo", () => {
    const grupos = tareasDelTablero([], HOY, MODULOS);
    expect(grupos).toEqual([]);
    expect(resumenDeTareas(grupos, [])).toEqual({
      urgentes: 0,
      atencion: 0,
      masAntigua: null,
      total: 0,
    });
  });
});
