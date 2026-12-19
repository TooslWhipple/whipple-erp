import type { Cliente } from "@/modulos/catalogos";
import { rentaVsMinimo, type ContratoRenta, type Local } from "@/modulos/inmuebles";
import type { Autorizacion } from "@/nucleo/autorizaciones";
import { diasEntre } from "@/nucleo/fechas";
import type { Usuario } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";

import { TODAS } from "../../dominio/ocupacion";
import type { RentaVsMinimo } from "../../dominio/rentas";
import type { Plaza } from "../../dominio/tipos";
import { DIAS_COTIZACION_POR_VENCER } from "../alertas";
import { TIPO_EXCEPCION } from "../dominio/excepcion";
import { mesesDeContrato } from "../dominio/contratos";
import {
  cotizacionAbierta,
  cotizacionesVisibles,
  nombreDestinatario,
} from "../dominio/cotizacion";
import type { CotizacionRenta, EstadoCotizacion } from "../dominio/tipos";

/* ------------------------------------------------------------ Cotizaciones */

export interface FilaCotizacion {
  cotizacion: CotizacionRenta;
  local: Local;
  plaza: Plaza;
  /** `undefined` si el cliente ya no está en el catálogo. */
  arrendatario: string | undefined;
  vendedor: string | undefined;
  /** La renta contra el mínimo vigente del local. */
  contraMinimo: RentaVsMinimo;
  /** Enviada y a 3 días o menos de vencer. */
  porVencer: boolean;
}

/** Filas de la lista; una cotización cuyo local o plaza ya no existe no se muestra. */
export function filasCotizaciones(
  cotizaciones: readonly CotizacionRenta[],
  locales: readonly Local[],
  plazas: readonly Plaza[],
  clientes: readonly Pick<Cliente, "id" | "nombre">[],
  usuarios: readonly Pick<Usuario, "id" | "nombre">[],
  hoy: FechaISO,
): FilaCotizacion[] {
  const localDe = new Map(locales.map((l) => [l.id, l]));
  const plazaDe = new Map(plazas.map((p) => [p.id, p]));
  return cotizaciones.flatMap((cotizacion) => {
    const local = localDe.get(cotizacion.localId);
    const plaza = local ? plazaDe.get(local.plazaId) : undefined;
    if (!local || !plaza) return [];
    const faltan = diasEntre(hoy, cotizacion.vigenteHasta);
    return [
      {
        cotizacion,
        local,
        plaza,
        arrendatario: nombreDestinatario(cotizacion.destinatario, clientes),
        vendedor: usuarios.find((u) => u.id === cotizacion.vendedorId)?.nombre,
        contraMinimo: rentaVsMinimo(cotizacion.rentaMensual, local.precioMinimo),
        porVencer:
          cotizacion.estado === "ENVIADA" &&
          faltan >= 0 &&
          faltan <= DIAS_COTIZACION_POR_VENCER,
      },
    ];
  });
}

export interface FiltroCotizaciones {
  estado: EstadoCotizacion | typeof TODAS;
  vendedorId: string;
}

export const FILTRO_INICIAL: FiltroCotizaciones = { estado: TODAS, vendedorId: TODAS };

export function hayFiltros(filtro: FiltroCotizaciones): boolean {
  return filtro.estado !== TODAS || filtro.vendedorId !== TODAS;
}

export function filtrarCotizaciones(
  filas: readonly FilaCotizacion[],
  filtro: FiltroCotizaciones,
): FilaCotizacion[] {
  return filas.filter(
    (f) =>
      (filtro.estado === TODAS || f.cotizacion.estado === filtro.estado) &&
      (filtro.vendedorId === TODAS || f.cotizacion.vendedorId === filtro.vendedorId),
  );
}

export interface IndicadoresCotizaciones {
  /** En borrador o enviadas. */
  abiertas: number;
  /** Abiertas con la renta bajo el mínimo. */
  bajoMinimo: number;
  porVencer: number;
  /** Renta mensual de las abiertas. */
  rentaEnNegociacion: number;
}

export function indicadoresCotizaciones(
  filas: readonly FilaCotizacion[],
): IndicadoresCotizaciones {
  const abiertas = filas.filter((f) => cotizacionAbierta(f.cotizacion));
  return {
    abiertas: abiertas.length,
    bajoMinimo: abiertas.filter((f) => f.contraMinimo.diferencia < 0).length,
    porVencer: filas.filter((f) => f.porVencer).length,
    rentaEnNegociacion: abiertas.reduce((s, f) => s + f.cotizacion.rentaMensual, 0),
  };
}

/* -------------------------------------------------------------- Excepciones */

export interface ImpactoExcepcion {
  /** Mínimo del local menos la renta autorizada. */
  mensual: number;
  /** Lo mensual por el plazo. */
  plazo: number;
}

/** Impacto de una excepción (decisión 9), con el mínimo vigente del local. */
export function impactoExcepcion(
  rentaAutorizada: number,
  minimo: number,
  plazoMeses: number,
): ImpactoExcepcion {
  const mensual = minimo - rentaAutorizada;
  return { mensual, plazo: mensual * plazoMeses };
}

export interface FilaExcepcion {
  autorizacion: Autorizacion;
  /** Folio y ruta de la cotización o del contrato de origen. */
  folio: string;
  ruta: string;
  local: Local;
  arrendatario: string | undefined;
  solicitante: string | undefined;
  /** Quien resolvió el paso de Dirección y el de Aplicación, si ya los resolvieron. */
  autorizo: string | undefined;
  aplico: string | undefined;
  minimo: number;
  renta: number;
  plazoMeses: number;
  impacto: ImpactoExcepcion;
}

/**
 * Filas de la vista Excepciones (decisión 9): las de las cotizaciones que el
 * usuario ve y, si ve todas, también las de renovaciones.
 */
export function filasExcepciones(entrada: {
  autorizaciones: readonly Autorizacion[];
  cotizaciones: readonly CotizacionRenta[];
  contratos: readonly ContratoRenta[];
  locales: readonly Local[];
  clientes: readonly Pick<Cliente, "id" | "nombre">[];
  usuarios: readonly Pick<Usuario, "id" | "nombre">[];
  usuarioId: string | undefined;
  veTodas: boolean;
}): FilaExcepcion[] {
  const { clientes, usuarios } = entrada;
  const nombre = (id: string | undefined) => usuarios.find((u) => u.id === id)?.nombre;
  const localDe = new Map(entrada.locales.map((l) => [l.id, l]));
  const cotizacionDe = new Map(
    cotizacionesVisibles(entrada.cotizaciones, entrada.usuarioId, entrada.veTodas).map(
      (c) => [c.id, c],
    ),
  );
  const contratoDe = new Map(
    (entrada.veTodas ? entrada.contratos : []).map((c) => [c.id, c]),
  );
  return entrada.autorizaciones
    .filter((a) => a.tipo === TIPO_EXCEPCION)
    .flatMap((autorizacion) => {
      const cotizacion = cotizacionDe.get(autorizacion.origen.id);
      const contrato = contratoDe.get(autorizacion.origen.id);
      const origen = cotizacion
        ? {
            localId: cotizacion.localId,
            folio: cotizacion.folio,
            ruta: `/inmuebles/cotizaciones/${cotizacion.folio}`,
            arrendatario: nombreDestinatario(cotizacion.destinatario, clientes),
            plazoMeses: cotizacion.plazoMeses,
          }
        : contrato
          ? {
              localId: contrato.localId,
              folio: contrato.folio,
              ruta: `/inmuebles/contratos/${contrato.folio}`,
              arrendatario: clientes.find((c) => c.id === contrato.clienteId)?.nombre,
              plazoMeses: mesesDeContrato(contrato),
            }
          : undefined;
      const local = origen ? localDe.get(origen.localId) : undefined;
      if (!origen || !local || autorizacion.importe === undefined) return [];
      const [direccion, aplicacion] = autorizacion.pasos;
      return [
        {
          autorizacion,
          folio: origen.folio,
          ruta: origen.ruta,
          local,
          arrendatario: origen.arrendatario,
          solicitante: nombre(autorizacion.solicitadaPor),
          autorizo:
            direccion.decision === "AUTORIZAR"
              ? nombre(direccion.resueltoPor)
              : undefined,
          aplico:
            aplicacion.decision === "AUTORIZAR"
              ? nombre(aplicacion.resueltoPor)
              : undefined,
          minimo: local.precioMinimo,
          renta: autorizacion.importe,
          plazoMeses: origen.plazoMeses,
          impacto: impactoExcepcion(
            autorizacion.importe,
            local.precioMinimo,
            origen.plazoMeses,
          ),
        },
      ];
    });
}
