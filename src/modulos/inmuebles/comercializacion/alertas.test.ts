import { describe, expect, it } from "vitest";

import { crearContrato, crearLocal } from "../dominio/fixtures";
import { crearDesarrollo, crearLote } from "../terrenos/dominio/fixtures";
import {
  alertasApartadosDeLoteVencidos,
  alertasContratosEnFirma,
  alertasCotizacionesPorVencer,
  alertasDesarrollosAtrasados,
} from "./alertas";
import { crearCotizacion } from "./dominio/fixtures";

const HOY = "2026-12-13";

describe("alertas de comercialización", () => {
  it("un contrato con actualizadoEn de hace 10 días en firma genera alerta y uno con 2 no", () => {
    const atorado = crearContrato({
      id: "ctr-a",
      folio: "CTR-2026-0010",
      estado: "EN_FIRMA",
      sucursalId: "suc-002",
      actualizadoEn: "2026-12-03T10:00:00-06:00",
    });
    const reciente = crearContrato({
      id: "ctr-b",
      estado: "EN_FIRMA",
      actualizadoEn: "2026-12-11T10:00:00-06:00",
    });
    const alertas = alertasContratosEnFirma([atorado, reciente], HOY);
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({
      regla: "inmuebles.contrato-en-firma",
      severidad: "ATENCION",
      permiso: "inmuebles.contratos.firmar",
      ruta: "/inmuebles/contratos/CTR-2026-0010",
      sucursalId: "suc-002",
    });
  });

  it("una cotización enviada a 3 días o menos de vencer avisa con su permiso, ruta y sucursal", () => {
    const local = crearLocal({ id: "loc-1", codigo: "A-01" });
    const porVencer = crearCotizacion({
      id: "cre-a",
      folio: "CRE-2026-0031",
      vigenteHasta: "2026-12-16",
      sucursalId: "suc-002",
    });
    const lejana = crearCotizacion({ id: "cre-b", vigenteHasta: "2026-12-17" });
    const vencida = crearCotizacion({ id: "cre-c", vigenteHasta: "2026-12-12" });
    const borrador = crearCotizacion({
      id: "cre-d",
      estado: "BORRADOR",
      vigenteHasta: HOY,
    });
    const alertas = alertasCotizacionesPorVencer(
      [porVencer, lejana, vencida, borrador],
      [local],
      HOY,
    );
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({
      severidad: "ATENCION",
      permiso: "inmuebles.contratos.generar",
      ruta: "/inmuebles/cotizaciones/CRE-2026-0031",
      sucursalId: "suc-002",
    });
  });

  it("un desarrollo en rojo es URGENTE y un apartado de lote vencido es ATENCION, con la ruta del desarrollo", () => {
    const atrasado = crearDesarrollo({
      id: "des-9",
      sucursalId: "suc-002",
      avancePct: 10,
      fechaObjetivo: "2026-12-01",
    });
    const [desarrollo] = alertasDesarrollosAtrasados([atrasado, crearDesarrollo()], HOY);
    expect(desarrollo).toMatchObject({
      severidad: "URGENTE",
      permiso: "inmuebles.terrenos.ver",
      ruta: "/inmuebles/terrenos/des-9",
      sucursalId: "suc-002",
    });
    const vencido = crearLote({ estado: "APARTADO", apartadoHasta: "2026-12-10" });
    const vigente = crearLote({ id: "lot-2", estado: "APARTADO", apartadoHasta: HOY });
    const lotes = alertasApartadosDeLoteVencidos(
      [vencido, vigente],
      [crearDesarrollo()],
      HOY,
    );
    expect(lotes).toHaveLength(1);
    expect(lotes[0]).toMatchObject({
      severidad: "ATENCION",
      permiso: "inmuebles.lotes.operar",
      ruta: "/inmuebles/terrenos/des-1",
      sucursalId: "suc-001",
    });
  });
});
