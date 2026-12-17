import type { TonoChip } from "@/components/shared";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import {
  formatCantidad,
  formatMoneda,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";

/*
 * Comparativo por sucursal (decisiones 6 a 8 del sub-plan 17 del catálogo
 * 88): venta, costo por fuente, utilidad = venta − costo, plazas clasificadas
 * contra la venta mínima funcional e insights con su enlace. Todo es diseño
 * propio, por validar con Allan; aquí no se importa nada de otros módulos.
 */

/** Una plaza que pasa de esta fracción de la venta mínima queda «en evaluación». */
export const FRACCION_EN_EVALUACION = 0.6;

/** Combustible (traslados ÷ venta) que se considera alto: 1.2 %, de la captura p19-2. */
export const UMBRAL_COMBUSTIBLE = 0.012;

export type ClasePlaza = "OK" | "EVALUAR" | "RUTA" | "NO_JUSTIFICA";

/** Orden en que se escriben las clases: de la mejor a la peor. */
export const CLASES_DE_PLAZA: readonly ClasePlaza[] = [
  "OK",
  "EVALUAR",
  "RUTA",
  "NO_JUSTIFICA",
];

export const ETIQUETA_CLASE_PLAZA: Readonly<Record<ClasePlaza, string>> = {
  OK: "ok",
  EVALUAR: "eval.",
  RUTA: "ruta",
  NO_JUSTIFICA: "no justifican",
};

export const TONO_CLASE_PLAZA: Readonly<Record<ClasePlaza, TonoChip>> = {
  OK: "verde",
  EVALUAR: "ambar",
  RUTA: "azul",
  NO_JUSTIFICA: "rojo",
};

export type FuenteDeCosto = "personal" | "traslados" | "mantenimiento";

export const FUENTES_DE_COSTO: readonly FuenteDeCosto[] = [
  "personal",
  "traslados",
  "mantenimiento",
];

export const ETIQUETA_FUENTE_DE_COSTO: Readonly<Record<FuenteDeCosto, string>> = {
  personal: "Personal con cargas sociales",
  traslados: "Traslados",
  mantenimiento: "Mantenimiento",
};

/** La solución de la que sale cada costo: apagada, el costo es «sin dato». */
export const SOLUCION_FUENTE_DE_COSTO: Readonly<Record<FuenteDeCosto, IdSolucion>> = {
  personal: "personal-y-capacitacion",
  traslados: "planeador-de-rutas",
  mantenimiento: "mantenimiento-de-equipo",
};

/** Cómo se nombra cada fuente dentro de la etiqueta de la utilidad. */
const NOMBRE_EN_UTILIDAD: Readonly<Record<FuenteDeCosto, string>> = {
  personal: "personal",
  traslados: "traslados",
  mantenimiento: "mantenimiento",
};

/** Las fuentes de costo cuya solución está apagada: no suman al costo. */
export function fuentesApagadas(
  solucionesActivas: readonly IdSolucion[],
): FuenteDeCosto[] {
  return FUENTES_DE_COSTO.filter(
    (fuente) => !solucionesActivas.includes(SOLUCION_FUENTE_DE_COSTO[fuente]),
  );
}

/**
 * La etiqueta de una utilidad que no descuenta todas las fuentes: «Utilidad»
 * si suman todas; si no, dice a la vista cuáles faltan («Utilidad sin
 * personal», «Utilidad sin personal ni traslados»), para que una utilidad
 * positiva por falta de un costo no se lea como real.
 */
export function etiquetaDeUtilidad(
  apagadas: readonly FuenteDeCosto[],
  base = "Utilidad",
): string {
  const nombres = FUENTES_DE_COSTO.filter((fuente) => apagadas.includes(fuente)).map(
    (fuente) => NOMBRE_EN_UTILIDAD[fuente],
  );
  if (nombres.length === 0) return base;
  const ultimo = nombres[nombres.length - 1];
  const previos = nombres.slice(0, -1);
  return previos.length === 0
    ? `${base} sin ${ultimo}`
    : `${base} sin ${previos.join(", ")} ni ${ultimo}`;
}

/** Venta del mes de un vendedor activo de la sucursal. */
export interface VentaDePlaza {
  vendedorId: string;
  nombre: string;
  venta: number;
}

/** Lo que la lectura arma de cada sucursal activa. */
export interface EntradaDeSucursal {
  id: string;
  nombre: string;
  venta: number;
  /** `null` si la solución de esa fuente no está prendida. */
  costos: Readonly<Record<FuenteDeCosto, number | null>>;
  plazas: readonly VentaDePlaza[];
}

export interface PlazaClasificada extends VentaDePlaza {
  clase: ClasePlaza;
}

export type ResumenDePlazas = Readonly<Record<ClasePlaza, number>>;

export interface FilaDeSucursal {
  id: string;
  nombre: string;
  venta: number;
  /** Suma de las fuentes prendidas. */
  costo: number;
  /** Costo ÷ venta, o `null` si la venta es cero. */
  costoSobreVenta: number | null;
  utilidad: number;
  /** Traslados ÷ venta, o `null` sin traslados medidos o sin venta. */
  combustible: number | null;
  combustibleAlto: boolean;
  costos: Readonly<Record<FuenteDeCosto, number | null>>;
  plazas: PlazaClasificada[];
  resumenDePlazas: ResumenDePlazas;
}

/** Cobertura de capacitación obligatoria de una sucursal. */
export interface CoberturaDeSucursal {
  obligatorias: number;
  completas: number;
}

export interface InsightDeSucursal {
  id: string;
  severidad: Extract<TonoChip, "rojo" | "ambar">;
  titulo: string;
  texto: string;
  ruta: string;
  /** La solución de su fuente: apagada, el insight no sale. */
  solucion: IdSolucion;
}

/**
 * La clase de una plaza (decisión 7): ok si alcanza la venta mínima; en
 * evaluación si pasa de su 60 %; por debajo, ruta si el combustible de la
 * sucursal es alto y, si no, no justifica.
 */
export function clasificarPlaza(
  ventaDelVendedor: number,
  ventaMinima: number,
  combustibleAlto: boolean,
): ClasePlaza {
  if (ventaDelVendedor >= ventaMinima) return "OK";
  if (ventaDelVendedor > ventaMinima * FRACCION_EN_EVALUACION) return "EVALUAR";
  return combustibleAlto ? "RUTA" : "NO_JUSTIFICA";
}

/** Traslados ÷ venta; `null` sin traslados medidos o con venta cero. */
export function fraccionDeCombustible(
  traslados: number | null,
  venta: number,
): number | null {
  return traslados === null || venta <= 0 ? null : traslados / venta;
}

/** El combustible supera el umbral; falso sin venta o sin traslados medidos. */
export function combustibleAlto(traslados: number | null, venta: number): boolean {
  const fraccion = fraccionDeCombustible(traslados, venta);
  return fraccion !== null && fraccion > UMBRAL_COMBUSTIBLE;
}

/** Cuántas plazas hay de cada clase. */
export function resumenDePlazas(clases: readonly ClasePlaza[]): ResumenDePlazas {
  return {
    OK: clases.filter((c) => c === "OK").length,
    EVALUAR: clases.filter((c) => c === "EVALUAR").length,
    RUTA: clases.filter((c) => c === "RUTA").length,
    NO_JUSTIFICA: clases.filter((c) => c === "NO_JUSTIFICA").length,
  };
}

/** «2 ok · 1 eval. · 1 ruta», sin las clases en cero; «Sin plazas» si no hay. */
export function textoDePlazas(resumen: ResumenDePlazas): string {
  const partes = CLASES_DE_PLAZA.filter((clase) => resumen[clase] > 0).map(
    (clase) => `${formatNumero(resumen[clase])} ${ETIQUETA_CLASE_PLAZA[clase]}`,
  );
  return partes.length === 0 ? "Sin plazas" : partes.join(" · ");
}

function filaDe(entrada: EntradaDeSucursal, ventaMinima: number): FilaDeSucursal {
  const costo = sumar(FUENTES_DE_COSTO.map((fuente) => entrada.costos[fuente] ?? 0));
  const alto = combustibleAlto(entrada.costos.traslados, entrada.venta);
  const plazas = entrada.plazas.map((plaza): PlazaClasificada => ({
    ...plaza,
    clase: clasificarPlaza(plaza.venta, ventaMinima, alto),
  }));
  return {
    id: entrada.id,
    nombre: entrada.nombre,
    venta: entrada.venta,
    costo,
    costoSobreVenta: entrada.venta === 0 ? null : costo / entrada.venta,
    utilidad: redondearCentavos(entrada.venta - costo),
    combustible: fraccionDeCombustible(entrada.costos.traslados, entrada.venta),
    combustibleAlto: alto,
    costos: entrada.costos,
    plazas: [...plazas].sort(
      (a, b) => b.venta - a.venta || a.nombre.localeCompare(b.nombre),
    ),
    resumenDePlazas: resumenDePlazas(plazas.map((p) => p.clase)),
  };
}

/** Una fila por sucursal, de menor a mayor utilidad (lo que hay que revisar sale primero). */
export function comparativoDeSucursales(
  entradas: readonly EntradaDeSucursal[],
  ventaMinima: number,
): FilaDeSucursal[] {
  return entradas
    .map((entrada) => filaDe(entrada, ventaMinima))
    .sort((a, b) => a.utilidad - b.utilidad || a.nombre.localeCompare(b.nombre));
}

/**
 * Los insights del comparativo (decisión 8), en el orden de las filas: plazas
 * que no justifican su costo, combustible alto respecto de la venta y
 * capacitación obligatoria incompleta. `cobertura` es `null` si `personal`
 * no está prendida.
 */
export function insightsDeSucursales({
  filas,
  cobertura,
}: {
  filas: readonly FilaDeSucursal[];
  cobertura: Readonly<Record<string, CoberturaDeSucursal>> | null;
}): InsightDeSucursal[] {
  const plazas = filas
    .filter((fila) => fila.resumenDePlazas.NO_JUSTIFICA > 0)
    .map((fila): InsightDeSucursal => ({
      id: `plazas-${fila.id}`,
      severidad: "rojo",
      titulo: "Plazas que no justifican su costo",
      texto: `${fila.nombre}: ${formatCantidad(
        fila.resumenDePlazas.NO_JUSTIFICA,
        "plaza no llega",
        "plazas no llegan",
      )} al ${formatPorcentaje(FRACCION_EN_EVALUACION, 0)} de la venta mínima. Revisa su cartera o reasígnalas.`,
      ruta: "/ventas/vendedores",
      solucion: "ventas-y-crm",
    }));
  const combustible = filas.flatMap((fila): InsightDeSucursal[] =>
    fila.combustibleAlto
      ? [
          {
            id: `combustible-${fila.id}`,
            severidad: "ambar",
            titulo: "Combustible alto respecto de la venta",
            texto: `${fila.nombre}: los traslados son ${formatPorcentaje(
              fila.combustible ?? 0,
            )} de la venta (${formatMoneda(fila.costos.traslados ?? 0)}), arriba del ${formatPorcentaje(
              UMBRAL_COMBUSTIBLE,
            )}. Revisa las rutas.`,
            ruta: "/logistica/planeador",
            solucion: "planeador-de-rutas",
          },
        ]
      : [],
  );
  const capacitacion = cobertura
    ? filas.flatMap((fila): InsightDeSucursal[] => {
        const deSucursal = cobertura[fila.id];
        if (!deSucursal || deSucursal.completas >= deSucursal.obligatorias) return [];
        return [
          {
            id: `capacitacion-${fila.id}`,
            severidad: "ambar",
            titulo: "Cobertura de capacitación incompleta",
            texto: `${fila.nombre}: ${formatNumero(deSucursal.completas)} de ${formatCantidad(
              deSucursal.obligatorias,
              "capacitación obligatoria completa",
              "capacitaciones obligatorias completas",
            )}. Programa las pendientes.`,
            ruta: "/personal/capacitacion",
            solucion: "personal-y-capacitacion",
          },
        ];
      })
    : [];
  return [...plazas, ...combustible, ...capacitacion];
}
