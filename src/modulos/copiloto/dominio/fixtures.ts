import type { Cliente } from "@/modulos/catalogos";
import type { Embarque } from "@/modulos/comercio-exterior";
import type { FacturaSat } from "@/modulos/finanzas";
import type { CoberturaDeProducto } from "@/modulos/inventario";
import type { ParadaDeRuta, RutaDeReparto } from "@/modulos/logistica";
import type { FilaDeEficiencia } from "@/modulos/tablero";
import type { Cotizacion, PartidaVenta, Pedido } from "@/modulos/ventas";
import type { Alerta } from "@/nucleo/alertas";
import type { Autorizacion } from "@/nucleo/autorizaciones";
import { sumarDias } from "@/nucleo/fechas";

import type { EncuestaDeSatisfaccion } from "./encuestas";
import type { RespuestaDelCopiloto } from "./motor";

/* Soporte de pruebas del copiloto: registros válidos que cada caso ajusta. */

/** El día de las pruebas del copiloto. */
export const HOY = "2026-12-07";

const ENTIDAD = {
  creadoEn: "2026-12-01T09:00:00-06:00",
  actualizadoEn: "2026-12-01T09:00:00-06:00",
  sucursalId: "suc-001",
};

/** Todo el texto que enseña una respuesta, para buscar lo que no debe decir. */
export function textoDeRespuesta(respuesta: RespuestaDelCopiloto): string {
  return [
    respuesta.titulo,
    respuesta.resumen,
    ...respuesta.filas.flatMap((fila) => [fila.etiqueta, fila.valor]),
    ...respuesta.fuentes.map((fuente) => fuente.etiqueta),
    ...respuesta.faltantes,
  ].join("\n");
}

export function cobertura(
  parcial: Partial<CoberturaDeProducto> = {},
): CoberturaDeProducto {
  return {
    productoId: "prod-0001",
    sucursalId: "suc-001",
    existencia: 10,
    enTransito: 0,
    consumoDiario: 1,
    dias: 10,
    nivel: "VIGILAR",
    sugerida: 20,
    ...parcial,
  };
}

export function embarque(parcial: Partial<Embarque> = {}): Embarque {
  return {
    ...ENTIDAD,
    id: "emb-0001",
    referencia: "SHP-2026-0001",
    proveedor: "Proveedor de prueba",
    mercancia: "Guantes",
    naviera: "Naviera",
    booking: "BK1",
    bl: "BL1",
    puertoOrigen: "Shanghái",
    puertoDestino: "Manzanillo",
    etd: "2026-11-01",
    eta: "2026-12-20",
    estado: "EN_TRANSITO",
    estadoDesde: "2026-11-01",
    contenedores: [{ numero: "ABCD1234567", tipo: "40" }],
    bitacora: [],
    ...parcial,
  };
}

export function partida(parcial: Partial<PartidaVenta> = {}): PartidaVenta {
  return {
    productoId: "prod-0001",
    descripcion: "Producto",
    cantidad: 5,
    unidad: "PZA",
    precioUnitario: 100,
    descuento: 0,
    ...parcial,
  };
}

const DOCUMENTO = {
  fecha: "2026-12-01",
  vendedorId: "usr-010",
  partidas: [partida()],
  tasaIva: 0.16,
  subtotal: 500,
  descuento: 0,
  iva: 80,
  total: 580,
};

export function pedido(parcial: Partial<Pedido> = {}): Pedido {
  return {
    ...ENTIDAD,
    ...DOCUMENTO,
    id: "ped-0001",
    folio: "PED-2026-0001",
    clienteId: "cli-0001",
    fechaEntrega: "2026-12-20",
    estado: "ABIERTO",
    ...parcial,
  };
}

export function autorizacion(parcial: Partial<Autorizacion> = {}): Autorizacion {
  return {
    ...ENTIDAD,
    id: "aut-0001",
    folio: "AUT-2026-0001",
    tipo: "ventas.descuento",
    titulo: "Descuento",
    detalle: "",
    origen: { id: "ped-0001", ruta: "/ventas/pedidos", etiqueta: "PED-2026-0001" },
    solicitadaPor: "usr-010",
    motivo: "",
    pasos: [],
    estado: "PENDIENTE",
    ...parcial,
  };
}

export function alerta(parcial: Partial<Alerta> = {}): Alerta {
  return {
    id: "finanzas.cuenta-vencida:cxc-0001",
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

/** Una fila de la matriz de eficiencia con un porcentaje por semana; la última es la semana en curso. */
export function filaDeEficiencia(
  clave: string,
  porcentajes: readonly (number | null)[],
): FilaDeEficiencia {
  return {
    clave,
    etiqueta: clave,
    celdas: porcentajes.map((porcentaje, i) => ({
      semana: sumarDias(HOY, 7 * (i + 1 - porcentajes.length)),
      programadas: porcentaje === null ? 0 : 10,
      aTiempo: Math.round((porcentaje ?? 0) * 10),
      porcentaje,
    })),
    delta: null,
    meta: null,
  };
}

export function cotizacion(parcial: Partial<Cotizacion> = {}): Cotizacion {
  return {
    ...ENTIDAD,
    ...DOCUMENTO,
    id: "cot-0001",
    folio: "COT-2026-0001",
    clienteId: "cli-0001",
    vigencia: sumarDias(HOY, 1),
    estado: "ENVIADA",
    ...parcial,
  };
}

export function parada(orden: number, parcial: Partial<ParadaDeRuta> = {}): ParadaDeRuta {
  return {
    id: `p-${orden}`,
    orden,
    clienteId: "cli-0001",
    motivo: "Visita de seguimiento",
    estado: "PENDIENTE",
    ...parcial,
  };
}

export function rutaDeVisitas(parcial: Partial<RutaDeReparto> = {}): RutaDeReparto {
  return {
    ...ENTIDAD,
    id: "rut-0001",
    folio: "RUT-2026-0001",
    tipo: "VISITAS",
    fecha: HOY,
    nombre: "Visitas",
    estado: "PROGRAMADA",
    salida: "09:00",
    operadorId: "usr-010",
    paradas: [parada(1)],
    ...parcial,
  };
}

export function cliente(id: string, nombre: string): Cliente {
  return {
    ...ENTIDAD,
    id,
    nombre,
    rfc: "XAXX010101000",
    tipoPersona: "MORAL",
    diasCredito: 30,
    vendedorId: "usr-010",
    activo: true,
  };
}

/** El RFC de la empresa en las pruebas fiscales. */
export const RFC_EMPRESA = "GDE200101AB1";

/** Una recibida registrada del mes, de un proveedor a la empresa, que cuadra. */
export function unCfdi(parcial: Partial<FacturaSat> = {}): FacturaSat {
  const { creadoEn, actualizadoEn } = ENTIDAD;
  return {
    creadoEn,
    actualizadoEn,
    id: "fsat-0001",
    tipo: "RECIBIDA",
    uuid: "11111111-AAAA-4AAA-8AAA-000000000001",
    folio: "R-0001",
    fecha: "2026-12-02",
    rfcEmisor: "PRO100101AB1",
    nombreEmisor: "Proveedor Uno",
    rfcReceptor: RFC_EMPRESA,
    nombreReceptor: "Grupo Demo",
    concepto: "Material",
    subtotal: 1000,
    iva: 160,
    total: 1160,
    moneda: "MXN",
    estado: "REGISTRADA",
    ...parcial,
  };
}

/** Un CFDI con su propio id, folio y UUID, para que no cuente como duplicado de otro. */
export function cfdiDistinto(n: number, parcial: Partial<FacturaSat> = {}): FacturaSat {
  return unCfdi({ id: `fsat-${n}`, folio: `R-${n}`, uuid: `uuid-${n}`, ...parcial });
}

/** Una respuesta de promotor sobre la atención, de hoy. */
export function unaEncuesta(
  parcial: Partial<EncuestaDeSatisfaccion> = {},
): EncuestaDeSatisfaccion {
  return {
    ...ENTIDAD,
    id: "enc-0001",
    clienteId: "cli-0001",
    fecha: HOY,
    calificacion: 9,
    tema: "ATENCION",
    canal: "WHATSAPP",
    ...parcial,
  };
}

/** Una encuesta por calificación, todas con lo mismo de `parcial`. */
export function encuestasCon(
  calificaciones: readonly number[],
  parcial: Partial<EncuestaDeSatisfaccion> = {},
): EncuestaDeSatisfaccion[] {
  return calificaciones.map((calificacion, i) =>
    unaEncuesta({
      id: `enc-${parcial.tema ?? "x"}-${parcial.fecha ?? "x"}-${parcial.sucursalId ?? "x"}-${i}`,
      ...parcial,
      calificacion,
    }),
  );
}
