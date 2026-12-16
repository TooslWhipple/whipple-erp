import { MODULOS } from "@/modulos/registro";

import { registrarEvento } from "../auditoria/bitacora";
import { contextoDatos } from "../datos/contexto";
import { crearRepositorio } from "../datos/repositorio";
import { siguienteFolio } from "../folios";
import { enviarMensaje } from "../mensajeria";
import { repoRoles, repoUsuarios } from "../sesion/repositorios";
import type { Rol, Usuario } from "../sesion/tipos";
import { ErrorDeNegocio, type FechaISO } from "../tipos";

import { aplicarDecision, puedeCancelar } from "./reglas";
import type { Autorizacion } from "./tipos";

const PREFIJO_FOLIO = "AUT";
const ASUNTO_RESOLUCION = "Resolvieron tu solicitud de autorización";

/** Semillas de demostración que declaran los manifiestos, con id y folio consecutivos. */
function semillaDeAutorizaciones(hoy: FechaISO): Autorizacion[] {
  const anio = Number(hoy.slice(0, 4));
  const momento = `${hoy}T09:00:00-06:00`;
  const folios: string[] = [];
  // `MODULOS` se lee aquí y no al cargar el archivo: el registro importa a los módulos
  // que importan este núcleo, y leerlo al cargar cerraría un ciclo.
  return MODULOS.flatMap((modulo) => modulo.autorizacionesDemo?.(hoy) ?? []).map(
    (semilla, indice) => {
      const folio = siguienteFolio(PREFIJO_FOLIO, folios, anio);
      folios.push(folio);
      return {
        ...semilla,
        id: `aut-${String(indice + 1).padStart(4, "0")}`,
        folio,
        creadoEn: momento,
        actualizadoEn: momento,
      };
    },
  );
}

export const repoAutorizaciones = crearRepositorio<Autorizacion>({
  coleccion: "nucleo.autorizaciones",
  etiqueta: "Autorizaciones",
  prefijoId: "aut",
  porSucursal: true,
  semilla: semillaDeAutorizaciones,
  describir: (fila) => `${fila.folio} · ${fila.titulo} (${fila.estado})`,
});

/** Quien opera: el usuario del contexto y su rol. Sin uno de los dos, no se opera. */
async function operador(): Promise<{ usuario: Usuario; rol: Rol }> {
  const { usuarioId } = contextoDatos();
  const usuario = (await repoUsuarios.listarTodas()).find((u) => u.id === usuarioId);
  if (!usuario) {
    throw new ErrorDeNegocio("Inicia sesión para operar autorizaciones.");
  }
  const rol = (await repoRoles.listarTodas()).find((r) => r.id === usuario.rolId);
  if (!rol) {
    throw new ErrorDeNegocio("Tu usuario no tiene un rol asignado.");
  }
  return { usuario, rol };
}

async function buscar(id: string): Promise<Autorizacion> {
  const autorizacion = await repoAutorizaciones.obtener(id);
  if (!autorizacion) {
    throw new ErrorDeNegocio("No se encontró la autorización en la sucursal activa.");
  }
  return autorizacion;
}

export async function solicitarAutorizacion(entrada: {
  tipo: string;
  titulo: string;
  detalle: string;
  importe?: number;
  motivo: string;
  origen: Autorizacion["origen"];
  pasos: readonly { permiso: string; etiqueta: string }[];
}): Promise<Autorizacion> {
  const { usuario } = await operador();
  if (entrada.pasos.length === 0) {
    throw new ErrorDeNegocio("La autorización necesita al menos un paso.");
  }
  const motivo = entrada.motivo.trim();
  if (!motivo) {
    throw new ErrorDeNegocio("Escribe el motivo de la solicitud.");
  }
  const todas = await repoAutorizaciones.listarTodas();
  if (
    todas.some(
      (a) =>
        a.estado === "PENDIENTE" &&
        a.tipo === entrada.tipo &&
        a.origen.id === entrada.origen.id,
    )
  ) {
    throw new ErrorDeNegocio(
      "Ya hay una autorización pendiente para este registro. Espera su resolución.",
    );
  }
  const anio = Number(contextoDatos().hoy.slice(0, 4));
  return repoAutorizaciones.crear({
    folio: siguienteFolio(
      PREFIJO_FOLIO,
      todas.map((a) => a.folio),
      anio,
    ),
    tipo: entrada.tipo,
    titulo: entrada.titulo,
    detalle: entrada.detalle,
    ...(entrada.importe === undefined ? {} : { importe: entrada.importe }),
    origen: entrada.origen,
    solicitadaPor: usuario.id,
    motivo,
    pasos: entrada.pasos.map((paso) => ({
      permiso: paso.permiso,
      etiqueta: paso.etiqueta,
    })),
    estado: "PENDIENTE",
  });
}

/** Avisa por correo (simulado) al solicitante; un envío fallido no revierte la resolución. */
async function avisarResolucion(autorizacion: Autorizacion): Promise<void> {
  const solicitante = (await repoUsuarios.listarTodas()).find(
    (u) => u.id === autorizacion.solicitadaPor,
  );
  if (!solicitante) {
    return;
  }
  const resultado = autorizacion.estado === "AUTORIZADA" ? "autorizada" : "rechazada";
  const rechazo = autorizacion.pasos.find((p) => p.decision === "RECHAZAR");
  await enviarMensaje({
    canal: "CORREO",
    destinatario: { nombre: solicitante.nombre, contacto: solicitante.correo },
    asunto: ASUNTO_RESOLUCION,
    cuerpo:
      `Tu solicitud ${autorizacion.folio} («${autorizacion.titulo}») fue ${resultado}.` +
      (rechazo?.comentario ? ` Motivo: ${rechazo.comentario}` : ""),
    origen: { modulo: "bandeja", id: autorizacion.folio, etiqueta: autorizacion.titulo },
    automatico: true,
    sucursalId: autorizacion.sucursalId,
  });
}

export async function resolverPaso(
  id: string,
  decision: "AUTORIZAR" | "RECHAZAR",
  comentario?: string,
): Promise<Autorizacion> {
  const { usuario, rol } = await operador();
  const autorizacion = await buscar(id);
  const resultado = aplicarDecision(autorizacion, {
    usuarioId: usuario.id,
    rol,
    decision,
    comentario,
    momento: contextoDatos().ahora,
  });
  const actualizada = await repoAutorizaciones.actualizar(id, resultado);
  const pasoResuelto = autorizacion.pasos.find((p) => p.decision === undefined);
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoAutorizaciones.coleccion,
    etiqueta: "Autorizaciones",
    entidadId: id,
    descripcion: `Autorización ${autorizacion.folio}: paso «${pasoResuelto?.etiqueta ?? "—"}» ${decision === "AUTORIZAR" ? "autorizado" : "rechazado"}`,
  });
  if (actualizada.estado !== "PENDIENTE") {
    await avisarResolucion(actualizada);
  }
  return actualizada;
}

export async function cancelarSolicitud(id: string): Promise<Autorizacion> {
  const { usuario } = await operador();
  const autorizacion = await buscar(id);
  if (autorizacion.solicitadaPor !== usuario.id) {
    throw new ErrorDeNegocio("Solo quien hizo la solicitud puede cancelarla.");
  }
  if (!puedeCancelar(autorizacion, usuario.id)) {
    throw new ErrorDeNegocio("Solo se cancelan las solicitudes pendientes.");
  }
  const cancelada = await repoAutorizaciones.actualizar(id, { estado: "CANCELADA" });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoAutorizaciones.coleccion,
    etiqueta: "Autorizaciones",
    entidadId: id,
    descripcion: `Autorización ${autorizacion.folio} cancelada`,
  });
  return cancelada;
}
