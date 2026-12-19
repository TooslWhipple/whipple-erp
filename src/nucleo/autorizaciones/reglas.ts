import { ErrorDeNegocio, type MomentoISO } from "../tipos";
import { puede } from "../sesion/permisos";
import type { ManifiestoModulo } from "../modulos/tipos";
import type { Rol } from "../sesion/tipos";

import type { Autorizacion, EstadoAutorizacion, PasoAutorizacion } from "./tipos";

/*
 * Reglas puras de las autorizaciones: quién resuelve qué, cómo avanza una
 * solicitud y qué le toca a cada persona. Sin datos ni sesión.
 */

type RolConPermisos = Pick<Rol, "permisos">;

/** El primer paso sin decisión de una autorización pendiente; `undefined` si ya no queda ninguno. */
export function pasoActual(autorizacion: Autorizacion): PasoAutorizacion | undefined {
  if (autorizacion.estado !== "PENDIENTE") {
    return undefined;
  }
  return autorizacion.pasos.find((paso) => paso.decision === undefined);
}

/** Nombre que se muestra cuando un tipo de autorización no está declarado. */
const NOMBRE_TIPO_POR_OMISION = "Autorización";

/**
 * El nombre legible de un tipo de autorización, según los que declaran los
 * módulos. Si ninguno lo declara devuelve «Autorización», nunca el id técnico.
 */
export function nombreTipoAutorizacion(
  tipo: string,
  modulos: readonly Pick<ManifiestoModulo, "tiposAutorizacion">[],
): string {
  for (const modulo of modulos) {
    const nombre = modulo.tiposAutorizacion?.[tipo];
    if (nombre) {
      return nombre;
    }
  }
  return NOMBRE_TIPO_POR_OMISION;
}

/**
 * La autorización más reciente de ese tipo y origen: por `creadoEn` y, si
 * empatan, la de folio mayor.
 */
export function autorizacionVigente(
  tipo: string,
  origenId: string,
  todas: readonly Autorizacion[],
): Autorizacion | undefined {
  return todas
    .filter((a) => a.tipo === tipo && a.origen.id === origenId)
    .reduce<Autorizacion | undefined>((mejor, actual) => {
      if (!mejor) {
        return actual;
      }
      if (actual.creadoEn !== mejor.creadoEn) {
        return actual.creadoEn > mejor.creadoEn ? actual : mejor;
      }
      return actual.folio > mejor.folio ? actual : mejor;
    }, undefined);
}

/**
 * Por qué esa persona no puede resolver el paso actual, o `null` si puede.
 * La sucursal no se revisa aquí: es del repositorio.
 */
export function motivoParaNoResolver(
  autorizacion: Autorizacion,
  usuarioId: string,
  rol: RolConPermisos | undefined,
): string | null {
  if (autorizacion.estado !== "PENDIENTE") {
    return "La autorización ya está resuelta.";
  }
  const paso = pasoActual(autorizacion);
  if (!paso) {
    return "La autorización no tiene pasos por resolver.";
  }
  if (autorizacion.solicitadaPor === usuarioId) {
    return "No puedes resolver una solicitud que hiciste tú.";
  }
  if (autorizacion.pasos.some((p) => p.resueltoPor === usuarioId)) {
    return "Ya resolviste un paso de esta autorización: el siguiente lo resuelve otra persona.";
  }
  if (!puede(rol, paso.permiso)) {
    return `Tu rol no puede resolver el paso «${paso.etiqueta}».`;
  }
  return null;
}

/** `true` si la persona puede resolver el paso actual. */
export function puedeResolver(
  autorizacion: Autorizacion,
  usuarioId: string,
  rol: RolConPermisos | undefined,
): boolean {
  return motivoParaNoResolver(autorizacion, usuarioId, rol) === null;
}

/** Solo quien la pidió la cancela, y solo mientras está pendiente. */
export function puedeCancelar(autorizacion: Autorizacion, usuarioId: string): boolean {
  return autorizacion.estado === "PENDIENTE" && autorizacion.solicitadaPor === usuarioId;
}

/**
 * Aplica una decisión al paso actual y devuelve los pasos y el estado nuevos.
 * Lanza `ErrorDeNegocio` si la persona no puede resolver o falta el comentario.
 */
export function aplicarDecision(
  autorizacion: Autorizacion,
  entrada: {
    usuarioId: string;
    rol: RolConPermisos | undefined;
    decision: "AUTORIZAR" | "RECHAZAR";
    comentario?: string;
    momento: MomentoISO;
  },
): { pasos: PasoAutorizacion[]; estado: EstadoAutorizacion } {
  const motivo = motivoParaNoResolver(autorizacion, entrada.usuarioId, entrada.rol);
  if (motivo !== null) {
    throw new ErrorDeNegocio(motivo);
  }
  const comentario = entrada.comentario?.trim();
  if (entrada.decision === "RECHAZAR" && !comentario) {
    throw new ErrorDeNegocio("Para rechazar escribe un comentario.");
  }
  const indice = autorizacion.pasos.findIndex((paso) => paso.decision === undefined);
  const pasos = autorizacion.pasos.map((paso, i) =>
    i === indice
      ? {
          ...paso,
          decision: entrada.decision,
          resueltoPor: entrada.usuarioId,
          resueltoEn: entrada.momento,
          ...(comentario ? { comentario } : {}),
        }
      : paso,
  );
  if (entrada.decision === "RECHAZAR") {
    return { pasos, estado: "RECHAZADA" };
  }
  const quedanPasos = pasos.some((paso) => paso.decision === undefined);
  return { pasos, estado: quedanPasos ? "PENDIENTE" : "AUTORIZADA" };
}

export type SituacionPaso = "HECHO" | "RECHAZADO" | "ACTUAL" | "PENDIENTE";

export interface EventoDeAutorizacion {
  titulo: string;
  detalle?: string;
  momento?: MomentoISO;
  situacion: SituacionPaso;
}

/**
 * Línea de tiempo: la solicitud y luego cada paso con su situación. `nombreDe`
 * traduce el id de quien actuó a su nombre.
 */
export function lineaDeTiempo(
  autorizacion: Autorizacion,
  nombreDe: (usuarioId: string) => string = (id) => id,
): EventoDeAutorizacion[] {
  const actual = pasoActual(autorizacion);
  const eventos: EventoDeAutorizacion[] = [
    {
      titulo: "Solicitada",
      detalle: `${nombreDe(autorizacion.solicitadaPor)}: ${autorizacion.motivo}`,
      momento: autorizacion.creadoEn,
      situacion: "HECHO",
    },
  ];
  for (const paso of autorizacion.pasos) {
    if (paso.decision === "AUTORIZAR" || paso.decision === "RECHAZAR") {
      const autorizo = paso.decision === "AUTORIZAR";
      const quien = paso.resueltoPor ? nombreDe(paso.resueltoPor) : "Sin registro";
      eventos.push({
        titulo: `${paso.etiqueta}: ${autorizo ? "autorizado" : "rechazado"}`,
        detalle: paso.comentario ? `${quien}: ${paso.comentario}` : quien,
        momento: paso.resueltoEn,
        situacion: autorizo ? "HECHO" : "RECHAZADO",
      });
    } else {
      eventos.push({
        titulo: paso.etiqueta,
        detalle:
          autorizacion.estado === "CANCELADA"
            ? "No se resolvió: la solicitud se canceló."
            : autorizacion.estado === "RECHAZADA"
              ? "No se resolvió: la solicitud se rechazó antes."
              : undefined,
        situacion: paso === actual ? "ACTUAL" : "PENDIENTE",
      });
    }
  }
  return eventos;
}

/** Las pendientes cuyo paso actual puede resolver esa persona. */
export function porResolver(
  autorizaciones: readonly Autorizacion[],
  usuarioId: string,
  rol: RolConPermisos | undefined,
): Autorizacion[] {
  return autorizaciones.filter((a) => puedeResolver(a, usuarioId, rol));
}

/** Las solicitudes pendientes que hizo esa persona. */
export function misSolicitudes(
  autorizaciones: readonly Autorizacion[],
  usuarioId: string,
): Autorizacion[] {
  return autorizaciones.filter(
    (a) => a.estado === "PENDIENTE" && a.solicitadaPor === usuarioId,
  );
}
