import { describe, expect, it } from "vitest";

import { semillaClientes } from "@/modulos/catalogos";
import { ENLACES_DEMO, semillaContratos, semillaLocales } from "@/modulos/inmuebles";
import { anioDe } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { mesesDeContrato } from "../dominio/contratos";
import {
  apartadoVencido,
  detalleExcepcion,
  tituloExcepcion,
} from "../dominio/cotizacion";
import { TIPO_EXCEPCION } from "../dominio/excepcion";
import type { CotizacionRenta, EstadoCotizacion } from "../dominio/tipos";
import {
  EXCEPCIONES_DEMO,
  RESOLUTOR_APLICACION,
  RESOLUTOR_DIRECCION,
  SUCURSAL_DEMO,
  autorizacionesDemo,
  folioDemo,
} from "./demo";
import { semillaCotizaciones } from "./semillas";

const HOY = "2026-12-13";
const FECHAS: readonly FechaISO[] = ["2026-01-02", "2026-06-30", HOY, "2027-03-01"];

function contar(cotizaciones: readonly CotizacionRenta[], estado: EstadoCotizacion) {
  return cotizaciones.filter((c) => c.estado === estado).length;
}

describe.each(FECHAS)("semilla de cotizaciones con hoy %s", (hoy) => {
  const cotizaciones = semillaCotizaciones(hoy);
  const locales = new Map(semillaLocales(hoy).map((l) => [l.id, l]));
  const contratos = semillaContratos(hoy);

  it("es determinista, trae 20 cotizaciones y cabe en el tope de filas", () => {
    expect(semillaCotizaciones(hoy)).toEqual(cotizaciones);
    expect(cotizaciones).toHaveLength(20);
    expect(cotizaciones.length).toBeLessThanOrEqual(300);
    expect(new Set(cotizaciones.map((c) => c.id)).size).toBe(20);
  });

  it("los folios son CRE-AAAA-NNNN y no se repiten", () => {
    for (const c of cotizaciones) expect(c.folio).toMatch(/^CRE-\d{4}-\d{4}$/);
    expect(new Set(cotizaciones.map((c) => c.folio)).size).toBe(20);
  });

  it("reparte los estados: 7 con contrato generado y las demás en borrador, enviadas o canceladas", () => {
    expect(contar(cotizaciones, "CONTRATO_GENERADO")).toBe(7);
    expect(contar(cotizaciones, "BORRADOR")).toBe(5);
    expect(contar(cotizaciones, "ENVIADA")).toBe(5);
    expect(contar(cotizaciones, "CANCELADA")).toBe(3);
  });

  it("las enlazadas coinciden en local, cliente y términos con los contratos de 04", () => {
    for (const enlace of ENLACES_DEMO) {
      const cotizacion = cotizaciones.find((c) => c.id === enlace.cotizacionId);
      const contrato = contratos.find((c) => c.id === enlace.contratoId);
      expect(contrato?.cotizacionId).toBe(enlace.cotizacionId);
      expect(cotizacion).toMatchObject({
        estado: "CONTRATO_GENERADO",
        localId: contrato?.localId,
        sucursalId: contrato?.sucursalId,
        destinatario: { tipo: "CLIENTE", clienteId: contrato?.clienteId },
        rentaMensual: contrato?.rentaMensual,
        depositoMeses: contrato?.depositoMeses,
        mesesGracia: contrato?.mesesGracia,
        inicioContrato: contrato?.inicio,
        reglaPactada: contrato?.reglaPactada,
      });
      expect(cotizacion?.plazoMeses).toBe(
        contrato ? mesesDeContrato(contrato) : undefined,
      );
      expect(cotizacion?.apartadoHasta).toBeUndefined();
    }
  });

  it("solo las dos de demo.ts están bajo el mínimo, con su id, su folio y su título", () => {
    const bajoMinimo = cotizaciones.filter(
      (c) => c.rentaMensual < (locales.get(c.localId)?.precioMinimo ?? 0),
    );
    expect(bajoMinimo.map((c) => c.id)).toEqual(
      EXCEPCIONES_DEMO.map((e) => e.cotizacionId),
    );
    for (const excepcion of EXCEPCIONES_DEMO) {
      const cotizacion = cotizaciones.find((c) => c.id === excepcion.cotizacionId);
      const local = locales.get(excepcion.localId);
      expect(local?.estatus).toBe("DISPONIBLE");
      expect(local?.precioMinimo).toBeGreaterThan(excepcion.rentaMensual);
      expect(cotizacion).toMatchObject({
        folio: folioDemo(excepcion, hoy),
        localId: excepcion.localId,
        vendedorId: excepcion.vendedorId,
        rentaMensual: excepcion.rentaMensual,
        plazoMeses: excepcion.plazoMeses,
        sucursalId: SUCURSAL_DEMO,
      });
      if (!local) continue;
      expect(excepcion.titulo).toBe(
        tituloExcepcion(
          local.codigo,
          excepcion.prospecto.nombre,
          excepcion.rentaMensual,
          local.precioMinimo,
        ),
      );
      expect(excepcion.detalle).toBe(
        detalleExcepcion(
          excepcion.rentaMensual,
          local.precioMinimo,
          excepcion.plazoMeses,
        ),
      );
    }
    expect(folioDemo(EXCEPCIONES_DEMO[0], hoy)).toBe(`CRE-${anioDe(hoy)}-0001`);
  });

  it("las propias van sobre locales disponibles; las enviadas tienen su apartado vencido", () => {
    const enlazadas = new Set(ENLACES_DEMO.map((e) => e.cotizacionId));
    const propias = cotizaciones.filter((c) => !enlazadas.has(c.id));
    for (const cotizacion of propias) {
      expect(locales.get(cotizacion.localId)?.estatus).toBe("DISPONIBLE");
    }
    for (const enviada of propias.filter((c) => c.estado === "ENVIADA")) {
      expect(apartadoVencido(enviada, `${hoy}T08:00:00-06:00`)).toBe(true);
    }
  });

  it("el expediente pide documentos de clientes que existen en el catálogo", () => {
    const clientes = new Set(semillaClientes(hoy).map((c) => c.id));
    for (const c of cotizaciones) {
      if (c.destinatario.tipo === "CLIENTE") {
        expect(clientes.has(c.destinatario.clienteId)).toBe(true);
      }
      for (const documento of c.expediente) expect(documento.adjunto).toBeUndefined();
    }
  });
});

describe("autorizaciones de demostración", () => {
  const autorizaciones = autorizacionesDemo(HOY);
  const cotizaciones = semillaCotizaciones(HOY);

  it("una ya aplicada por dos personas distintas y otra que espera a Dirección", () => {
    expect(autorizaciones.map((a) => a.estado)).toEqual(["AUTORIZADA", "PENDIENTE"]);
    const [aplicada, pendiente] = autorizaciones;
    expect(aplicada.pasos.map((p) => p.resueltoPor)).toEqual([
      RESOLUTOR_DIRECCION,
      RESOLUTOR_APLICACION,
    ]);
    expect(pendiente.pasos.every((p) => p.decision === undefined)).toBe(true);
  });

  it("el importe es la renta, el solicitante es su vendedor y el origen es su cotización", () => {
    for (const autorizacion of autorizaciones) {
      const cotizacion = cotizaciones.find((c) => c.id === autorizacion.origen.id);
      expect(autorizacion.tipo).toBe(TIPO_EXCEPCION);
      expect(autorizacion.sucursalId).toBe(cotizacion?.sucursalId);
      expect(autorizacion.importe).toBe(cotizacion?.rentaMensual);
      expect(autorizacion.solicitadaPor).toBe(cotizacion?.vendedorId);
      expect([RESOLUTOR_DIRECCION, RESOLUTOR_APLICACION]).not.toContain(
        autorizacion.solicitadaPor,
      );
      expect(autorizacion.origen).toEqual({
        id: cotizacion?.id,
        ruta: `/inmuebles/cotizaciones/${cotizacion?.folio}`,
        etiqueta: cotizacion?.folio,
      });
    }
  });
});
