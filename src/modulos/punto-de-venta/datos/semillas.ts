import { semillaProductos } from "@/modulos/catalogos";
import { sumarDias, sumarDiasHabiles } from "@/nucleo/fechas";
import { normalizarBusqueda } from "@/nucleo/formato";
import { crearPrng } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import {
  DENOMINACIONES_MXN,
  LIMITE_DE_EFECTIVO_POR_OMISION,
  corteFinal,
} from "../dominio/caja";
import type {
  Caja,
  ConteoDeEfectivo,
  MovimientoDeCaja,
  PesoDeProducto,
  SesionDeCaja,
} from "../dominio/tipos";

/*
 * Semillas del punto de venta (decisión 20 del sub-plan 14): puras,
 * deterministas y calculadas desde `hoy`. Los turnos de días anteriores están
 * cerrados: apertura, un retiro y el corte final. Los de hoy están abiertos y
 * sin movimientos, para vender sin abrir caja. Ninguno trae ventas (decisión
 * 9) ni hay pagos sembrados.
 */

const SEMILLA_TURNOS = 2026_12_14;

/** La cajera de la demo (`usr-019`, decisión 18) y su caja. */
export const ID_CAJERA_DEMO = "usr-019";
export const ID_CAJA_DE_LA_CAJERA = "caja-0001";

/** La administradora del sistema, que también vende en las demostraciones. */
export const ID_ADMINISTRADORA_DEMO = "usr-002";
export const ID_CAJA_DE_LA_ADMINISTRADORA = "caja-0002";

/** Días hábiles hacia atrás con un turno cerrado de la caja de la cajera. */
const TURNOS_SEMBRADOS = 14;

/** Turnos (por su posición, del más viejo al más reciente) con faltante y con sobrante. */
const TURNO_CON_FALTANTE = 4;
const TURNO_CON_SOBRANTE = 10;
const FALTANTE = 20;
const SOBRANTE = 10;

const FONDOS: readonly number[] = [1_500, 2_000];

/** Paridad de los turnos de hoy, dentro del rango de los turnos cerrados. */
const PARIDAD_DE_HOY = 17.6;

/** Turnos abiertos el día de la siembra. */
const TURNOS_DE_HOY: readonly {
  cajaId: string;
  cajeroId: string;
  hora: string;
  fondoInicial: number;
}[] = [
  {
    cajaId: ID_CAJA_DE_LA_CAJERA,
    cajeroId: ID_CAJERA_DEMO,
    hora: "08:00",
    fondoInicial: 1_500,
  },
  {
    cajaId: ID_CAJA_DE_LA_ADMINISTRADORA,
    cajeroId: ID_ADMINISTRADORA_DEMO,
    hora: "08:15",
    fondoInicial: 2_000,
  },
];

function momento(fecha: FechaISO, hora: string): MomentoISO {
  return `${fecha}T${hora}:00-06:00`;
}

function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

export function semillaCajas(hoy: FechaISO): Caja[] {
  const creadoEn = momento(sumarDias(hoy, -180), "09:00");
  const [matriz, guadalajara] = IDS_SUCURSALES_DEMO;
  const cajas: Omit<Caja, "id" | "creadoEn" | "actualizadoEn">[] = [
    {
      nombre: "Caja 1 Matriz",
      sucursalId: matriz,
      usuarioId: ID_CAJERA_DEMO,
      limiteDeEfectivo: LIMITE_DE_EFECTIVO_POR_OMISION,
    },
    {
      nombre: "Caja 2 Matriz",
      sucursalId: matriz,
      limiteDeEfectivo: LIMITE_DE_EFECTIVO_POR_OMISION,
    },
    {
      nombre: "Caja Guadalajara",
      sucursalId: guadalajara,
      limiteDeEfectivo: LIMITE_DE_EFECTIVO_POR_OMISION,
    },
    {
      nombre: "Caja 3 Matriz",
      sucursalId: matriz,
      limiteDeEfectivo: LIMITE_DE_EFECTIVO_POR_OMISION,
    },
  ];
  return cajas.map((caja, indice) => ({
    ...caja,
    id: idDe("caja", indice),
    creadoEn,
    actualizadoEn: creadoEn,
  }));
}

/** El efectivo en piezas, de la denominación más alta a la más baja. */
function desglosar(monto: number): ConteoDeEfectivo {
  const piezas: Record<string, number> = {};
  let resto = Math.round(monto * 100);
  for (const denominacion of DENOMINACIONES_MXN) {
    const centavos = Math.round(denominacion.valor * 100);
    const cantidad = Math.floor(resto / centavos);
    if (cantidad > 0) {
      piezas[denominacion.clave] = cantidad;
      resto -= cantidad * centavos;
    }
  }
  return { piezas, dolares: 0 };
}

interface Turnos {
  sesiones: SesionDeCaja[];
  movimientos: MovimientoDeCaja[];
}

function construirTurnos(hoy: FechaISO): Turnos {
  const prng = crearPrng(SEMILLA_TURNOS);
  const [caja] = semillaCajas(hoy);
  const fechas = Array.from({ length: TURNOS_SEMBRADOS }, (_, i) =>
    sumarDiasHabiles(hoy, -(TURNOS_SEMBRADOS - i)),
  );
  const sesiones: SesionDeCaja[] = [];
  const movimientos: MovimientoDeCaja[] = [];
  fechas.forEach((fecha, indice) => {
    const id = idDe("ses", indice);
    const abiertaEn = momento(fecha, "08:30");
    const cerradaEn = momento(fecha, "19:00");
    const fondoInicial = prng.elegir(FONDOS);
    const retiro: MovimientoDeCaja = {
      id: idDe("mca", indice),
      sucursalId: caja.sucursalId,
      sesionId: id,
      tipo: "RETIRO",
      monto: prng.entero(4, 12) * 50,
      referencia: "Retiro para depósito",
      registradoEn: momento(fecha, "14:00"),
      registradoPor: ID_CAJERA_DEMO,
      creadoEn: momento(fecha, "14:00"),
      actualizadoEn: momento(fecha, "14:00"),
    };
    const base: SesionDeCaja = {
      id,
      sucursalId: caja.sucursalId,
      cajaId: caja.id,
      cajeroId: ID_CAJERA_DEMO,
      fecha,
      fondoInicial,
      tipoCambio: prng.entero(1_720, 1_790) / 100,
      estado: "CERRADA",
      abiertaEn,
      cerradaEn,
      creadoEn: abiertaEn,
      actualizadoEn: cerradaEn,
    };
    const ajuste =
      indice === TURNO_CON_FALTANTE
        ? -FALTANTE
        : indice === TURNO_CON_SOBRANTE
          ? SOBRANTE
          : 0;
    const contado = fondoInicial - retiro.monto + ajuste;
    const notas =
      ajuste < 0
        ? "Faltante en el conteo"
        : ajuste > 0
          ? "Sobrante en el conteo"
          : undefined;
    sesiones.push({
      ...base,
      corte: corteFinal(base, [retiro], desglosar(contado), notas),
    });
    movimientos.push(retiro);
  });
  return { sesiones, movimientos };
}

function turnosDeHoy(hoy: FechaISO): SesionDeCaja[] {
  const cajas = new Map(semillaCajas(hoy).map((caja) => [caja.id, caja]));
  return TURNOS_DE_HOY.flatMap(({ cajaId, cajeroId, hora, fondoInicial }, indice) => {
    const caja = cajas.get(cajaId);
    if (!caja) return [];
    const abiertaEn = momento(hoy, hora);
    return [
      {
        id: idDe("ses", TURNOS_SEMBRADOS + indice),
        sucursalId: caja.sucursalId,
        cajaId,
        cajeroId,
        fecha: hoy,
        fondoInicial,
        tipoCambio: PARIDAD_DE_HOY,
        estado: "ABIERTA" as const,
        abiertaEn,
        creadoEn: abiertaEn,
        actualizadoEn: abiertaEn,
      },
    ];
  });
}

export function semillaSesiones(hoy: FechaISO): SesionDeCaja[] {
  return [...construirTurnos(hoy).sesiones, ...turnosDeHoy(hoy)];
}

export function semillaMovimientosDeCaja(hoy: FechaISO): MovimientoDeCaja[] {
  return construirTurnos(hoy).movimientos;
}

/** Palabras con que empieza la descripción de los productos que llevan peso (decisión 10). */
export const PALABRAS_CON_PESO: readonly string[] = [
  "varilla",
  "alambre",
  "malla",
  "clavo",
  "cable",
];

/**
 * Equivalencias por unidad de venta, del inicio de la descripción más
 * específico al más general: un producto en kilos pesa 1 kg por «pieza» y uno
 * en metros mide 1 m por «pieza» (decisión 10).
 */
const EQUIVALENCIAS: readonly {
  prefijo: string;
  kgPorPieza: number;
  metrosPorPieza?: number;
}[] = [
  { prefijo: 'varilla corrugada 3/8"', kgPorPieza: 6.72, metrosPorPieza: 12 },
  { prefijo: 'varilla corrugada 1/2"', kgPorPieza: 11.92, metrosPorPieza: 12 },
  { prefijo: "varilla", kgPorPieza: 8.9, metrosPorPieza: 12 },
  { prefijo: "malla", kgPorPieza: 113, metrosPorPieza: 40 },
  { prefijo: "cable thw calibre 12", kgPorPieza: 0.036, metrosPorPieza: 1 },
  { prefijo: "cable thw calibre 10", kgPorPieza: 0.054, metrosPorPieza: 1 },
  { prefijo: "cable", kgPorPieza: 0.05, metrosPorPieza: 1 },
  { prefijo: "alambre", kgPorPieza: 1 },
  { prefijo: "clavo", kgPorPieza: 1 },
];

export function semillaPesos(hoy: FechaISO): PesoDeProducto[] {
  const creadoEn = momento(sumarDias(hoy, -180), "09:00");
  return semillaProductos(hoy)
    .flatMap((producto) => {
      const descripcion = normalizarBusqueda(producto.descripcion);
      const equivalencia = EQUIVALENCIAS.find((fila) =>
        descripcion.startsWith(fila.prefijo),
      );
      return equivalencia
        ? [
            {
              productoId: producto.id,
              kgPorPieza: equivalencia.kgPorPieza,
              ...(equivalencia.metrosPorPieza === undefined
                ? {}
                : { metrosPorPieza: equivalencia.metrosPorPieza }),
            },
          ]
        : [];
    })
    .map((peso, indice) => ({
      ...peso,
      id: idDe("pes", indice),
      creadoEn,
      actualizadoEn: creadoEn,
    }));
}
