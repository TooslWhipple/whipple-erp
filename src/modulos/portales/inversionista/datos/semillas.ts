import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { sumarDias } from "@/nucleo/fechas";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import {
  corteDeTrimestre,
  desplazarTrimestre,
  inicioDeTrimestre,
  trimestreDe,
  trimestresEntre,
} from "../dominio/posicion";
import type {
  CompromisoDeCapital,
  Fondo,
  Inversionista,
  MovimientoDeCapital,
  ReporteDeFondo,
} from "../dominio/tipos";

/*
 * Semillas del portal de inversionistas (decisión 9 del sub-plan 20),
 * deterministas y calculadas desde `hoy`, con nombres inventados. Ocho
 * inversionistas, tres fondos y 16 compromisos; aportaciones y
 * distribuciones de los 8 últimos trimestres cerrados y un reporte por fondo
 * y trimestre. Todos los inversionistas de un fondo llaman capital en los
 * mismos cuatro trimestres y reciben distribuciones proporcionales a lo que
 * llevan aportado, así el múltiplo de todos es el del fondo (entre 1.05 y
 * 1.6). Ningún movimiento queda fuera de esos 8 trimestres. Diseño propio,
 * por validar con Allan.
 */

const TRIMESTRES_SEMBRADOS = 8;
/** Trimestres, desde el primero, en que se llama capital. */
const LLAMADAS_DE_CAPITAL = 4;
/** Primer trimestre (desde 0) con distribución. */
const PRIMERA_DISTRIBUCION = 3;

interface DefinicionDeFondo {
  nombre: string;
  estrategia: string;
  capitalObjetivo: number;
  /** Fracción del compromiso que se llega a llamar. */
  llamado: number;
  /** Múltiplo del fondo al último trimestre. */
  multiplo: number;
  /** Inversionista (por orden, desde 0) y monto comprometido. */
  compromisos: readonly (readonly [number, number])[];
}

const INVERSIONISTAS: readonly (readonly [string, string])[] = [
  ["Patricia Elizondo Garza", "patricia.elizondo@grupodemo.mx"],
  ["Rodrigo Valdés Treviño", "rodrigo.valdes@grupodemo.mx"],
  ["Mariana Cantú Leal", "mariana.cantu@grupodemo.mx"],
  ["Héctor Salinas Ibarra", "hector.salinas@grupodemo.mx"],
  ["Inmobiliaria Santa Lucía", "contacto.santalucia@grupodemo.mx"],
  ["Arturo Benavides Cruz", "arturo.benavides@grupodemo.mx"],
  ["Fideicomiso Familiar Rangel", "fideicomiso.rangel@grupodemo.mx"],
  ["Sofía Montemayor Díaz", "sofia.montemayor@grupodemo.mx"],
];

const FONDOS: readonly DefinicionDeFondo[] = [
  {
    nombre: "Fondo Plazas del Norte I",
    estrategia: "Plazas comerciales estabilizadas en el norte del país",
    capitalObjetivo: 12_000_000,
    llamado: 1,
    multiplo: 1.32,
    compromisos: [
      [0, 2_000_000],
      [1, 3_000_000],
      [2, 1_500_000],
      [3, 1_000_000],
      [4, 2_500_000],
    ],
  },
  {
    nombre: "Fondo Naves Industriales Bajío",
    estrategia: "Naves industriales con contratos de renta de largo plazo",
    capitalObjetivo: 10_000_000,
    llamado: 1,
    multiplo: 1.22,
    compromisos: [
      [1, 2_000_000],
      [3, 1_500_000],
      [5, 2_000_000],
      [6, 2_500_000],
      [7, 1_000_000],
    ],
  },
  {
    nombre: "Fondo Residencial Occidente",
    estrategia: "Desarrollo residencial en etapas, con capital aún por llamar",
    capitalObjetivo: 9_000_000,
    llamado: 0.6,
    multiplo: 1.1,
    compromisos: [
      [0, 1_000_000],
      [2, 2_000_000],
      [4, 1_500_000],
      [5, 1_000_000],
      [6, 1_500_000],
      [7, 1_000_000],
    ],
  },
];

const COMENTARIOS: readonly string[] = [
  "Ocupación estable y cobranza al corriente.",
  "Avance de obra conforme al calendario.",
  "Se renovaron contratos de renta con ajuste por inflación.",
  "Sin eventos relevantes en el trimestre.",
  "Se mantuvo el valor de los activos del fondo.",
];

function momento(fecha: FechaISO): MomentoISO {
  return `${fecha}T09:00:00-06:00`;
}

function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

/** Los 8 últimos trimestres cerrados: su corte es igual o anterior a `hoy`. */
function trimestresSembrados(hoy: FechaISO): string[] {
  const actual = trimestreDe(hoy);
  const ultimo =
    corteDeTrimestre(actual) <= hoy ? actual : desplazarTrimestre(actual, -1);
  return trimestresEntre(desplazarTrimestre(ultimo, -(TRIMESTRES_SEMBRADOS - 1)), ultimo);
}

export function semillaInversionistas(hoy: FechaISO): Inversionista[] {
  return INVERSIONISTAS.map(([nombre, correo], i) => ({
    id: idDe("inv", i),
    nombre,
    correo,
    activo: true,
    creadoEn: momento(sumarDias(hoy, -400)),
    actualizadoEn: momento(sumarDias(hoy, -400)),
  }));
}

export function semillaFondos(hoy: FechaISO): Fondo[] {
  const inicio = inicioDeTrimestre(trimestresSembrados(hoy)[0]);
  return FONDOS.map((fondo, i) => ({
    id: idDe("fon", i),
    nombre: fondo.nombre,
    estrategia: fondo.estrategia,
    fechaDeInicio: inicio,
    capitalObjetivo: fondo.capitalObjetivo,
    creadoEn: momento(inicio),
    actualizadoEn: momento(inicio),
  }));
}

export function semillaCompromisos(hoy: FechaISO): CompromisoDeCapital[] {
  const inicio = inicioDeTrimestre(trimestresSembrados(hoy)[0]);
  return FONDOS.flatMap((fondo, f) =>
    fondo.compromisos.map(([i, monto]) => ({ f, i, monto })),
  ).map(({ f, i, monto }, orden) => ({
    id: idDe("cpc", orden),
    inversionistaId: idDe("inv", i),
    fondoId: idDe("fon", f),
    montoComprometido: monto,
    fecha: inicio,
    creadoEn: momento(inicio),
    actualizadoEn: momento(inicio),
  }));
}

/**
 * Movimientos y reportes de la cartera. Se construyen juntos porque el valor
 * neto de cada reporte sale de lo aportado y lo distribuido al corte.
 */
function construirCartera(hoy: FechaISO): {
  movimientos: MovimientoDeCapital[];
  reportes: ReporteDeFondo[];
} {
  const trimestres = trimestresSembrados(hoy);
  const compromisos = semillaCompromisos(hoy);
  const movimientos: MovimientoDeCapital[] = [];
  const reportes: ReporteDeFondo[] = [];

  FONDOS.forEach((definicion, f) => {
    const fondoId = idDe("fon", f);
    const propios = compromisos.filter((c) => c.fondoId === fondoId);
    const prng = crearPrng(semillaDeTexto(`inversionistas-${fondoId}`));
    const desdeMovimientos = movimientos.length;

    trimestres.forEach((trimestre, t) => {
      const inicio = inicioDeTrimestre(trimestre);
      const tasa = redondearCentavos(0.012 + prng.siguiente() * 0.01);
      const llamada = t < LLAMADAS_DE_CAPITAL ? prng.entero(10, 30) : 0;
      const reparto = t >= PRIMERA_DISTRIBUCION ? prng.entero(60, 75) : 0;
      for (const compromiso of propios) {
        const llamado = Math.round(compromiso.montoComprometido * definicion.llamado);
        if (t < LLAMADAS_DE_CAPITAL) {
          movimientos.push(
            movimientoDe(movimientos.length, compromiso, "APORTACION", {
              monto: llamado / LLAMADAS_DE_CAPITAL,
              fecha: sumarDias(inicio, llamada),
              concepto: `Llamada de capital ${t + 1}`,
            }),
          );
        }
        if (t >= PRIMERA_DISTRIBUCION) {
          const aportado = sumar(
            movimientos
              .filter(
                (m) =>
                  m.fondoId === fondoId &&
                  m.inversionistaId === compromiso.inversionistaId &&
                  m.tipo === "APORTACION",
              )
              .map((m) => m.monto),
          );
          movimientos.push(
            movimientoDe(movimientos.length, compromiso, "DISTRIBUCION", {
              monto: Math.round(aportado * tasa),
              fecha: sumarDias(inicio, reparto),
              concepto: `Distribución de ${trimestre}`,
            }),
          );
        }
      }

      const corte = corteDeTrimestre(trimestre);
      const delFondo = movimientos
        .slice(desdeMovimientos)
        .filter((m) => m.fecha <= corte);
      const aportado = sumar(
        delFondo.filter((m) => m.tipo === "APORTACION").map((m) => m.monto),
      );
      const distribuido = sumar(
        delFondo.filter((m) => m.tipo === "DISTRIBUCION").map((m) => m.monto),
      );
      const multiplo = 1 + ((definicion.multiplo - 1) * (t + 1)) / trimestres.length;
      reportes.push({
        id: idDe("rfo", reportes.length),
        fondoId,
        trimestre,
        fechaDeCorte: corte,
        valorNeto: Math.round(aportado * multiplo - distribuido),
        comentario: COMENTARIOS[(t + f) % COMENTARIOS.length],
        creadoEn: momento(corte),
        actualizadoEn: momento(corte),
      });
    });
  });
  return { movimientos, reportes };
}

function movimientoDe(
  indice: number,
  compromiso: CompromisoDeCapital,
  tipo: MovimientoDeCapital["tipo"],
  datos: Pick<MovimientoDeCapital, "monto" | "fecha" | "concepto">,
): MovimientoDeCapital {
  return {
    id: idDe("mvc", indice),
    inversionistaId: compromiso.inversionistaId,
    fondoId: compromiso.fondoId,
    tipo,
    ...datos,
    creadoEn: momento(datos.fecha),
    actualizadoEn: momento(datos.fecha),
  };
}

export function semillaMovimientosDeCapital(hoy: FechaISO): MovimientoDeCapital[] {
  return construirCartera(hoy).movimientos;
}

export function semillaReportesDeFondo(hoy: FechaISO): ReporteDeFondo[] {
  return construirCartera(hoy).reportes;
}
