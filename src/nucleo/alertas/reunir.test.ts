import { Circle } from "lucide-react";
import { beforeEach, describe, expect, it } from "vitest";

import type { Autorizacion } from "../autorizaciones/tipos";
import { prepararDatosDePrueba } from "../datos/pruebas";
import type { IdModulo, ManifiestoModulo } from "../modulos/tipos";

import {
  alertasAccesibles,
  alertasVisibles,
  apagarRegla,
  contarPendientes,
  prenderRegla,
  repoReglasApagadas,
  reunirAlertas,
} from "./reunir";
import type { Alerta } from "./tipos";

function alerta(parcial: Partial<Alerta> = {}): Alerta {
  return {
    id: "finanzas.regla:1",
    regla: "finanzas.regla",
    etiquetaRegla: "Regla",
    modulo: "finanzas",
    severidad: "ATENCION",
    titulo: "Aviso",
    detalle: "Detalle",
    fecha: "2026-12-01",
    ruta: "/finanzas/cuentas-por-cobrar",
    permiso: "finanzas.cuentas-por-cobrar.ver",
    ...parcial,
  };
}

function manifiesto(
  id: IdModulo,
  alertas: () => Promise<readonly Alerta[]>,
): ManifiestoModulo {
  return {
    id,
    nombre: id,
    descripcion: "",
    icono: Circle,
    area: "Plataforma",
    esencial: false,
    requiere: [],
    navegacion: [],
    recursos: [],
    soluciones: [],
    alertas,
  };
}

function autorizacion(parcial: Partial<Autorizacion>): Autorizacion {
  return {
    id: "aut-0001",
    folio: "AUT-2026-0001",
    creadoEn: "2026-12-07T09:00:00-06:00",
    actualizadoEn: "2026-12-07T09:00:00-06:00",
    sucursalId: "suc-001",
    tipo: "x.y",
    titulo: "T",
    detalle: "D",
    origen: { id: "o", ruta: "/o", etiqueta: "O" },
    solicitadaPor: "usr-otro",
    motivo: "M",
    pasos: [{ permiso: "x.autorizar", etiqueta: "Paso" }],
    estado: "PENDIENTE",
    ...parcial,
  };
}

beforeEach(() => {
  prepararDatosDePrueba();
});

describe("reunirAlertas", () => {
  it("un módulo que falla no impide ver las alertas de los demás y deja su fuente con error", async () => {
    const buena = alerta({ id: "finanzas.regla:1" });
    const modulos = [
      manifiesto("obra", async () => {
        throw new Error("se cayó");
      }),
      manifiesto("finanzas", async () => [buena]),
    ];
    const alertas = await reunirAlertas(modulos, ["obra", "finanzas"]);
    expect(alertas.map((a) => a.id)).toEqual([
      "finanzas.regla:1",
      "bandeja.fuente-con-error:obra",
    ]);
    const error = alertas[1];
    expect(error).toMatchObject({
      severidad: "INFO",
      ruta: "/bandeja/alertas",
      permiso: "bandeja.alertas.configurar",
      fecha: "2026-12-07",
    });
  });

  it("solo consulta los módulos activos y ordena por severidad y luego por fecha", async () => {
    const modulos = [
      manifiesto("finanzas", async () => [
        alerta({ id: "a", severidad: "INFO", fecha: "2026-12-01" }),
        alerta({ id: "b", severidad: "URGENTE", fecha: "2026-12-05" }),
        alerta({ id: "c", severidad: "ATENCION", fecha: "2026-12-03" }),
        alerta({ id: "d", severidad: "URGENTE", fecha: "2026-12-02" }),
      ]),
      manifiesto("obra", async () => [alerta({ id: "no" })]),
    ];
    const alertas = await reunirAlertas(modulos, ["finanzas"]);
    expect(alertas.map((a) => a.id)).toEqual(["d", "b", "c", "a"]);
  });
});

describe("alertasVisibles", () => {
  const rol = {
    id: "r",
    creadoEn: "",
    actualizadoEn: "",
    nombre: "R",
    descripcion: "",
    alcance: "SUCURSAL" as const,
    deSistema: false,
    permisos: ["finanzas.cuentas-por-cobrar.ver"],
    rutaInicial: "/",
  };

  it("filtra por permiso, sucursal y reglas apagadas", () => {
    const alertas = [
      alerta({ id: "ok" }),
      alerta({ id: "sin-permiso", permiso: "obra.control.ver" }),
      alerta({ id: "otra-sucursal", sucursalId: "suc-002" }),
      alerta({ id: "misma", sucursalId: "suc-001" }),
      alerta({ id: "apagada", regla: "finanzas.apagada" }),
    ];
    expect(
      alertasVisibles(alertas, rol, "suc-001", ["finanzas.apagada"]).map((a) => a.id),
    ).toEqual(["ok", "misma"]);
    expect(
      alertasVisibles(alertas, rol, null, ["finanzas.apagada"]).map((a) => a.id),
    ).toEqual(["ok", "otra-sucursal", "misma"]);
  });
});

describe("reglas apagadas", () => {
  it("apagar dos veces la misma regla deja una sola fila y prenderla la borra", async () => {
    await apagarRegla(alerta());
    await apagarRegla(alerta());
    const filas = await repoReglasApagadas.listarTodas();
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      regla: "finanzas.regla",
      etiquetaRegla: "Regla",
      modulo: "finanzas",
    });
    await prenderRegla("finanzas.regla");
    expect(await repoReglasApagadas.listarTodas()).toHaveLength(0);
  });
});

describe("contarPendientes", () => {
  const rol = { permisos: ["x.autorizar"] };
  const todas = () => true;

  it("suma por resolver, mis solicitudes y las alertas urgentes", () => {
    const autorizaciones = [
      autorizacion({ id: "por-resolver" }),
      autorizacion({
        id: "mia",
        solicitadaPor: "usr-yo",
        pasos: [{ permiso: "z", etiqueta: "P" }],
      }),
    ];
    const alertas = [
      alerta({ id: "u1", severidad: "URGENTE" }),
      alerta({ id: "u2", severidad: "URGENTE" }),
      alerta({ id: "a", severidad: "ATENCION" }),
    ];
    expect(
      contarPendientes({
        autorizaciones,
        alertas,
        usuarioId: "usr-yo",
        rol,
        esAccesible: todas,
      }),
    ).toBe(4);
  });

  it("una alerta cuya ruta no es accesible no se cuenta", () => {
    const alertas = [
      alerta({ id: "u1", severidad: "URGENTE", ruta: "/cerrada" }),
      alerta({ id: "u2", severidad: "URGENTE" }),
    ];
    const esAccesible = (ruta: string) => ruta !== "/cerrada";
    expect(alertasAccesibles(alertas, esAccesible).map((a) => a.id)).toEqual(["u2"]);
    expect(
      contarPendientes({ autorizaciones: [], alertas, usuarioId: "u", rol, esAccesible }),
    ).toBe(1);
  });
});
