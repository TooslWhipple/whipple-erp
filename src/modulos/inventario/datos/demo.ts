import type { SemillaAutorizacion } from "@/nucleo/autorizaciones/tipos";
import { anioDe, sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import {
  PREFIJO_FOLIO_REPOSICION,
  solicitudDeAutorizacionReposicion,
} from "../dominio/reposicion";
import type { PartidaDeReposicion } from "../dominio/tipos";

/*
 * Datos planos de la demostración de abasto (decisiones 20, 22 y 24). El
 * aporte importa este archivo para declarar sus autorizaciones, así que no
 * importa semillas, repositorios ni servicios (C1.10): ni siquiera la sesión
 * sembrada, que lee el registro de módulos. Las semillas importan de aquí y no
 * al revés; `semillas-abasto.test.ts` contrasta cada id con su semilla.
 */

/** Matriz Monterrey y Sucursal Guadalajara. */
export const SUCURSAL_MATRIZ = "suc-001";
export const SUCURSAL_GUADALAJARA = "suc-002";

/** El proveedor del portal (sub-plan 10c): Aceros y Varillas Monterrey. */
export const PROVEEDOR_DEL_PORTAL = "prov-0004";

/**
 * Productos que surtió el proveedor del portal, todos con existencia en la
 * Matriz: de ahí salen sus daños, y el consumo sembrado no los toca en la Matriz.
 */
export const PRODUCTOS_DEL_PROVEEDOR_DEL_PORTAL: readonly string[] = [
  "prod-0030",
  "prod-0016",
  "prod-0019",
  "prod-0020",
  "prod-0015",
  "prod-0009",
];

/** Quien pidió la orden sugerida de la Matriz: el de Compras y almacén de esa sucursal. */
export const SOLICITANTE_REPOSICION_MATRIZ = "usr-006";
/** Quien pidió la de Guadalajara: la Administradora, de alcance global. */
export const SOLICITANTE_REPOSICION_GUADALAJARA = "usr-002";
/** Quien autorizó la de Guadalajara: el Director general. */
export const RESOLUTOR_REPOSICION_GUADALAJARA = "usr-001";

/** Una solicitud de reposición de la demostración, sin almacén (lo pone la semilla). */
export interface ReposicionDemo {
  id: string;
  sucursalId: string;
  solicitadaPor: string;
  /** Días antes de hoy en que se pidió. */
  desfaseDias: number;
  motivo: string;
  /** Productos de la familia acero y estructura, con el costo de su semilla. */
  partidas: readonly PartidaDeReposicion[];
}

/** La de la Matriz, pendiente de autorizar. */
export const REPOSICION_MATRIZ: ReposicionDemo = {
  id: "rep-0001",
  sucursalId: SUCURSAL_MATRIZ,
  solicitadaPor: SOLICITANTE_REPOSICION_MATRIZ,
  desfaseDias: 1,
  motivo:
    "La varilla de 3/8 y el alambre recocido no alcanzan para el colado de la próxima semana.",
  partidas: [
    { productoId: "prod-0003", cantidad: 120, costoUnitario: 185 },
    { productoId: "prod-0005", cantidad: 300, costoUnitario: 38 },
  ],
};

/** La de Guadalajara, ya autorizada y lista para ordenar. */
export const REPOSICION_GUADALAJARA: ReposicionDemo = {
  id: "rep-0002",
  sucursalId: SUCURSAL_GUADALAJARA,
  solicitadaPor: SOLICITANTE_REPOSICION_GUADALAJARA,
  desfaseDias: 3,
  motivo: "Reposición de varilla de 1/2 y perfil PTR para la estructura de la nave.",
  partidas: [
    { productoId: "prod-0004", cantidad: 80, costoUnitario: 320 },
    { productoId: "prod-0031", cantidad: 12, costoUnitario: 1_680 },
  ],
};

export const REPOSICIONES_DEMO: readonly ReposicionDemo[] = [
  REPOSICION_MATRIZ,
  REPOSICION_GUADALAJARA,
];

/** Folios `REP-AAAA-NNNN` de las solicitudes de la demostración, en su orden. */
export function foliosDeReposicionDemo(hoy: FechaISO): string[] {
  const folios: string[] = [];
  for (const reposicion of REPOSICIONES_DEMO) {
    folios.push(
      siguienteFolio(
        PREFIJO_FOLIO_REPOSICION,
        folios,
        anioDe(sumarDias(hoy, -reposicion.desfaseDias)),
      ),
    );
  }
  return folios;
}

function momentoDe(fecha: FechaISO, hora: string): MomentoISO {
  return `${fecha}T${hora}:00-06:00`;
}

/**
 * Las dos autorizaciones de demostración (el núcleo les pone id y folio): la
 * de la Matriz pendiente y la de Guadalajara autorizada por el Director.
 */
export function autorizacionesDemo(hoy: FechaISO): SemillaAutorizacion[] {
  const folios = foliosDeReposicionDemo(hoy);
  return REPOSICIONES_DEMO.map((reposicion, i): SemillaAutorizacion => {
    const solicitud = solicitudDeAutorizacionReposicion(
      { id: reposicion.id, folio: folios[i], partidas: [...reposicion.partidas] },
      reposicion.motivo,
    );
    const autorizada = reposicion === REPOSICION_GUADALAJARA;
    return {
      ...solicitud,
      sucursalId: reposicion.sucursalId,
      solicitadaPor: reposicion.solicitadaPor,
      pasos: autorizada
        ? solicitud.pasos.map((paso) => ({
            ...paso,
            decision: "AUTORIZAR",
            resueltoPor: RESOLUTOR_REPOSICION_GUADALAJARA,
            // El núcleo siembra las autorizaciones a las 09:00 de hoy; se resuelve después.
            resueltoEn: momentoDe(hoy, "09:30"),
            comentario: "Adelante: la obra no puede esperar.",
          }))
        : solicitud.pasos,
      estado: autorizada ? "AUTORIZADA" : "PENDIENTE",
    };
  });
}
