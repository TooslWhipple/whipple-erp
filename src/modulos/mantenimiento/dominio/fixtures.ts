import type { FacturaSat } from "@/modulos/finanzas";
import type { Autorizacion } from "@/nucleo/autorizaciones";

import { PASO_SOBREGIRO, TIPO_AUTORIZACION_SOBREGIRO } from "./presupuesto";
import type {
  Activo,
  IngresoATaller,
  OrdenDeMantenimiento,
  PlanPreventivo,
  Sede,
  TipoDeEquipo,
} from "./tipos";

/** Constructores de datos mínimos para las pruebas del módulo de mantenimiento. */

const MOMENTO = "2026-01-01T09:00:00-06:00";

const BASE = {
  sucursalId: "suc-001",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

/** Orden correctiva programada de 10,000 en el centro `cmt-1`. */
export function crearOrden(
  parcial: Partial<OrdenDeMantenimiento> = {},
): OrdenDeMantenimiento {
  return {
    ...BASE,
    id: "omt-1",
    folio: "OM-2026-0001",
    centroId: "cmt-1",
    equipo: "Equipo de prueba",
    titulo: "Orden de prueba",
    descripcion: "",
    tipo: "CORRECTIVO",
    categoria: "MECANICA",
    estatus: "PROGRAMADA",
    fechaProgramada: "2026-06-15",
    costoEstimado: 10_000,
    evidenciaAntes: [],
    evidenciaDespues: [],
    ...parcial,
  };
}

/** Autorización de sobregiro PENDIENTE de la orden `omt-1`, pedida por `usr-015`. */
export function crearAutorizacion(parcial: Partial<Autorizacion> = {}): Autorizacion {
  return {
    ...BASE,
    id: "aut-1",
    folio: "AUT-2026-0001",
    tipo: TIPO_AUTORIZACION_SOBREGIRO,
    titulo: "Sobregiro",
    detalle: "",
    importe: 5_000,
    origen: { id: "omt-1", ruta: "/mantenimiento/ordenes?id=omt-1", etiqueta: "OM" },
    solicitadaPor: "usr-015",
    motivo: "Prueba",
    pasos: [{ ...PASO_SOBREGIRO }],
    estado: "PENDIENTE",
    ...parcial,
  };
}

/** Plan activo del centro `cmt-1` que toca en marzo y septiembre. */
export function crearPlan(parcial: Partial<PlanPreventivo> = {}): PlanPreventivo {
  return {
    ...BASE,
    id: "ppv-1",
    centroId: "cmt-1",
    titulo: "Plan de prueba",
    categoria: "CLIMA",
    meses: [3, 9],
    costoEstimado: 4_000,
    activo: true,
    ...parcial,
  };
}

/** Tipo de equipo simple, con tarifa y sin componentes. */
export function crearTipo(parcial: Partial<TipoDeEquipo> = {}): TipoDeEquipo {
  return {
    id: "teq-1",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    clave: "GEN",
    nombre: "Generador",
    familia: "GENERACION",
    tarifaDiaria: 1_000,
    componentes: [],
    ...parcial,
  };
}

/** Activo disponible en el almacén `sed-a`, zona Norte. */
export function crearActivo(parcial: Partial<Activo> = {}): Activo {
  return {
    ...BASE,
    id: "act-1",
    serie: "GEN-0001",
    tipoClave: "GEN",
    descripcion: "Generador de prueba",
    fechaCompra: "2024-03-01",
    zona: "Norte",
    ubicacion: { tipo: "ALMACEN", id: "sed-a", nombre: "Almacén A" },
    estatus: "DISPONIBLE",
    movimientos: [],
    ...parcial,
  };
}

/** Taller `sed-t` de la zona Norte. */
export function crearSede(parcial: Partial<Sede> = {}): Sede {
  return {
    ...BASE,
    id: "sed-t",
    nombre: "Taller T",
    tipo: "TALLER",
    zona: "Norte",
    responsable: "Responsable",
    contacto: "+52 81 0000 0000",
    ...parcial,
  };
}

/** Ingreso abierto del activo `act-1` al taller `sed-t`. */
export function crearIngreso(parcial: Partial<IngresoATaller> = {}): IngresoATaller {
  return {
    ...BASE,
    id: "itl-1",
    activoId: "act-1",
    sedeId: "sed-t",
    fechaEntrada: "2026-12-01",
    motivo: "Falla",
    ...parcial,
  };
}

/** Factura recibida nueva del Buzón SAT. */
export function crearFactura(parcial: Partial<FacturaSat> = {}): FacturaSat {
  return {
    id: "sat-1",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    tipo: "RECIBIDA",
    uuid: "00000000-0000-0000-0000-000000000001",
    folio: "R-2026-0001",
    fecha: "2026-06-20",
    rfcEmisor: "AAA010101AAA",
    nombreEmisor: "Proveedor",
    rfcReceptor: "BBB010101BBB",
    nombreReceptor: "Grupo Demo",
    concepto: "Servicio",
    subtotal: 1_000,
    iva: 160,
    total: 1_160,
    moneda: "MXN",
    estado: "NUEVA",
    ...parcial,
  };
}
