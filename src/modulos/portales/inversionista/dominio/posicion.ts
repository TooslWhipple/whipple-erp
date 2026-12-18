import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { finDeMes, sumarMeses } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type {
  DatosDelPortalInversionista,
  EstadoDeCuentaTrimestral,
  FiltroDeMovimientos,
  MovimientoDeCapital,
  PosicionEnFondo,
  PuntoDeValor,
  ReporteDeFondo,
  ResumenDelInversionista,
  TipoDeMovimiento,
  TotalesDeMovimientos,
} from "./tipos";

/*
 * Reglas del portal de inversionistas (decisiones 4 y 5 del sub-plan 20):
 * puras, sobre lo que ya leyó el portal. Sin TIR (decisión 61): el múltiplo
 * es (distribuido + valor de la participación) ÷ aportado.
 */

export const ETIQUETA_TIPO_DE_MOVIMIENTO: Readonly<Record<TipoDeMovimiento, string>> = {
  APORTACION: "Aportación",
  DISTRIBUCION: "Distribución",
};

const TRIMESTRE = /^(\d{4})-T([1-4])$/;

/** «2026-T2» de una fecha. */
export function trimestreDe(fecha: FechaISO): string {
  const [anio, mes] = fecha.split("-").map(Number);
  return `${anio}-T${Math.ceil(mes / 3)}`;
}

/** Primer día del trimestre «AAAA-T1» a «AAAA-T4». */
export function inicioDeTrimestre(trimestre: string): FechaISO {
  const partes = TRIMESTRE.exec(trimestre);
  if (!partes) {
    throw new Error(`Trimestre inválido: ${trimestre}`);
  }
  const mes = (Number(partes[2]) - 1) * 3 + 1;
  return `${partes[1]}-${String(mes).padStart(2, "0")}-01`;
}

/** Último día del trimestre. */
export function corteDeTrimestre(trimestre: string): FechaISO {
  return finDeMes(sumarMeses(inicioDeTrimestre(trimestre), 2));
}

/** El trimestre `trimestres` después (o antes, si es negativo) del dado. */
export function desplazarTrimestre(trimestre: string, trimestres: number): string {
  return trimestreDe(sumarMeses(inicioDeTrimestre(trimestre), trimestres * 3));
}

/** Los trimestres de `desde` a `hasta`, ambos incluidos y sin huecos. */
export function trimestresEntre(desde: string, hasta: string): string[] {
  const lista: string[] = [];
  for (let t = desde; t <= hasta; t = desplazarTrimestre(t, 1)) {
    lista.push(t);
  }
  return lista;
}

/**
 * Aportaciones acumuladas de todos los inversionistas de un fondo al corte
 * de cada trimestre, desde el de la primera aportación hasta el de `hoy`
 * (el último acumula solo hasta `hoy`). Sin aportaciones, ninguna clave.
 */
export function aportadoAcumuladoPorTrimestre(
  aportaciones: readonly MovimientoDeCapital[],
  hoy: FechaISO,
): Record<string, number> {
  const hechas = aportaciones.filter((m) => m.tipo === "APORTACION" && m.fecha <= hoy);
  if (hechas.length === 0) {
    return {};
  }
  const primera = trimestreDe(hechas.reduce((a, m) => (m.fecha < a ? m.fecha : a), hoy));
  const acumulado: Record<string, number> = {};
  for (const trimestre of trimestresEntre(primera, trimestreDe(hoy))) {
    const corte = corteDeTrimestre(trimestre);
    acumulado[trimestre] = sumar(
      hechas.filter((m) => m.fecha <= corte).map((m) => m.monto),
    );
  }
  return acumulado;
}

/** Valor de una participación sobre el valor neto de un fondo, a centavos. */
export function valorDeParticipacion(participacion: number, valorNeto: number): number {
  return redondearCentavos(participacion * valorNeto);
}

function multiploDe(distribuido: number, valor: number, aportado: number): number | null {
  return aportado > 0 ? (distribuido + valor) / aportado : null;
}

function montoDe(
  movimientos: readonly MovimientoDeCapital[],
  tipo: MovimientoDeCapital["tipo"],
  fondoId: string | undefined,
  hasta?: FechaISO,
  desde?: FechaISO,
): number {
  return sumar(
    movimientos
      .filter(
        (m) =>
          m.tipo === tipo &&
          (fondoId === undefined || m.fondoId === fondoId) &&
          (hasta === undefined || m.fecha <= hasta) &&
          (desde === undefined || m.fecha >= desde),
      )
      .map((m) => m.monto),
  );
}

/** Participación actual: lo que aportó ÷ lo aportado por todos (clave mayor). */
function participacionActual(
  fondoId: string,
  aportado: number,
  datos: DatosDelPortalInversionista,
): number {
  const claves = Object.keys(datos.aportadoDelFondo[fondoId] ?? {}).sort();
  const total =
    claves.length > 0 ? datos.aportadoDelFondo[fondoId][claves[claves.length - 1]] : 0;
  return total > 0 ? aportado / total : 0;
}

function ultimoReporte(
  fondoId: string,
  datos: DatosDelPortalInversionista,
): ReporteDeFondo | undefined {
  return datos.reportes
    .filter((r) => r.fondoId === fondoId)
    .reduce<ReporteDeFondo | undefined>(
      (ultimo, r) => (!ultimo || r.trimestre > ultimo.trimestre ? r : ultimo),
      undefined,
    );
}

export function posicionEnFondo(
  fondoId: string,
  datos: DatosDelPortalInversionista,
): PosicionEnFondo {
  const comprometido = sumar(
    datos.compromisos
      .filter((c) => c.fondoId === fondoId)
      .map((c) => c.montoComprometido),
  );
  const aportado = montoDe(datos.movimientos, "APORTACION", fondoId);
  const distribuido = montoDe(datos.movimientos, "DISTRIBUCION", fondoId);
  const participacion = participacionActual(fondoId, aportado, datos);
  const reporte = ultimoReporte(fondoId, datos);
  const valorParticipacion = reporte
    ? valorDeParticipacion(participacion, reporte.valorNeto)
    : 0;
  return {
    fondoId,
    comprometido,
    aportado,
    porLlamar: Math.max(0, redondearCentavos(comprometido - aportado)),
    distribuido,
    participacion,
    valorParticipacion,
    multiplo: multiploDe(distribuido, valorParticipacion, aportado),
  };
}

/** Totales de todos sus fondos; el múltiplo sale de los totales, no promediado. */
export function resumenDelInversionista(
  datos: DatosDelPortalInversionista,
): ResumenDelInversionista {
  const posiciones = datos.fondos.map((f) => posicionEnFondo(f.id, datos));
  const total = (
    campo:
      "comprometido" | "aportado" | "porLlamar" | "distribuido" | "valorParticipacion",
  ) => sumar(posiciones.map((p) => p[campo]));
  const aportado = total("aportado");
  const distribuido = total("distribuido");
  const valorActual = total("valorParticipacion");
  return {
    comprometido: total("comprometido"),
    aportado,
    porLlamar: total("porLlamar"),
    distribuido,
    valorActual,
    multiplo: multiploDe(distribuido, valorActual, aportado),
  };
}

/** Valor de su participación al corte de un trimestre (0 sin reporte). */
function valorEnTrimestre(
  fondoId: string,
  trimestre: string,
  datos: DatosDelPortalInversionista,
): number {
  const reporte = datos.reportes.find(
    (r) => r.fondoId === fondoId && r.trimestre === trimestre,
  );
  if (!reporte) {
    return 0;
  }
  const aportado = montoDe(
    datos.movimientos,
    "APORTACION",
    fondoId,
    corteDeTrimestre(trimestre),
  );
  const total = datos.aportadoDelFondo[fondoId]?.[trimestre] ?? 0;
  return valorDeParticipacion(total > 0 ? aportado / total : 0, reporte.valorNeto);
}

/** Un punto por trimestre con reporte, del más antiguo al más reciente. */
export function valorPorTrimestre(
  fondoId: string,
  datos: DatosDelPortalInversionista,
): PuntoDeValor[] {
  return datos.reportes
    .filter((r) => r.fondoId === fondoId)
    .map((r) => r.trimestre)
    .sort()
    .map((trimestre) => ({
      trimestre,
      valor: valorEnTrimestre(fondoId, trimestre, datos),
    }));
}

export function estadoDeCuentaTrimestral(
  fondoId: string,
  trimestre: string,
  datos: DatosDelPortalInversionista,
): EstadoDeCuentaTrimestral {
  const inicio = inicioDeTrimestre(trimestre);
  const corte = corteDeTrimestre(trimestre);
  const valorInicial = valorEnTrimestre(
    fondoId,
    desplazarTrimestre(trimestre, -1),
    datos,
  );
  const valorFinal = valorEnTrimestre(fondoId, trimestre, datos);
  const aportaciones = montoDe(datos.movimientos, "APORTACION", fondoId, corte, inicio);
  const distribuciones = montoDe(
    datos.movimientos,
    "DISTRIBUCION",
    fondoId,
    corte,
    inicio,
  );
  return {
    valorInicial,
    aportaciones,
    distribuciones,
    plusvalia: redondearCentavos(
      valorFinal - valorInicial - aportaciones + distribuciones,
    ),
    valorFinal,
  };
}

/** «1.50x»; «—» sin múltiplo. */
export function formatoMultiplo(multiplo: number | null): string {
  return multiplo === null ? "—" : `${multiplo.toFixed(2)}x`;
}

/** Del más reciente al más antiguo; en el mismo día, el id mayor primero. */
export function filtrarMovimientos(
  movimientos: readonly MovimientoDeCapital[],
  filtro: FiltroDeMovimientos,
): MovimientoDeCapital[] {
  return movimientos
    .filter(
      (m) =>
        (filtro.tipo === "TODOS" || m.tipo === filtro.tipo) &&
        (filtro.fondoId === undefined || m.fondoId === filtro.fondoId),
    )
    .sort((a, b) =>
      a.fecha === b.fecha ? b.id.localeCompare(a.id) : b.fecha.localeCompare(a.fecha),
    );
}

export function totalesDeMovimientos(
  movimientos: readonly MovimientoDeCapital[],
): TotalesDeMovimientos {
  return {
    aportaciones: montoDe(movimientos, "APORTACION", undefined),
    distribuciones: montoDe(movimientos, "DISTRIBUCION", undefined),
  };
}
