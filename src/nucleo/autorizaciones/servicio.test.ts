import { beforeEach, describe, expect, it } from "vitest";

import { configurarContextoDatos, contextoDatos } from "../datos/contexto";
import { prepararDatosDePrueba } from "../datos/pruebas";
import { repoMensajes } from "../mensajeria";
import { repoUsuarios } from "../sesion/repositorios";
import { ErrorDeNegocio } from "../tipos";

import {
  cancelarSolicitud,
  repoAutorizaciones,
  resolverPaso,
  solicitarAutorizacion,
} from "./servicio";

const SOLICITANTE = "usr-010"; // Vendedor
const DIRECTOR = "usr-001";
const FINANZAS = "usr-003";

/** Un permiso que tienen el Director general y Finanzas, pero no el Vendedor. */
const PERMISO_PASO = "finanzas.cuentas-por-cobrar.ver";
const PASOS = [
  { permiso: PERMISO_PASO, etiqueta: "Primer paso" },
  { permiso: PERMISO_PASO, etiqueta: "Segundo paso" },
];

function entrada(origenId = "cot-1") {
  return {
    tipo: "prueba.excepcion",
    titulo: "Excepción de prueba",
    detalle: "Detalle",
    importe: 1500,
    motivo: "Cliente ancla",
    origen: { id: origenId, ruta: `/prueba/${origenId}`, etiqueta: "Cotización" },
    pasos: PASOS,
  };
}

/** Cambia de usuario sobre el mismo almacén. */
function como(usuarioId: string) {
  const contexto = { ...contextoDatos(), usuarioId };
  configurarContextoDatos(() => contexto);
}

beforeEach(() => {
  prepararDatosDePrueba({ usuarioId: SOLICITANTE });
});

describe("servicio de autorizaciones", () => {
  it("una solicitud nueva sigue el folio AUT-<año>-NNNN de las sembradas y queda pendiente", async () => {
    // Las autorizaciones de demostración de los módulos ocupan los primeros folios.
    const sembradas = (await repoAutorizaciones.listarTodas()).length;
    const folio = (n: number) => `AUT-2026-${String(n).padStart(4, "0")}`;
    const a = await solicitarAutorizacion(entrada());
    expect(a).toMatchObject({
      folio: folio(sembradas + 1),
      estado: "PENDIENTE",
      solicitadaPor: SOLICITANTE,
      sucursalId: "suc-001",
    });
    const b = await solicitarAutorizacion(entrada("cot-2"));
    expect(b.folio).toBe(folio(sembradas + 2));
  });

  it("rechaza una segunda solicitud pendiente del mismo tipo y origen", async () => {
    await solicitarAutorizacion(entrada());
    await expect(solicitarAutorizacion(entrada())).rejects.toThrow("pendiente");
  });

  it("sin usuario en el contexto, solicitar se rechaza", async () => {
    como("sistema");
    await expect(solicitarAutorizacion(entrada())).rejects.toBeInstanceOf(ErrorDeNegocio);
  });

  it("solo el solicitante cancela, y solo en PENDIENTE", async () => {
    const a = await solicitarAutorizacion(entrada());
    como(DIRECTOR);
    await expect(cancelarSolicitud(a.id)).rejects.toThrow("Solo quien hizo");
    como(SOLICITANTE);
    expect((await cancelarSolicitud(a.id)).estado).toBe("CANCELADA");
    await expect(cancelarSolicitud(a.id)).rejects.toThrow("pendientes");
  });

  it("resolver el último paso deja AUTORIZADA y avisa por correo al solicitante", async () => {
    const a = await solicitarAutorizacion(entrada());
    como(DIRECTOR);
    const intermedia = await resolverPaso(a.id, "AUTORIZAR");
    expect(intermedia.estado).toBe("PENDIENTE");
    expect(await repoMensajes.listarTodas()).toHaveLength(0);
    como(FINANZAS);
    const final = await resolverPaso(a.id, "AUTORIZAR");
    expect(final.estado).toBe("AUTORIZADA");
    const [mensaje] = await repoMensajes.listarTodas();
    expect(mensaje).toMatchObject({
      canal: "CORREO",
      estado: "ENVIADO",
      automatico: true,
      origen: { modulo: "bandeja", id: a.folio },
    });
    const solicitante = (await repoUsuarios.listarTodas()).find(
      (u) => u.id === SOLICITANTE,
    );
    expect(mensaje.destinatario).toEqual({
      nombre: solicitante?.nombre,
      contacto: solicitante?.correo,
    });
  });

  it("un envío FALLIDO no revierte la resolución", async () => {
    const a = await solicitarAutorizacion({ ...entrada(), pasos: [PASOS[0]] });
    await repoUsuarios.actualizar(SOLICITANTE, { correo: "" });
    como(DIRECTOR);
    const resuelta = await resolverPaso(a.id, "AUTORIZAR");
    expect(resuelta.estado).toBe("AUTORIZADA");
    const [mensaje] = await repoMensajes.listarTodas();
    expect(mensaje.estado).toBe("FALLIDO");
    expect((await repoAutorizaciones.obtener(a.id))?.estado).toBe("AUTORIZADA");
  });

  it("rechazar exige comentario y cierra la solicitud", async () => {
    const a = await solicitarAutorizacion(entrada());
    como(DIRECTOR);
    await expect(resolverPaso(a.id, "RECHAZAR")).rejects.toThrow("comentario");
    const rechazada = await resolverPaso(a.id, "RECHAZAR", "Fuera de política");
    expect(rechazada.estado).toBe("RECHAZADA");
  });
});
