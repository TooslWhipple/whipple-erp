import type { SemillaAutorizacion } from "@/nucleo/autorizaciones/tipos";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import type { FechaISO } from "@/nucleo/tipos";

import { PREFIJO_FOLIO_ORDEN } from "../dominio/ordenes";
import { montoDeOrden, solicitudDeSobregiro } from "../dominio/presupuesto";
import type { CategoriaMantenimiento, EstatusOrden, TipoOrden } from "../dominio/tipos";

/*
 * Datos planos de la demostración del sobregiro (decisión 16). El manifiesto
 * importa este archivo para declarar la autorización de demostración, así que
 * no importa semillas, repositorios ni servicios; las semillas importan de
 * aquí el presupuesto y las órdenes del centro, y no los recalculan.
 */

/** Sucursal del centro de demostración (Matriz Monterrey). */
export const SUCURSAL_DEMO = "suc-001";
/** Quien pidió el sobregiro: el Jefe de mantenimiento. */
export const SOLICITANTE_DEMO = "usr-015";

/** El centro general de la matriz: queda en alerta y con un sobregiro pendiente. */
export const CENTRO_DEMO_ID = "cmt-0001";
export const CENTRO_DEMO_NOMBRE = "Mantenimiento general · Matriz Monterrey";
/** Presupuesto anual del centro de demostración. */
export const MONTO_PRESUPUESTO_DEMO = 180_000;

/** La orden sembrada que espera su autorización de sobregiro: la primera del módulo. */
export const ORDEN_DEMO_ID = "omt-0001";

/** Una orden del centro de demostración, con su desfase en días respecto a hoy. */
export interface OrdenDelCentroDemo {
  titulo: string;
  equipo: string;
  tipo: TipoOrden;
  categoria: CategoriaMantenimiento;
  estatus: EstatusOrden;
  desfaseDias: number;
  costoEstimado: number;
  costoReal?: number;
}

/** La orden que pasa el presupuesto: programada, aún sin iniciar. */
export const ORDEN_DEMO: OrdenDelCentroDemo = {
  titulo: "Reparación de transformador de la bodega central",
  equipo: "Transformador 150 kVA de la bodega central",
  tipo: "CORRECTIVO",
  categoria: "ELECTRICA",
  estatus: "PROGRAMADA",
  desfaseDias: 4,
  costoEstimado: 42_000,
};

/** Las demás órdenes del centro: cuentan en el presupuesto cualquier día del año. */
export const ORDENES_PREVIAS_DEMO: readonly OrdenDelCentroDemo[] = [
  {
    titulo: "Impermeabilización de la bodega central",
    equipo: "Azotea de la bodega central",
    tipo: "PREVENTIVO",
    categoria: "IMPERMEABILIZACION",
    estatus: "FINALIZADA",
    desfaseDias: -120,
    costoEstimado: 36_000,
    costoReal: 38_500,
  },
  {
    titulo: "Cambio de bomba de la cisterna",
    equipo: "Bomba de la cisterna de oficinas",
    tipo: "CORRECTIVO",
    categoria: "PLOMERIA",
    estatus: "FINALIZADA",
    desfaseDias: -75,
    costoEstimado: 41_000,
    costoReal: 46_200,
  },
  {
    titulo: "Servicio a los climas de oficinas",
    equipo: "Climas de oficinas centrales",
    tipo: "PREVENTIVO",
    categoria: "CLIMA",
    estatus: "FINALIZADA",
    desfaseDias: -40,
    costoEstimado: 30_000,
    costoReal: 29_800,
  },
  {
    titulo: "Pintura de fachada de oficinas",
    equipo: "Fachada de oficinas centrales",
    tipo: "PREVENTIVO",
    categoria: "PINTURA",
    estatus: "EN_PROCESO",
    desfaseDias: -6,
    costoEstimado: 24_000,
  },
  {
    titulo: "Inspección de tableros eléctricos",
    equipo: "Tableros de la bodega central",
    tipo: "INSPECCION",
    categoria: "ELECTRICA",
    estatus: "PROGRAMADA",
    desfaseDias: 12,
    costoEstimado: 18_500,
  },
];

/** Excedente de la orden de demostración: lo de todas las órdenes del centro menos el presupuesto. */
export const IMPORTE_SOBREGIRO_DEMO =
  [...ORDENES_PREVIAS_DEMO, ORDEN_DEMO].reduce((suma, o) => suma + montoDeOrden(o), 0) -
  MONTO_PRESUPUESTO_DEMO;

/** Folio de la orden de demostración: la primera del año. */
export function folioOrdenDemo(hoy: FechaISO): string {
  return siguienteFolio(PREFIJO_FOLIO_ORDEN, [], anioDe(hoy));
}

/** La autorización de sobregiro de demostración, PENDIENTE (el núcleo le pone id y folio). */
export function autorizacionesDemo(hoy: FechaISO): SemillaAutorizacion[] {
  const solicitud = solicitudDeSobregiro(
    { id: ORDEN_DEMO_ID, folio: folioOrdenDemo(hoy), titulo: ORDEN_DEMO.titulo },
    CENTRO_DEMO_NOMBRE,
    IMPORTE_SOBREGIRO_DEMO,
    "El transformador falló y la bodega opera con planta de emergencia; no puede esperar al próximo año.",
  );
  return [
    {
      ...solicitud,
      sucursalId: SUCURSAL_DEMO,
      solicitadaPor: SOLICITANTE_DEMO,
      estado: "PENDIENTE",
    },
  ];
}
