import { beforeEach, describe, expect, it } from "vitest";

import type { CuentaPorCobrar } from "@/modulos/finanzas";
import {
  TIPO_ORIGEN_RENTA,
  semillaContratos,
  semillaLocales,
  semillaPlazas,
  type OcupacionMensual,
} from "@/modulos/inmuebles";
import { MODULOS } from "@/modulos/registro";
import type { ReporteProgramado } from "@/modulos/tablero";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sistemasEn } from "@/nucleo/modulos/fixtures-origen";
import { resolverRuta } from "@/nucleo/modulos/rutas";
import { solucionDe, type IdSolucion } from "@/nucleo/modulos/soluciones";
import { puede } from "@/nucleo/sesion/permisos";
import { semillaRoles } from "@/nucleo/sesion/semilla";

import { cargarContextoDePlazas, type ContextoDePlazas } from "../datos/plazas";
import { HOY, textoDeRespuesta } from "../dominio/fixtures";
import { emparejar, intencionesVisibles } from "../dominio/motor";
import { MAXIMO_DE_FILAS } from "../dominio/respuestas";
import { INTENCIONES_DE_PLAZAS, responderPlaza } from "./intenciones";

const plazas = semillaPlazas(HOY);
const locales = semillaLocales(HOY);
const contratos = semillaContratos(HOY);
const MOMENTO = "2026-12-01T06:00:00-06:00";

/** Doce meses de histórico por plaza: la ocupación sube un local por mes. */
function historicoDe(): OcupacionMensual[] {
  return plazas.flatMap((plaza) => {
    const suyos = locales.filter((l) => l.plazaId === plaza.id);
    const ocupados = suyos.filter((l) => l.estatus === "OCUPADO").length;
    return Array.from({ length: 12 }, (_, i) => ({
      id: `ocm-${plaza.id}-${i}`,
      sucursalId: plaza.sucursalId,
      plazaId: plaza.id,
      mes: `2026-${String(i + 1).padStart(2, "0")}`,
      locales: suyos.length,
      ocupados: Math.max(0, ocupados - (11 - i)),
      creadoEn: MOMENTO,
      actualizadoEn: MOMENTO,
    }));
  });
}

function cuentaDeRenta(
  contratoId: string,
  saldo: number,
  vence: string,
): CuentaPorCobrar {
  return {
    id: `cxc-${contratoId}-${vence}`,
    sucursalId: "suc-001",
    clienteId: "cli-0001",
    folio: "R-1",
    descripcion: "Renta",
    fechaEmision: "2026-11-01",
    fechaVencimiento: vence,
    subtotal: saldo,
    iva: 0,
    total: saldo,
    pagado: 0,
    saldo,
    moneda: "MXN",
    cancelada: false,
    origen: TIPO_ORIGEN_RENTA,
    origenId: `${contratoId}:${vence.slice(0, 7)}`,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

const PROGRAMADO: ReporteProgramado = {
  id: "rpg-0006",
  nombre: "Ocupación semanal de plazas",
  tipo: "ocupacion-semanal-plazas",
  frecuencia: "SEMANAL",
  diaDeSemana: 1,
  hora: "08:30",
  destinatarioIds: ["usr-001"],
  activo: true,
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

function contexto(parcial: Partial<ContextoDePlazas> = {}): ContextoDePlazas {
  const vigente = contratos.find((c) => c.estado === "VIGENTE");
  return {
    hoy: HOY,
    plazas,
    locales,
    contratos,
    historico: historicoDe(),
    conPrecios: true,
    cuentas: vigente
      ? [
          cuentaDeRenta(vigente.id, 12_000, "2026-11-05"),
          cuentaDeRenta(vigente.id, 8_000, "2026-12-20"),
        ]
      : [],
    programados: [PROGRAMADO],
    ...parcial,
  };
}

function responder(id: string, datos: ContextoDePlazas) {
  const intencion = INTENCIONES_DE_PLAZAS.find((i) => i.id === id);
  if (!intencion) throw new Error(`No existe la intención ${id}`);
  return intencion.responder(datos);
}

/** Lo que cada intención necesita apagado para no poder responder, y qué pide prender. */
const APAGADAS: readonly (readonly [string, Partial<ContextoDePlazas>, IdSolucion])[] = [
  ["ocupacion-por-plaza", { locales: undefined }, "plano-de-locales"],
  ["ocupacion-del-norte", { historico: undefined }, "erp-de-plazas"],
  ["locales-vacantes", { locales: undefined }, "plano-de-locales"],
  ["rentas-contra-minimo", { conPrecios: false }, "precios-y-reglas"],
  ["cartera-de-rentas", { cuentas: undefined }, "cobranza-de-rentas"],
  ["contratos-por-vencer", { contratos: undefined }, "erp-de-plazas"],
  ["reportes-de-plazas", { programados: undefined }, "reportes-programados"],
];

describe("intenciones del asistente de plazas", () => {
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));

  it("trae las siete preguntas en orden, todas del perfil de plazas", () => {
    expect(INTENCIONES_DE_PLAZAS.map((i) => i.id)).toEqual(APAGADAS.map(([id]) => id));
    expect(INTENCIONES_DE_PLAZAS.every((i) => i.perfiles?.join() === "PLAZAS")).toBe(
      true,
    );
  });

  it("cada pregunta sugerida se empareja con su propia intención y entiende preguntas libres", () => {
    for (const intencion of INTENCIONES_DE_PLAZAS) {
      expect(emparejar(intencion.pregunta, INTENCIONES_DE_PLAZAS)?.id).toBe(intencion.id);
    }
    const libre = (pregunta: string) => emparejar(pregunta, INTENCIONES_DE_PLAZAS)?.id;
    expect(libre("¿cuántos locales libres hay?")).toBe("locales-vacantes");
    expect(libre("tendencia de ocupación en Nuevo León")).toBe("ocupacion-del-norte");
    expect(libre("¿qué contratos hay que renovar?")).toBe("contratos-por-vencer");
  });

  it("con datos, cada intención responde con filas y cita su pantalla", () => {
    for (const intencion of INTENCIONES_DE_PLAZAS) {
      const respuesta = intencion.responder(contexto());
      expect(respuesta.filas.length, intencion.id).toBeGreaterThan(0);
      expect(respuesta.fuentes.length, intencion.id).toBeGreaterThan(0);
      expect(respuesta.faltantes, intencion.id).toEqual([]);
    }
  });

  it("la ocupación del norte da la serie completa de doce meses, sin tope", () => {
    const respuesta = responder("ocupacion-del-norte", contexto());
    expect(respuesta.filas).toHaveLength(12);
    expect(respuesta.filas[0].etiqueta).toBe("ene 2026");
    expect(respuesta.filas[11].etiqueta).toBe("dic 2026");
    expect(respuesta.resumen).toContain("Nuevo León y Coahuila");
    expect(respuesta.fuentes.map((f) => f.ruta)).toEqual(["/inmuebles/tablero-de-plaza"]);
    const progresos = respuesta.filas.map((f) => f.progreso ?? 0);
    expect(progresos[11]).toBeGreaterThan(progresos[0]);
  });

  it("la cartera suma las rentas y separa lo vencido", () => {
    const respuesta = responder("cartera-de-rentas", contexto());
    expect(respuesta.titulo).toBe("$20,000.00 de rentas por cobrar");
    expect(respuesta.resumen).toContain("$12,000.00 ya vencido en 1 cuenta");
    expect(respuesta.filas).toHaveLength(1);
    expect(respuesta.filas[0].tono).toBe("rojo");
  });

  it("los reportes de plazas enlazan a Reportes programados con o sin uno programado", () => {
    const con = responder("reportes-de-plazas", contexto());
    expect(con.filas[0]).toMatchObject({
      etiqueta: "Ocupación semanal de plazas",
      tono: "verde",
    });
    expect(con.filas[0].valor).toContain("Lunes");
    const sin = responder("reportes-de-plazas", contexto({ programados: [] }));
    expect(sin.filas).toEqual([]);
    expect(sin.fuentes.map((f) => f.ruta)).toEqual(["/tablero/programados"]);
  });

  it("con su fuente apagada, cada intención dice qué falta prender", () => {
    for (const [id, apagado, solucion] of APAGADAS) {
      const respuesta = responder(id, contexto(apagado));
      const { nombre } = solucionDe(solucion);
      expect(respuesta.faltantes, id).toEqual([nombre]);
      expect(respuesta.resumen, id).toContain(nombre);
      expect(respuesta.filas, id).toEqual([]);
    }
  });

  it("sin nada que contar lo dice, sin filas ni faltantes", () => {
    const vacio = contexto({
      plazas: [],
      locales: [],
      contratos: [],
      historico: [],
      cuentas: [],
      programados: [],
    });
    for (const intencion of INTENCIONES_DE_PLAZAS) {
      const respuesta = intencion.responder(vacio);
      expect(respuesta.resumen, intencion.id).not.toBe("");
      expect(respuesta.filas, intencion.id).toEqual([]);
      expect(respuesta.faltantes, intencion.id).toEqual([]);
    }
  });

  it("una pregunta que nombra una plaza la contesta para ella", () => {
    const plaza = plazas.find((p) => p.estatus === "EN_OPERACION");
    if (!plaza) throw new Error("La semilla no trae plazas en operación");
    const respuesta = responderPlaza(
      `¿cómo va ${plaza.nombre.toLowerCase()}?`,
      contexto(),
    );
    expect(respuesta?.titulo).toBe(plaza.nombre);
    expect(respuesta?.filas.map((f) => f.etiqueta)).toEqual([
      `${plaza.nombre} · ${plaza.ciudad}`,
      "Locales vacantes",
      "Contratos por vencer",
      "Rentas por cobrar",
    ]);
    expect(
      responderPlaza(plaza.nombre, contexto({ cuentas: undefined }))?.filas.map(
        (f) => f.etiqueta,
      ),
    ).not.toContain("Rentas por cobrar");
    const sinPalabraPlaza = plaza.nombre.replace(/^Plaza /, "");
    expect(responderPlaza(`ocupación de ${sinPalabraPlaza}`, contexto())?.titulo).toBe(
      plaza.nombre,
    );
    expect(responderPlaza("¿cómo va la ocupación?", contexto())).toBeUndefined();
    expect(
      responderPlaza(plaza.nombre, contexto({ locales: undefined }))?.faltantes,
    ).toEqual([solucionDe("plano-de-locales").nombre]);
  });

  it("sin el permiso de rentas no sugiere la cartera ni lee las cuentas", async () => {
    const roles = semillaRoles(HOY);
    const visibles = (rolId: string) => {
      const rol = roles.find((r) => r.id === rolId);
      return intencionesVisibles(INTENCIONES_DE_PLAZAS, "PLAZAS", (permiso) =>
        puede(rol, permiso),
      ).map((i) => i.id);
    };
    expect(visibles("rol-director")).toEqual(APAGADAS.map(([id]) => id));
    expect(visibles("rol-gerente-ventas")).not.toContain("cartera-de-rentas");
    expect(visibles("rol-gerente-ventas")).toHaveLength(APAGADAS.length - 1);
    expect((await cargarContextoDePlazas(false)).cuentas).toBeUndefined();
    expect((await cargarContextoDePlazas(true)).cuentas).toBeDefined();
  });

  it("con las semillas responde todo, cita pantallas del menú y no nombra un sistema de origen", async () => {
    const sembrado = await cargarContextoDePlazas(true);
    for (const intencion of INTENCIONES_DE_PLAZAS) {
      const respuesta = intencion.responder(sembrado);
      // La cartera de rentas nace de la tarea diaria de emisión, que aquí no corre.
      if (intencion.id !== "cartera-de-rentas") {
        expect(respuesta.filas.length, intencion.id).toBeGreaterThan(0);
      }
      if (intencion.id !== "ocupacion-del-norte") {
        expect(respuesta.filas.length, intencion.id).toBeLessThanOrEqual(
          MAXIMO_DE_FILAS + 1,
        );
      }
      for (const { etiqueta, ruta } of respuesta.fuentes) {
        expect(resolverRuta(ruta, MODULOS)?.item, ruta).toMatchObject({ etiqueta, ruta });
      }
      expect(sistemasEn(`${intencion.pregunta}\n${textoDeRespuesta(respuesta)}`)).toEqual(
        [],
      );
    }
    expect(responder("ocupacion-del-norte", sembrado).filas).toHaveLength(12);
  });
});
