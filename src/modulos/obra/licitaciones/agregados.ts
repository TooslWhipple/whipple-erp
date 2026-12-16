import type { EventoTimeline, TonoChip } from "@/components/shared";
import { formatMoneda, formatPorcentaje } from "@/nucleo/formato";

import {
  ahorroNegociacion,
  compararAdjudicadoContraBase,
  compararContraBase,
  comparativoPorConcepto,
  errorCierreRonda,
  errorDescarte,
  errorEdicionCatalogo,
  errorInvitaciones,
  mejorPropuestaPorRonda,
  montoEnRonda,
  pendientesDeInvitar,
  proveedoresActivos,
  rondaAbierta,
  rondasCerradas,
  tasaRespuesta,
  tieneCatalogo,
  ultimaRondaCerrada,
  type CapturaRespuesta,
  type ComparacionBase,
  type TasaRespuesta,
} from "../dominio/licitacion";
import type { ConceptoLicitacion, EstadoLicitacion, Licitacion } from "../dominio/tipos";

/** Etiqueta y tono del estado de una licitación. */
export const ESTADO_LICITACION: Readonly<
  Record<EstadoLicitacion, { etiqueta: string; tono: TonoChip }>
> = {
  EN_CURSO: { etiqueta: "En curso", tono: "azul" },
  ADJUDICADA: { etiqueta: "Adjudicada", tono: "verde" },
};

/** Lo único que las vistas de licitación leen de un proveedor. */
export interface ProveedorNombrado {
  id: string;
  nombre: string;
}

/** Nombre del proveedor en el padrón (activo o no); el id si no está. */
export function nombreProveedor(
  proveedores: readonly ProveedorNombrado[],
  id: string,
): string {
  return proveedores.find((p) => p.id === id)?.nombre ?? id;
}

// --- lista ---------------------------------------------------------------

export interface FilaLicitacion {
  licitacion: Licitacion;
  respuesta: TasaRespuesta;
  rondas: number;
  /** Mejor propuesta de la última ronda cerrada (o lo adjudicado). */
  mejor?: { proveedor: string; monto: number };
  ganador?: string;
}

/** Filas de la lista de licitaciones, de la más reciente a la más antigua. */
export function filasLicitaciones(
  licitaciones: readonly Licitacion[],
  proveedores: readonly ProveedorNombrado[],
): FilaLicitacion[] {
  return [...licitaciones]
    .sort((a, b) => b.folio.localeCompare(a.folio))
    .map((licitacion) => {
      const mejor = mejorPropuestaPorRonda(licitacion).at(-1);
      return {
        licitacion,
        respuesta: tasaRespuesta(licitacion),
        rondas: licitacion.rondas.length,
        mejor: mejor
          ? {
              proveedor: nombreProveedor(proveedores, mejor.proveedorId),
              monto: mejor.monto,
            }
          : undefined,
        ganador: licitacion.ganadorId
          ? nombreProveedor(proveedores, licitacion.ganadorId)
          : undefined,
      };
    });
}

// --- detalle -------------------------------------------------------------

/** Qué se muestra en la celda de un proveedor en una ronda. */
export type CeldaRonda =
  | { tipo: "MONTO"; monto: number; esMejor: boolean; capturadaPor?: CapturaRespuesta }
  | { tipo: "SIN_RESPUESTA" }
  | { tipo: "POR_RESPONDER" }
  | { tipo: "DESCARTADO"; motivo: string }
  | { tipo: "FUERA" };

export interface FilaProveedor {
  proveedor: ProveedorNombrado;
  celdas: CeldaRonda[];
  esGanador: boolean;
}

/** Proveedores invitados × rondas: el estado de respuesta de cada uno. */
export function matrizProveedores(
  licitacion: Licitacion,
  proveedores: readonly ProveedorNombrado[],
): FilaProveedor[] {
  const mejores = mejorPropuestaPorRonda(licitacion);
  return licitacion.invitados.map((id) => {
    const descarte = licitacion.descartados.find((d) => d.proveedorId === id);
    const celdas = licitacion.rondas.map((ronda): CeldaRonda => {
      const propuesta = ronda.propuestas.find((p) => p.proveedorId === id);
      if (propuesta?.respondio && propuesta.monto !== undefined) {
        const mejor = mejores.find((m) => m.ronda === ronda.numero);
        return {
          tipo: "MONTO",
          monto: propuesta.monto,
          esMejor: mejor?.proveedorId === id,
          capturadaPor: propuesta.capturadaPor,
        };
      }
      if (propuesta) {
        return { tipo: ronda.estado === "ABIERTA" ? "POR_RESPONDER" : "SIN_RESPUESTA" };
      }
      if (descarte && descarte.ronda < ronda.numero) {
        return { tipo: "DESCARTADO", motivo: descarte.motivo };
      }
      return { tipo: "FUERA" };
    });
    return {
      proveedor: { id, nombre: nombreProveedor(proveedores, id) },
      celdas,
      esGanador: licitacion.ganadorId === id,
    };
  });
}

/** Mejor propuesta de cada ronda cerrada contra el presupuesto base, para la gráfica. */
export function datosGraficaMejores(
  licitacion: Licitacion,
): Record<string, string | number>[] {
  return mejorPropuestaPorRonda(licitacion).map((mejor) => ({
    ronda: `Ronda ${mejor.ronda}`,
    mejor: mejor.monto,
    base: licitacion.presupuestoBase,
  }));
}

export interface ResumenLicitacion {
  respuesta: TasaRespuesta;
  /**
   * Ahorro: adjudicada, la primera propuesta del ganador menos lo adjudicado;
   * en curso, la mejor de la primera ronda cerrada menos la de la última.
   */
  ahorro?: number;
  /** Monto de referencia contra el base: lo adjudicado o la mejor propuesta vigente. */
  montoReferencia?: number;
  /**
   * Ronda cerrada de la que sale `montoReferencia` (decisión 8 del sub-plan 06c):
   * solo existe si no hay monto adjudicado y hay al menos una ronda cerrada con propuesta.
   */
  rondaReferencia?: number;
  contraBase?: ComparacionBase;
}

export function resumenLicitacion(licitacion: Licitacion): ResumenLicitacion {
  const mejores = mejorPropuestaPorRonda(licitacion);
  const primera = mejores[0];
  const ultima = mejores[mejores.length - 1];
  const montoReferencia = licitacion.montoAdjudicado ?? ultima?.monto;
  const rondaReferencia =
    licitacion.montoAdjudicado === undefined ? ultima?.ronda : undefined;
  const ahorro =
    ahorroNegociacion(licitacion) ??
    (primera && ultima && licitacion.estado === "EN_CURSO"
      ? primera.monto - ultima.monto
      : undefined);
  return {
    respuesta: tasaRespuesta(licitacion),
    ahorro,
    montoReferencia,
    rondaReferencia,
    contraBase:
      compararAdjudicadoContraBase(licitacion) ??
      (montoReferencia === undefined
        ? undefined
        : compararContraBase(montoReferencia, licitacion.presupuestoBase)),
  };
}

/** Texto y tono de la diferencia contra el base: por debajo es a favor. */
export function descripcionContraBase(comparacion: ComparacionBase): {
  texto: string;
  tono: "neutro" | "positivo" | "peligro";
} {
  const monto = formatMoneda(Math.abs(comparacion.diferencia));
  const pct = formatPorcentaje(Math.abs(comparacion.fraccion));
  if (comparacion.diferencia === 0) {
    return { texto: "Igual al presupuesto base", tono: "neutro" };
  }
  return comparacion.diferencia < 0
    ? { texto: `${monto} (${pct}) por debajo del base`, tono: "positivo" }
    : { texto: `${monto} (${pct}) por encima del base`, tono: "peligro" };
}

/** Línea de tiempo de la licitación: rondas, descartes y la adjudicación, en orden. */
export function eventosDecision(
  licitacion: Licitacion,
  proveedores: readonly ProveedorNombrado[],
  usuarios: readonly ProveedorNombrado[],
): EventoTimeline[] {
  const eventos: EventoTimeline[] = [];
  const mejores = mejorPropuestaPorRonda(licitacion);
  for (const ronda of licitacion.rondas) {
    const mejor = mejores.find((m) => m.ronda === ronda.numero);
    const respondieron = ronda.propuestas.filter((p) => p.respondio).length;
    const abierta = ronda.estado === "ABIERTA";
    eventos.push({
      id: `ronda-${ronda.numero}`,
      titulo: `Ronda ${ronda.numero}${abierta ? " abierta" : ""}: ${respondieron} de ${ronda.propuestas.length} respondieron`,
      detalle: mejor
        ? `Mejor propuesta: ${nombreProveedor(proveedores, mejor.proveedorId)}, ${formatMoneda(mejor.monto)}`
        : undefined,
      fecha: ronda.fecha,
      tono: abierta ? "ambar" : "azul",
    });
    for (const d of licitacion.descartados.filter((x) => x.ronda === ronda.numero)) {
      eventos.push({
        id: `descarte-${d.proveedorId}`,
        titulo: `Descartado: ${nombreProveedor(proveedores, d.proveedorId)}`,
        detalle: d.motivo,
        tono: "rojo",
      });
    }
  }
  if (licitacion.estado === "ADJUDICADA" && licitacion.ganadorId) {
    const monto =
      licitacion.montoAdjudicado === undefined
        ? ""
        : ` por ${formatMoneda(licitacion.montoAdjudicado)}`;
    const quien = licitacion.adjudicadaPor
      ? ` (${nombreProveedor(usuarios, licitacion.adjudicadaPor)})`
      : "";
    eventos.push({
      id: "adjudicacion",
      titulo: `Adjudicada a ${nombreProveedor(proveedores, licitacion.ganadorId)}${monto}${quien}`,
      detalle: licitacion.motivoSeleccion,
      fecha: licitacion.adjudicadaEn,
      tono: "verde",
    });
  }
  return eventos;
}

/** Id del candidato con la menor oferta (el primero en caso de empate). */
export function candidatoMasBajo(
  candidatos: readonly { id: string; monto: number }[],
): string {
  let mejor: { id: string; monto: number } | undefined;
  for (const c of candidatos) if (!mejor || c.monto < mejor.monto) mejor = c;
  return mejor?.id ?? "";
}

/** Candidatos a ganar: los activos con propuesta en la última ronda cerrada (nunca un descartado). */
export function candidatosAGanar(
  licitacion: Licitacion,
  proveedores: readonly ProveedorNombrado[],
): { id: string; nombre: string; monto: number }[] {
  const ultima = ultimaRondaCerrada(licitacion);
  if (!ultima) return [];
  return proveedoresActivos(licitacion).flatMap((id) => {
    const monto = montoEnRonda(ultima, id);
    return monto === undefined
      ? []
      : [{ id, nombre: nombreProveedor(proveedores, id), monto }];
  });
}

export interface FilaComparativoVista {
  concepto: ConceptoLicitacion;
  precios: { proveedorId: string; precio?: number; esMasBajo: boolean }[];
}

export interface ComparativoVista {
  ronda: number;
  /** La ronda mostrada todavía recibe respuestas: sus precios pueden cambiar. */
  abierta: boolean;
  proveedores: ProveedorNombrado[];
  filas: FilaComparativoVista[];
  totales: { proveedorId: string; total: number; esMasBajo: boolean }[];
}

/** Comparativo por concepto listo para pintar: precio más bajo marcado, sin descartados. */
export function comparativoVista(
  licitacion: Licitacion,
  proveedores: readonly ProveedorNombrado[],
  numeroRonda?: number,
): ComparativoVista | undefined {
  const comparativo = comparativoPorConcepto(licitacion, numeroRonda);
  if (!comparativo || comparativo.proveedorIds.length === 0) return undefined;
  const totalMasBajo = candidatoMasBajo(
    comparativo.proveedorIds.map((id) => ({ id, monto: comparativo.totales[id] ?? 0 })),
  );
  const ronda = licitacion.rondas.find((r) => r.numero === comparativo.ronda);
  return {
    ronda: comparativo.ronda,
    abierta: ronda?.estado === "ABIERTA",
    proveedores: comparativo.proveedorIds.map((id) => ({
      id,
      nombre: nombreProveedor(proveedores, id),
    })),
    filas: comparativo.filas.map((fila) => ({
      concepto: fila.concepto,
      precios: comparativo.proveedorIds.map((id) => ({
        proveedorId: id,
        precio: fila.precios[id],
        esMasBajo: fila.masBajoId === id,
      })),
    })),
    totales: comparativo.proveedorIds.map((id) => ({
      proveedorId: id,
      total: comparativo.totales[id] ?? 0,
      esMasBajo: id === totalMasBajo,
    })),
  };
}

/** Por qué no se puede hacer cada acción (`undefined` si se puede), con el mensaje de su validador. */
export interface MotivosAcciones {
  catalogo?: string;
  invitaciones?: string;
  respuesta?: string;
  cerrarRonda?: string;
  registrarRonda?: string;
  descartar?: string;
  adjudicar?: string;
}

export function motivosAcciones(licitacion: Licitacion): MotivosAcciones {
  const adjudicada =
    licitacion.estado !== "EN_CURSO" ? "La licitación ya está adjudicada." : undefined;
  const abierta = rondaAbierta(licitacion);
  const activos = proveedoresActivos(licitacion);
  const conCatalogo = tieneCatalogo(licitacion);
  const sinPendientes =
    pendientesDeInvitar(licitacion).length === 0
      ? "Todos los participantes de la ronda ya tienen su invitación."
      : undefined;
  return {
    catalogo: errorEdicionCatalogo(licitacion),
    invitaciones: errorInvitaciones(licitacion) ?? sinPendientes,
    respuesta:
      adjudicada ??
      (!conCatalogo
        ? "Sin catálogo, las propuestas se registran por ronda con su monto."
        : abierta
          ? undefined
          : "No hay una ronda abierta: envía invitaciones para abrir la siguiente."),
    cerrarRonda: adjudicada ?? errorCierreRonda(licitacion),
    registrarRonda:
      adjudicada ??
      (conCatalogo
        ? "Con catálogo, la ronda se abre al enviar invitaciones y se responde por precio unitario."
        : activos.length === 0
          ? "No quedan proveedores en la competencia."
          : undefined),
    descartar:
      adjudicada ??
      (activos.length === 0
        ? "No quedan proveedores en la competencia."
        : rondasCerradas(licitacion).length === 0
          ? "Descarta después de cerrar al menos una ronda."
          : errorDescarte(licitacion, activos[0], "motivo")),
    adjudicar:
      adjudicada ??
      (abierta
        ? "Cierra la ronda abierta."
        : rondasCerradas(licitacion).length === 0
          ? "Registra al menos una ronda antes de adjudicar."
          : undefined),
  };
}
