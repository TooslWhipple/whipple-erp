import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { pedidosOcupados } from "../dominio/candidatos";
import { minutosDe } from "../dominio/horario";
import { paradaResuelta } from "../dominio/monitor";
import type {
  HoraDelDia,
  ParadaDeRuta,
  ResultadoDeParada,
  RutaDeReparto,
  TipoDeRuta,
} from "../dominio/tipos";
import { repoRutas, repoUnidadesDeReparto } from "./repositorios";
import { ubicacionDeSucursal } from "./ubicacion";

/* Ciclo de vida de una ruta (reglas del Contrato del sub-plan, paso 10). */

const PREFIJO_FOLIO_RUTA = "RUT";
const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";

/** Lo que se captura al programar una ruta: las paradas ya van en el orden de visita. */
export interface EntradaDeRuta {
  tipo: TipoDeRuta;
  fecha: FechaISO;
  nombre?: string;
  salida: HoraDelDia;
  operadorId?: string;
  unidadId?: string;
  paradas: readonly { clienteId: string; pedidoId?: string; motivo: string }[];
}

/** Resultados de cada tipo de ruta. */
const RESULTADOS_DE: Readonly<Record<TipoDeRuta, readonly ResultadoDeParada[]>> = {
  REPARTO: ["ENTREGADA", "NO_ENTREGADA"],
  VISITAS: ["VISITADA", "OMITIDA"],
};

/** "HH:MM" de `contextoDatos().ahora`. */
function horaActual(): HoraDelDia {
  return contextoDatos().ahora.slice(11, 16);
}

function hayRepetidos(valores: readonly string[]): boolean {
  return new Set(valores).size !== valores.length;
}

async function rutaParaEscribir(rutaId: string): Promise<RutaDeReparto> {
  if (contextoDatos().sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  const ruta = await repoRutas.obtener(rutaId);
  if (!ruta) {
    throw new ErrorDeNegocio(
      "No se encontró la ruta. Puede que alguien la haya eliminado.",
    );
  }
  return ruta;
}

/** Valida la entrada y crea la ruta programada con folio y paradas numeradas desde 1. */
export async function programarRuta(entrada: EntradaDeRuta): Promise<RutaDeReparto> {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  ubicacionDeSucursal(sucursalActivaId);
  minutosDe(entrada.salida);
  if (entrada.paradas.length === 0) {
    throw new ErrorDeNegocio("Agrega al menos una parada a la ruta.");
  }

  let nombre = entrada.nombre?.trim();
  if (entrada.tipo === "REPARTO") {
    if (!entrada.unidadId) {
      throw new ErrorDeNegocio("Elige la unidad de la ruta de reparto.");
    }
    if (entrada.paradas.some((p) => !p.pedidoId)) {
      throw new ErrorDeNegocio("Cada parada de reparto debe llevar su pedido.");
    }
    if (hayRepetidos(entrada.paradas.map((p) => p.pedidoId ?? ""))) {
      throw new ErrorDeNegocio("Un pedido no puede repetirse en la misma ruta.");
    }
    const unidad = await repoUnidadesDeReparto.obtener(entrada.unidadId);
    if (!unidad) {
      throw new ErrorDeNegocio("La unidad no existe en esta sucursal.");
    }
    nombre ||= `Reparto ${unidad.clave}`;
  } else {
    if (!entrada.operadorId) {
      throw new ErrorDeNegocio("Elige al vendedor de la ruta de visitas.");
    }
    if (entrada.paradas.some((p) => p.pedidoId)) {
      throw new ErrorDeNegocio("Una ruta de visitas no lleva pedidos.");
    }
    if (hayRepetidos(entrada.paradas.map((p) => p.clienteId))) {
      throw new ErrorDeNegocio(
        "Un cliente no puede repetirse en la misma ruta de visitas.",
      );
    }
    const vendedor = await repoUsuarios.obtener(entrada.operadorId);
    nombre ||= `Visitas de ${vendedor?.nombre ?? entrada.operadorId}`;
  }

  const todas = await repoRutas.listarTodas();
  const vigentesDelDia = todas.filter(
    (r) => r.fecha === entrada.fecha && r.estado !== "CANCELADA",
  );
  if (entrada.unidadId && vigentesDelDia.some((r) => r.unidadId === entrada.unidadId)) {
    throw new ErrorDeNegocio("La unidad ya tiene otra ruta ese día.");
  }
  if (
    entrada.operadorId &&
    vigentesDelDia.some((r) => r.operadorId === entrada.operadorId)
  ) {
    throw new ErrorDeNegocio(
      entrada.tipo === "VISITAS"
        ? "El vendedor ya tiene otra ruta ese día."
        : "El operador ya tiene otra ruta ese día.",
    );
  }
  const ocupados = pedidosOcupados(todas);
  if (entrada.paradas.some((p) => p.pedidoId && ocupados.has(p.pedidoId))) {
    throw new ErrorDeNegocio(
      "Un pedido de la ruta ya está en otra ruta o ya se entregó.",
    );
  }

  const paradas: ParadaDeRuta[] = entrada.paradas.map((p, i) => ({
    id: `p-${i + 1}`,
    orden: i + 1,
    clienteId: p.clienteId,
    ...(p.pedidoId ? { pedidoId: p.pedidoId } : {}),
    motivo: p.motivo,
    estado: "PENDIENTE",
  }));
  return repoRutas.crear({
    folio: siguienteFolio(
      PREFIJO_FOLIO_RUTA,
      todas.map((r) => r.folio),
      anioDe(entrada.fecha),
    ),
    tipo: entrada.tipo,
    fecha: entrada.fecha,
    nombre,
    estado: "PROGRAMADA",
    salida: entrada.salida,
    ...(entrada.operadorId ? { operadorId: entrada.operadorId } : {}),
    ...(entrada.tipo === "REPARTO" && entrada.unidadId
      ? { unidadId: entrada.unidadId }
      : {}),
    paradas,
    sucursalId: sucursalActivaId,
  });
}

/** PROGRAMADA → EN_CURSO, con la hora de salida real. */
export async function iniciarRuta(rutaId: string): Promise<RutaDeReparto> {
  const ruta = await rutaParaEscribir(rutaId);
  if (ruta.estado !== "PROGRAMADA") {
    throw new ErrorDeNegocio("Solo se inicia una ruta programada.");
  }
  return repoRutas.actualizar(ruta.id, { estado: "EN_CURSO", salidaReal: horaActual() });
}

function paradaDe(ruta: RutaDeReparto, paradaId: string): ParadaDeRuta {
  const parada = ruta.paradas.find((p) => p.id === paradaId);
  if (!parada) {
    throw new ErrorDeNegocio("La parada no pertenece a la ruta.");
  }
  return parada;
}

function exigirEnCurso(ruta: RutaDeReparto): void {
  if (ruta.estado !== "EN_CURSO") {
    throw new ErrorDeNegocio("La ruta no está en curso.");
  }
}

/** El operador llegó a la parada: PENDIENTE → EN_CURSO, con su llegada real. */
export async function llegarAParada(
  rutaId: string,
  paradaId: string,
): Promise<RutaDeReparto> {
  const ruta = await rutaParaEscribir(rutaId);
  exigirEnCurso(ruta);
  const parada = paradaDe(ruta, paradaId);
  if (parada.estado !== "PENDIENTE") {
    throw new ErrorDeNegocio("Solo se llega a una parada pendiente.");
  }
  const hora = horaActual();
  return repoRutas.actualizar(ruta.id, {
    paradas: ruta.paradas.map((p) =>
      p.id === paradaId ? { ...p, estado: "EN_CURSO", llegadaReal: hora } : p,
    ),
  });
}

/**
 * Deja el resultado de una parada. Una ruta de visitas programada se inicia
 * sola con su primera parada resuelta.
 */
export async function resolverParada(
  rutaId: string,
  paradaId: string,
  resultado: ResultadoDeParada,
  motivo?: string,
): Promise<RutaDeReparto> {
  const ruta = await rutaParaEscribir(rutaId);
  const iniciaSola = ruta.tipo === "VISITAS" && ruta.estado === "PROGRAMADA";
  if (!iniciaSola) exigirEnCurso(ruta);
  const parada = paradaDe(ruta, paradaId);
  if (paradaResuelta(parada)) {
    throw new ErrorDeNegocio("La parada ya tiene resultado.");
  }
  if (!RESULTADOS_DE[ruta.tipo].includes(resultado)) {
    throw new ErrorDeNegocio(
      ruta.tipo === "REPARTO"
        ? "Una parada de reparto se entrega o queda no entregada."
        : "Una parada de visitas se visita u omite.",
    );
  }
  const motivoDeCierre = motivo?.trim();
  if (resultado === "NO_ENTREGADA" && !motivoDeCierre) {
    throw new ErrorDeNegocio("Escribe por qué no se entregó.");
  }
  const hora = horaActual();
  return repoRutas.actualizar(ruta.id, {
    ...(iniciaSola ? { estado: "EN_CURSO", salidaReal: ruta.salidaReal ?? hora } : {}),
    paradas: ruta.paradas.map((p) =>
      p.id === paradaId
        ? {
            ...p,
            estado: resultado,
            llegadaReal: p.llegadaReal ?? hora,
            ...(motivoDeCierre ? { motivoDeCierre } : {}),
          }
        : p,
    ),
  });
}

/** Cierra una ruta en curso con todas sus paradas resueltas: completada o incompleta. */
export async function cerrarRuta(rutaId: string): Promise<RutaDeReparto> {
  const ruta = await rutaParaEscribir(rutaId);
  exigirEnCurso(ruta);
  if (!ruta.paradas.every(paradaResuelta)) {
    throw new ErrorDeNegocio("Resuelve todas las paradas antes de cerrar la ruta.");
  }
  const completa = ruta.paradas.every(
    (p) => p.estado === "ENTREGADA" || p.estado === "VISITADA",
  );
  return repoRutas.actualizar(ruta.id, {
    estado: completa ? "COMPLETADA" : "INCOMPLETA",
  });
}

/** Cancela una ruta programada o en curso. */
export async function cancelarRuta(rutaId: string): Promise<RutaDeReparto> {
  const ruta = await rutaParaEscribir(rutaId);
  if (ruta.estado !== "PROGRAMADA" && ruta.estado !== "EN_CURSO") {
    throw new ErrorDeNegocio("Solo se cancela una ruta programada o en curso.");
  }
  return repoRutas.actualizar(ruta.id, { estado: "CANCELADA" });
}
