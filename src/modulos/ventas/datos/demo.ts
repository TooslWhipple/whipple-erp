import type {
  PasoAutorizacion,
  SemillaAutorizacion,
} from "@/nucleo/autorizaciones/tipos";
import { anioDe, sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import {
  PREFIJO_FOLIO_DESCUENTO,
  solicitudDeAutorizacionDescuento,
  textoDeMotivo,
  type MotivoDeDescuento,
  type PartidaDeDescuento,
} from "../dominio/descuentos";

/*
 * Datos planos de la demostración de descuentos especiales (sub-plan 13 del
 * catálogo 88, decisión 18). El aporte importa este archivo para declarar sus
 * autorizaciones, así que no importa semillas, repositorios ni servicios
 * (C1.10). Las semillas importan de aquí y no al revés;
 * `semillas-aprobaciones.test.ts` contrasta cada id, partida y monto con la
 * semilla de pedidos. El cotizador nace vacío: no se siembra ninguna ficha.
 */

export const SUCURSAL_MATRIZ = "suc-001";
export const SUCURSAL_GUADALAJARA = "suc-002";

/** Quien pide en la Matriz: Andrés Medina Flores, vendedor. */
export const VENDEDOR_MATRIZ = "usr-010";
/** Quien pide en Guadalajara: Diego Navarro Íñiguez, vendedor. */
export const VENDEDOR_GUADALAJARA = "usr-012";
/** Quien resuelve en la Matriz: Claudia Sepúlveda Garza, Gerente comercial. */
export const GERENTE_COMERCIAL = "usr-009";
/** Quien resuelve en Guadalajara: el Director general. */
export const DIRECTOR_GENERAL = "usr-001";

/** Pedidos abiertos de la semilla de ventas que llevan una solicitud sembrada. */
export const PEDIDO_DE_DESCUENTO_PENDIENTE = "ped-0077";
export const PEDIDO_DE_DESCUENTO_ACEPTADO = "ped-0061";
export const PEDIDO_DE_DESCUENTO_RECHAZADO = "ped-0076";
export const PEDIDO_DE_DESCUENTO_INVALIDADO = "ped-0067";

/** Una solicitud de descuento de la demostración y cómo quedó su autorización. */
export interface DescuentoDemo {
  id: string;
  pedidoId: string;
  sucursalId: string;
  solicitadaPor: string;
  /** Días antes de hoy en que se pidió. */
  desfaseDias: number;
  motivo: MotivoDeDescuento;
  nota?: string;
  /** Por índice de partida del pedido sembrado. */
  partidas: readonly PartidaDeDescuento[];
  /** Lo que baja el pedido antes de IVA, con las partidas de su semilla. */
  monto: number;
  autorizacion:
    | { estado: "PENDIENTE" }
    | { estado: "AUTORIZADA"; resueltaPor: string; comentario: string }
    | { estado: "RECHAZADA"; resueltaPor: string; comentario: string }
    | { estado: "CANCELADA"; motivoDeInvalidacion: string };
}

/** Pendiente del gerente: 15% sobre 4 de 24 cubetas de impermeabilizante. */
export const DESCUENTO_PENDIENTE: DescuentoDemo = {
  id: "sdd-0001",
  pedidoId: PEDIDO_DE_DESCUENTO_PENDIENTE,
  sucursalId: SUCURSAL_MATRIZ,
  solicitadaPor: VENDEDOR_MATRIZ,
  desfaseDias: 1,
  motivo: "ULTIMA_PIEZA",
  partidas: [{ indice: 1, piezas: 4, porcentaje: 15 }],
  monto: 1_237.5,
  autorizacion: { estado: "PENDIENTE" },
};

/** Aceptada y sin aplicar: 8% sobre 5 de 25 canceles. */
export const DESCUENTO_ACEPTADO: DescuentoDemo = {
  id: "sdd-0002",
  pedidoId: PEDIDO_DE_DESCUENTO_ACEPTADO,
  sucursalId: SUCURSAL_MATRIZ,
  solicitadaPor: VENDEDOR_MATRIZ,
  desfaseDias: 3,
  motivo: "VENTA_DE_CIERRE",
  partidas: [{ indice: 2, piezas: 5, porcentaje: 8 }],
  monto: 2_515.2,
  autorizacion: {
    estado: "AUTORIZADA",
    resueltaPor: GERENTE_COMERCIAL,
    comentario: "Adelante: cierra la obra este mes.",
  },
};

/** Rechazada: 15% sobre 2 de 6 capacitaciones. */
export const DESCUENTO_RECHAZADO: DescuentoDemo = {
  id: "sdd-0003",
  pedidoId: PEDIDO_DE_DESCUENTO_RECHAZADO,
  sucursalId: SUCURSAL_GUADALAJARA,
  solicitadaPor: VENDEDOR_GUADALAJARA,
  desfaseDias: 5,
  motivo: "PIEZA_DANADA",
  partidas: [{ indice: 1, piezas: 2, porcentaje: 15 }],
  monto: 4_132.5,
  autorizacion: {
    estado: "RECHAZADA",
    resueltaPor: DIRECTOR_GENERAL,
    comentario: "Un servicio no tiene piezas dañadas: no aplica el motivo.",
  },
};

/** Invalidada por quien la pidió: 20% sobre 1 de 5 proyectos ejecutivos. */
export const DESCUENTO_INVALIDADO: DescuentoDemo = {
  id: "sdd-0004",
  pedidoId: PEDIDO_DE_DESCUENTO_INVALIDADO,
  sucursalId: SUCURSAL_GUADALAJARA,
  solicitadaPor: VENDEDOR_GUADALAJARA,
  desfaseDias: 8,
  motivo: "OTRO",
  nota: "El cliente pidió igualar el precio de la competencia.",
  partidas: [{ indice: 0, piezas: 1, porcentaje: 20 }],
  monto: 24_480,
  autorizacion: {
    estado: "CANCELADA",
    motivoDeInvalidacion: "El cliente aceptó el precio de lista.",
  },
};

export const DESCUENTOS_DEMO: readonly DescuentoDemo[] = [
  DESCUENTO_PENDIENTE,
  DESCUENTO_ACEPTADO,
  DESCUENTO_RECHAZADO,
  DESCUENTO_INVALIDADO,
];

/** Momento de un día a una hora, con el desfase fijo de la demo. */
export function momentoDe(fecha: FechaISO, hora: string): MomentoISO {
  return `${fecha}T${hora}:00-06:00`;
}

/** Folios `SDD-AAAA-NNNN` de las solicitudes de la demostración, en su orden. */
export function foliosDeDescuentoDemo(hoy: FechaISO): string[] {
  const folios: string[] = [];
  for (const descuento of DESCUENTOS_DEMO) {
    folios.push(
      siguienteFolio(
        PREFIJO_FOLIO_DESCUENTO,
        folios,
        anioDe(sumarDias(hoy, -descuento.desfaseDias)),
      ),
    );
  }
  return folios;
}

/** El núcleo siembra las autorizaciones a las 09:00 de hoy; se resuelven después. */
const HORA_DE_RESOLUCION = "09:30";

function pasosResueltos(
  pasos: readonly { permiso: string; etiqueta: string }[],
  descuento: DescuentoDemo,
  hoy: FechaISO,
): PasoAutorizacion[] {
  const { autorizacion } = descuento;
  if (autorizacion.estado !== "AUTORIZADA" && autorizacion.estado !== "RECHAZADA") {
    return pasos.map((paso) => ({ ...paso }));
  }
  return pasos.map((paso) => ({
    ...paso,
    decision: autorizacion.estado === "AUTORIZADA" ? "AUTORIZAR" : "RECHAZAR",
    resueltoPor: autorizacion.resueltaPor,
    resueltoEn: momentoDe(hoy, HORA_DE_RESOLUCION),
    comentario: autorizacion.comentario,
  }));
}

/**
 * Las cuatro autorizaciones de demostración (el núcleo les pone id y folio),
 * una por solicitud y con la solicitud como origen: pendiente, autorizada,
 * rechazada con su comentario y la de la invalidada, cancelada.
 */
export function autorizacionesDemo(hoy: FechaISO): SemillaAutorizacion[] {
  const folios = foliosDeDescuentoDemo(hoy);
  return DESCUENTOS_DEMO.map((descuento, i): SemillaAutorizacion => {
    const solicitud = solicitudDeAutorizacionDescuento(
      {
        id: descuento.id,
        folio: folios[i],
        partidas: [...descuento.partidas],
        monto: descuento.monto,
      },
      textoDeMotivo(descuento.motivo, descuento.nota),
    );
    return {
      ...solicitud,
      sucursalId: descuento.sucursalId,
      solicitadaPor: descuento.solicitadaPor,
      pasos: pasosResueltos(solicitud.pasos, descuento, hoy),
      estado: descuento.autorizacion.estado,
    };
  });
}
