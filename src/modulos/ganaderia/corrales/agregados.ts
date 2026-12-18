import type { TonoChip } from "@/components/shared";
import {
  formatCantidad,
  formatKilos,
  formatMoneda,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { promedio } from "@/nucleo/numeros";
import type { FechaISO } from "@/nucleo/tipos";

import { enPuntos, formatGdp } from "../comun/piezas";
import { precioVigente } from "../dominio/alimentacion";
import {
  alcanzaObjetivo,
  costoDeRacion,
  diaDelCiclo,
  ETIQUETA_ZONA,
  FACTOR_DE_RACION,
  mermaDePeso,
  PARAMETROS_POR_CLASE,
} from "../dominio/parametros";
import {
  accionesSugeridas,
  entradaDeMargen,
  gdpReal,
  margenProyectado,
  pesajeDeReimplante,
  pesoFinalProyectado,
  pesoOriginal,
  precisionDelModelo,
  sensibilidad,
  serieDeCurva,
  tonoDeMargen,
  type FilaDeCurva,
  type PesoFinalProyectado,
} from "../dominio/proyeccion";
import type {
  CicloDeEngorda,
  ConsumoDiario,
  Corral,
  ListaDePrecio,
  Pesaje,
  ProveedorDeGanado,
} from "../dominio/tipos";

/*
 * Lo que pinta «Corrales y proyección» (pasos 7 y 8 del sub-plan 19): la
 * tabla de ciclos abiertos con sus indicadores y el expediente del ciclo
 * elegido. Todo se calcula con las funciones del dominio.
 */

/** Texto del margen cuando falta el precio de venta de la clase o el del maíz. */
export const SIN_PRECIO = "Sin precio";

/** Lo que se ve cuando un dato aún no existe (el reimplante, p. ej.). */
const PENDIENTE = "Pendiente";

/** Los datos que leen la tabla y el expediente. */
export interface DatosDeCorrales {
  ciclos: readonly CicloDeEngorda[];
  corrales: readonly Corral[];
  proveedores: readonly ProveedorDeGanado[];
  pesajes: readonly Pesaje[];
  consumos: readonly ConsumoDiario[];
  listas: readonly ListaDePrecio[];
}

export interface FilaDeCiclo {
  ciclo: CicloDeEngorda;
  corral: string;
  proveedor: string;
  /** "B · Norte". */
  claseYZona: string;
  dia: number;
  /** "día 49 de 198". */
  diaTexto: string;
  /** Kilos por cabeza del último pesaje, o `undefined` sin pesajes. */
  ultimoPeso: number | undefined;
  pesoFinal: PesoFinalProyectado;
  /** Margen proyectado, o `undefined` sin precio vigente. */
  margen: number | undefined;
  tonoMargen: TonoChip | undefined;
}

function claveDeCorral(corrales: readonly Corral[], ciclo: CicloDeEngorda): string {
  return corrales.find((c) => c.id === ciclo.corralId)?.clave ?? ciclo.folio;
}

/** El margen proyectado de un ciclo vivo, o `undefined` sin precio vigente. */
function margenDe(ciclo: CicloDeEngorda, datos: DatosDeCorrales, hoy: FechaISO) {
  const entrada = entradaDeMargen(
    ciclo,
    datos.pesajes,
    datos.consumos,
    datos.listas,
    hoy,
  );
  return entrada ? margenProyectado(entrada).margen : undefined;
}

/** Último pesaje del ciclo por día (y, en el mismo día, el último registrado). */
function ultimoPesaje(
  ciclo: CicloDeEngorda,
  pesajes: readonly Pesaje[],
): Pesaje | undefined {
  let ultimo: Pesaje | undefined;
  for (const pesaje of pesajes) {
    if (pesaje.cicloId === ciclo.id && (!ultimo || pesaje.dia >= ultimo.dia))
      ultimo = pesaje;
  }
  return ultimo;
}

/** Las filas de los ciclos abiertos, por clave de corral. */
export function filasDeCiclos(datos: DatosDeCorrales, hoy: FechaISO): FilaDeCiclo[] {
  return datos.ciclos
    .filter((ciclo) => ciclo.estado === "ABIERTO")
    .map((ciclo): FilaDeCiclo => {
      const dia = diaDelCiclo(ciclo, hoy);
      const margen = margenDe(ciclo, datos, hoy);
      return {
        ciclo,
        corral: claveDeCorral(datos.corrales, ciclo),
        proveedor:
          datos.proveedores.find((p) => p.id === ciclo.proveedorId)?.nombre ??
          ciclo.proveedorId,
        claseYZona: `${ciclo.clase} · ${ETIQUETA_ZONA[ciclo.zona]}`,
        dia,
        diaTexto: `día ${formatNumero(dia)} de ${formatNumero(ciclo.diasDelCiclo)}`,
        ultimoPeso: ultimoPesaje(ciclo, datos.pesajes)?.pesoPromedio,
        pesoFinal: pesoFinalProyectado(ciclo, datos.pesajes),
        margen,
        tonoMargen: margen === undefined ? undefined : tonoDeMargen(margen, ciclo.clase),
      };
    })
    .sort((a, b) => (a.corral < b.corral ? -1 : a.corral > b.corral ? 1 : 0));
}

export interface IndicadoresDeCorrales {
  abiertos: number;
  cabezas: number;
  pesoFinalPromedio: number;
  /** Promedio de los ciclos con precio vigente; cero si no hay ninguno. */
  margenPromedio: number;
  /** Ciclos que entran al promedio del margen. */
  conPrecio: number;
}

/** Los cuatro indicadores de la pantalla, sobre las filas de ciclos abiertos. */
export function indicadoresDeCorrales(
  filas: readonly FilaDeCiclo[],
): IndicadoresDeCorrales {
  const margenes = filas.flatMap((f) => (f.margen === undefined ? [] : [f.margen]));
  return {
    abiertos: filas.length,
    cabezas: filas.reduce((s, f) => s + f.ciclo.cabezas, 0),
    pesoFinalPromedio: promedio(filas.map((f) => f.pesoFinal.actual)),
    margenPromedio: promedio(margenes),
    conPrecio: margenes.length,
  };
}

/** El ciclo que se abre al cargar: el primero con margen bajo el objetivo o, si no hay, el primero. */
export function cicloElegidoAlCargar(filas: readonly FilaDeCiclo[]): string | undefined {
  const bajo = filas.find(
    (f) => f.margen !== undefined && !alcanzaObjetivo(f.margen, f.ciclo.clase),
  );
  return (bajo ?? filas[0])?.ciclo.id;
}

/** Un indicador del expediente; `antes` solo cuando la proyección ya se recalculó. */
export interface IndicadorDelExpediente {
  etiqueta: string;
  valor: string;
  detalle?: string;
  antes?: string;
  tono?: TonoChip;
}

export interface SupuestoDeProyeccion {
  supuesto: string;
  valor: string;
  fuente: string;
}

export interface ExpedienteDelCiclo {
  titulo: string;
  version: 1 | 2;
  indicadores: IndicadorDelExpediente[];
  serie: FilaDeCurva[];
  supuestos: SupuestoDeProyeccion[];
  /** Las dos líneas de la sensibilidad; vacía sin precio vigente. */
  sensibilidad: string[];
  acciones: string[];
  /** Texto de la precisión del modelo. */
  precision: string;
}

/** Puntos de margen con un decimal: 0.0123 son "1.2 puntos". */
function puntos(fraccion: number): string {
  return formatCantidad(enPuntos(fraccion), "punto", "puntos");
}

/**
 * El expediente de un ciclo (paso 8): indicadores, curva, supuestos con su
 * fuente, sensibilidad, acciones y precisión del modelo. Sin reimplante el
 * peso de reimplante dice «Pendiente» y nada trae «antes»; sin precio
 * vigente, el margen y su supuesto dicen «Sin precio» y no hay sensibilidad
 * ni acciones.
 */
export function expedienteDelCiclo(
  ciclo: CicloDeEngorda,
  datos: DatosDeCorrales,
  hoy: FechaISO,
): ExpedienteDelCiclo {
  const parametros = PARAMETROS_POR_CLASE[ciclo.clase];
  const final = pesoFinalProyectado(ciclo, datos.pesajes);
  const recalculado = final.version === 2;
  const reimplante = pesajeDeReimplante(ciclo, datos.pesajes);
  const gdp = gdpReal(ciclo, datos.pesajes);
  const entrada = entradaDeMargen(
    ciclo,
    datos.pesajes,
    datos.consumos,
    datos.listas,
    hoy,
  );
  const margen = entrada ? margenProyectado(entrada).margen : undefined;
  const margenAntes =
    entrada && recalculado
      ? margenProyectado({ ...entrada, pesoFinal: final.antes }).margen
      : undefined;
  const precioVenta = precioVigente(
    datos.listas,
    { tipo: "VENTA", clase: ciclo.clase },
    hoy,
  );
  const maiz = precioVigente(datos.listas, { tipo: "MAIZ" }, hoy);

  const esperadoAlReimplante = reimplante
    ? pesoOriginal(ciclo, reimplante.dia)
    : undefined;
  const indicadorReimplante: IndicadorDelExpediente =
    reimplante && esperadoAlReimplante !== undefined
      ? {
          etiqueta: "Peso al reimplante",
          valor: formatKilos(reimplante.pesoPromedio),
          detalle: `Esperado ${formatKilos(esperadoAlReimplante)} · ${
            reimplante.pesoPromedio >= esperadoAlReimplante ? "+" : "−"
          }${formatKilos(Math.abs(reimplante.pesoPromedio - esperadoAlReimplante))}`,
          tono: reimplante.pesoPromedio >= esperadoAlReimplante ? "verde" : "ambar",
        }
      : {
          etiqueta: "Peso al reimplante",
          valor: PENDIENTE,
          detalle: "Aún sin pesaje de reimplante",
        };

  const trabajo = ciclo.pesoTrabajo === undefined ? "—" : formatNumero(ciclo.pesoTrabajo);
  const indicadores: IndicadorDelExpediente[] = [
    {
      etiqueta: "Día del ciclo",
      valor: `${formatNumero(diaDelCiclo(ciclo, hoy))} / ${formatNumero(ciclo.diasDelCiclo)}`,
      detalle: `Folio ${ciclo.folio} · ${formatCantidad(ciclo.cabezas, "cabeza", "cabezas")}`,
    },
    {
      etiqueta: "Pesos de entrada",
      valor: `${formatNumero(ciclo.pesoOrigen)} / ${formatNumero(ciclo.pesoJaula)} / ${trabajo} kg`,
      detalle: `Origen / jaula / trabajo · merma ${formatPorcentaje(
        mermaDePeso(ciclo.pesoOrigen, ciclo.pesoJaula),
      )}`,
    },
    indicadorReimplante,
    {
      etiqueta: "Peso final proyectado",
      valor: formatKilos(final.actual),
      antes: recalculado ? formatKilos(final.antes) : undefined,
    },
    {
      etiqueta: "Margen proyectado",
      valor: margen === undefined ? SIN_PRECIO : formatPorcentaje(margen),
      antes: margenAntes === undefined ? undefined : formatPorcentaje(margenAntes),
      tono: margen === undefined ? undefined : tonoDeMargen(margen, ciclo.clase),
    },
  ];

  const supuestos: SupuestoDeProyeccion[] = [
    {
      supuesto: "Clase y zona",
      valor: `${ciclo.clase} · ${ETIQUETA_ZONA[ciclo.zona]}`,
      fuente: "Zona de origen del proveedor",
    },
    {
      supuesto: "Peso objetivo",
      valor: formatKilos(parametros.pesoObjetivo),
      fuente: `Parámetro de la clase ${ciclo.clase}`,
    },
    {
      supuesto: "GDP esperada",
      valor: formatGdp(parametros.gdpEsperada),
      fuente: `Parámetro de la clase ${ciclo.clase}`,
    },
    {
      supuesto: "GDP real al reimplante",
      valor: gdp === undefined ? PENDIENTE : formatGdp(gdp),
      fuente: "Pesaje de reimplante contra el peso inicial",
    },
    {
      supuesto: "Versión",
      valor: recalculado ? "v2 · recalculada al reimplante" : "v1 · curva original",
      fuente: "Proyección del ciclo",
    },
    {
      supuesto: "Precio de venta vigente",
      valor:
        precioVenta === undefined ? SIN_PRECIO : `${formatMoneda(precioVenta)} por kg`,
      fuente: `Lista de venta de la clase ${ciclo.clase} de la semana`,
    },
    {
      supuesto: "Costo de la ración",
      valor:
        maiz === undefined ? SIN_PRECIO : `${formatMoneda(costoDeRacion(maiz))} por kg`,
      fuente: `Maíz de la semana por ${formatNumero(FACTOR_DE_RACION)}`,
    },
  ];

  const efecto = entrada ? sensibilidad(entrada) : undefined;
  const precision = precisionDelModelo(
    datos.ciclos.filter((c) => c.estado === "CERRADO"),
    datos.pesajes,
  );
  return {
    titulo: `Corral ${claveDeCorral(datos.corrales, ciclo)} · Proyección, reimplante y ciclo contra real`,
    version: final.version,
    indicadores,
    serie: serieDeCurva(ciclo, datos.pesajes),
    supuestos,
    sensibilidad: efecto
      ? [
          `Precio de venta +$5 por kg: el margen sube ${puntos(efecto.precioVentaMas5)}.`,
          `Alimento 5 % más barato: la utilidad sube ${formatMoneda(efecto.alimentoMenos5)}.`,
        ]
      : [],
    acciones: margen === undefined ? [] : accionesSugeridas(margen, ciclo.clase),
    precision:
      precision === null
        ? "Aún no hay ciclos cerrados con reimplante para medirla."
        : `Desviación media de ${formatPorcentaje(precision)} entre la curva original y el peso real al reimplante, en los últimos 20 ciclos cerrados con reimplante.`,
  };
}
