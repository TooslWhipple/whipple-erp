import { conContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { formatCantidad } from "@/nucleo/formato";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { consumoDelDia, faseActual, siguienteFase } from "../dominio/alimentacion";
import { diaDelCiclo, ETIQUETA_FASE } from "../dominio/parametros";
import type {
  CicloDeEngorda,
  ConsumoDiario,
  FaseDeAlimentacion,
  Pesaje,
  TipoDePesaje,
} from "../dominio/tipos";
import { repoCiclos, repoConsumos, repoPesajes } from "./repositorios";

/*
 * Escrituras mínimas de ganadería (decisión 7 del sub-plan 19): pesajes,
 * consumo del día y cambio de fase. Escriben con la sucursal del ciclo, así
 * funcionan también con «Todas». No consultan permisos: los aplica la
 * pantalla con `usePermiso`. Comprar y cerrar ciclos es del sub-plan 19b.
 */

const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Largo máximo del nombre del responsable de un cambio de fase. */
export const LARGO_MAXIMO_DE_RESPONSABLE = 60;

/** El ciclo abierto con ese ID; falla si no existe en la sucursal o ya está cerrado. */
export async function cicloAbierto(cicloId: string): Promise<CicloDeEngorda> {
  const ciclo = await repoCiclos.obtener(cicloId);
  if (!ciclo) {
    throw new ErrorDeNegocio("No se encontró el ciclo. Puede que sea de otra sucursal.");
  }
  if (ciclo.estado !== "ABIERTO") {
    throw new ErrorDeNegocio(`El ciclo ${ciclo.folio} ya está cerrado.`);
  }
  return ciclo;
}

export interface EntradaDePesaje {
  cicloId: string;
  tipo: TipoDePesaje;
  fecha: FechaISO;
  /** Kilos por cabeza. */
  pesoPromedio: number;
}

/** Registra un pesaje de un ciclo abierto, con su día del ciclo; el de ingreso viene con la compra. */
export async function registrarPesaje(entrada: EntradaDePesaje): Promise<Pesaje> {
  const { hoy } = contextoDatos();
  const ciclo = await cicloAbierto(entrada.cicloId);
  if (entrada.tipo === "INGRESO") {
    throw new ErrorDeNegocio(
      "El pesaje de ingreso se registra con la compra del ganado.",
    );
  }
  if (!(entrada.pesoPromedio > 0)) {
    throw new ErrorDeNegocio("El peso promedio debe ser mayor a cero.");
  }
  if (!FORMATO_FECHA.test(entrada.fecha)) {
    throw new ErrorDeNegocio("Elige la fecha del pesaje.");
  }
  if (entrada.fecha > hoy) {
    throw new ErrorDeNegocio("La fecha del pesaje no puede ser futura.");
  }
  if (entrada.fecha < ciclo.inicio) {
    throw new ErrorDeNegocio(
      "La fecha del pesaje no puede ser anterior al ingreso del ganado.",
    );
  }
  const dia = diaDelCiclo(ciclo, entrada.fecha);
  if (entrada.tipo === "REIMPLANTE") {
    if (dia === 0) {
      throw new ErrorDeNegocio("El reimplante va después del día de ingreso.");
    }
    const pesajes = await repoPesajes.listarTodas();
    if (pesajes.some((p) => p.cicloId === ciclo.id && p.tipo === "REIMPLANTE")) {
      throw new ErrorDeNegocio(
        `El ciclo ${ciclo.folio} ya tiene su pesaje de reimplante.`,
      );
    }
  }
  return conContextoDatos({ sucursalActivaId: ciclo.sucursalId }, () =>
    repoPesajes.crear({
      cicloId: ciclo.id,
      fecha: entrada.fecha,
      dia,
      pesoPromedio: entrada.pesoPromedio,
      tipo: entrada.tipo,
    }),
  );
}

/** Registra el consumo de hoy de un ciclo abierto: uno por día y mayor a cero. */
export async function registrarConsumoDeHoy(
  cicloId: string,
  kgPorCabeza: number,
): Promise<ConsumoDiario> {
  const { hoy } = contextoDatos();
  const ciclo = await cicloAbierto(cicloId);
  if (!(kgPorCabeza > 0)) {
    throw new ErrorDeNegocio("El consumo por cabeza debe ser mayor a cero.");
  }
  if (hoy < ciclo.inicio) {
    throw new ErrorDeNegocio("El ganado de este ciclo aún no ingresa al corral.");
  }
  if (consumoDelDia(ciclo.id, await repoConsumos.listarTodas(), hoy)) {
    throw new ErrorDeNegocio(
      `Ya se registró el consumo de hoy del ciclo ${ciclo.folio}.`,
    );
  }
  return conContextoDatos({ sucursalActivaId: ciclo.sucursalId }, () =>
    repoConsumos.crear({ cicloId: ciclo.id, fecha: hoy, kgPorCabeza }),
  );
}

/**
 * Registra hoy el cambio a la fase que sigue, con su responsable. Si quien
 * llama dice a qué fase cambia (la que vio en pantalla), debe ser la que sigue.
 */
export async function registrarCambioDeFase(
  cicloId: string,
  responsable: string,
  fase?: FaseDeAlimentacion,
): Promise<CicloDeEngorda> {
  const { hoy } = contextoDatos();
  const ciclo = await cicloAbierto(cicloId);
  const limpio = responsable.trim();
  if (!limpio) {
    throw new ErrorDeNegocio("Escribe el responsable del cambio de fase.");
  }
  if (limpio.length > LARGO_MAXIMO_DE_RESPONSABLE) {
    throw new ErrorDeNegocio(
      `El responsable admite hasta ${formatCantidad(LARGO_MAXIMO_DE_RESPONSABLE, "letra", "letras")}.`,
    );
  }
  const actual = faseActual(ciclo);
  const siguiente = siguienteFase(actual);
  if (!siguiente) {
    throw new ErrorDeNegocio(`El ciclo ${ciclo.folio} ya está en finalización.`);
  }
  if (fase !== undefined && fase !== siguiente) {
    throw new ErrorDeNegocio(
      `De ${ETIQUETA_FASE[actual].toLowerCase()} solo se cambia a ${ETIQUETA_FASE[siguiente].toLowerCase()}.`,
    );
  }
  return conContextoDatos({ sucursalActivaId: ciclo.sucursalId }, () =>
    repoCiclos.actualizar(ciclo.id, {
      cambiosDeFase: [
        ...ciclo.cambiosDeFase,
        { fase: siguiente, fecha: hoy, responsable: limpio },
      ],
    }),
  );
}
