import type { Geometria } from "../dominio/tipos";

/** Lienzo de cada planta, en unidades del SVG. */
export const LIENZO = { ancho: 1000, alto: 720 } as const;

/** Un local dibujado: su código, su rectángulo y si es ancla. */
export interface LocalDibujado {
  codigo: string;
  geometria: Geometria;
  ancla: boolean;
}

const redondear = (n: number) => Math.round(n * 10) / 10;

function codigo(prefijo: string, numero: number): string {
  return `${prefijo}-${String(numero).padStart(2, "0")}`;
}

const ANCHO_FILAS = 872;
const Y_FILA_A = 40;
const ALTO_FILA_A = 110;
const Y_FILA_C = 580;
const ALTO_FILA_C = 120;
const ANCHO_ANCLA = 120;

/**
 * Planta baja de la plaza protagonista, dibujada a mano: fila superior A (16
 * locales), columna derecha B (10) y fila inferior C (14, las tres primeras
 * anclas más anchas), con el estacionamiento al centro.
 */
export function plantaBajaProtagonista(): LocalDibujado[] {
  const celdaA = ANCHO_FILAS / 16;
  const filaA = Array.from({ length: 16 }, (_, i) => ({
    codigo: codigo("A", i + 1),
    geometria: {
      x: redondear(i * celdaA + 2),
      y: Y_FILA_A,
      w: redondear(celdaA - 4),
      h: ALTO_FILA_A,
    },
    ancla: false,
  }));
  const columnaB = Array.from({ length: 10 }, (_, i) => ({
    codigo: codigo("B", i + 1),
    geometria: { x: 892, y: Y_FILA_A + i * 58, w: 82, h: 52 },
    ancla: false,
  }));
  const anchoC = (ANCHO_FILAS - 3 * ANCHO_ANCLA) / 11;
  let x = 0;
  const filaC: LocalDibujado[] = [];
  for (let i = 0; i < 14; i++) {
    const ancla = i < 3;
    const w = ancla ? ANCHO_ANCLA : anchoC;
    filaC.push({
      codigo: codigo("C", i + 1),
      geometria: {
        x: redondear(x + 2),
        y: Y_FILA_C,
        w: redondear(w - 4),
        h: ALTO_FILA_C,
      },
      ancla,
    });
    x += w;
  }
  return [...filaA, ...columnaB, ...filaC];
}

/** Planta alta de la plaza protagonista: dos filas de nueve locales. */
export function plantaAltaProtagonista(): LocalDibujado[] {
  const celda = LIENZO.ancho / 9;
  return Array.from({ length: 18 }, (_, i) => ({
    codigo: codigo("PA", i + 1),
    geometria: {
      x: redondear((i % 9) * celda + 2),
      y: i < 9 ? 40 : 290,
      w: redondear(celda - 4),
      h: 220,
    },
    ancla: false,
  }));
}

/** Rejilla para una planta sin plano dibujado: `n` locales repartidos en filas. */
export function geometriaRejilla(n: number): Geometria[] {
  const columnas = Math.max(1, Math.ceil(Math.sqrt(n * 1.6)));
  const filas = Math.ceil(n / columnas);
  const celdaW = LIENZO.ancho / columnas;
  const celdaH = Math.min(120, LIENZO.alto / filas);
  return Array.from({ length: n }, (_, i) => ({
    x: redondear((i % columnas) * celdaW + 2),
    y: redondear(Math.floor(i / columnas) * celdaH + 4),
    w: redondear(celdaW - 4),
    h: redondear(celdaH - 8),
  }));
}

/** Locales de una planta en rejilla, con códigos `L-01`, `L-02`… */
export function plantaEnRejilla(n: number): LocalDibujado[] {
  return geometriaRejilla(n).map((geometria, i) => ({
    codigo: codigo("L", i + 1),
    geometria,
    ancla: false,
  }));
}
