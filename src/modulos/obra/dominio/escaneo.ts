import type { Producto } from "@/modulos/catalogos";
import { sumarDias } from "@/nucleo/fechas";
import { formatCantidad } from "@/nucleo/formato";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import type { Entidad, FechaISO } from "@/nucleo/tipos";

import {
  CRITERIOS_DE_ENCAJE,
  type CriterioDeEncaje,
  type LicitacionDeVenta,
  type PartidaDePrepropuesta,
  type Portal,
  type ValoracionDeCriterio,
} from "./licitaciones-de-venta";

/*
 * Escaneo simulado de portales de licitaciones (sub-plan 13b del catálogo 88,
 * decisión 3). No hay portales reales: ocho portales con nombre genérico y un
 * fondo de dieciséis oportunidades de ejemplo que se reciclan por menor uso.
 * Ningún nombre es de una institución ni de un cliente real (decisión 37).
 */

export const PORTALES_SIMULADOS: readonly Portal[] = [
  { id: "portal-energia", nombre: "Portal de compras del sector energía" },
  { id: "portal-federal", nombre: "Compras públicas federales" },
  { id: "portal-estatal", nombre: "Licitaciones del gobierno estatal" },
  { id: "portal-municipal", nombre: "Adquisiciones municipales" },
  { id: "portal-costa-afuera", nombre: "Proveeduría costa afuera" },
  { id: "portal-agua", nombre: "Organismo operador de agua" },
  { id: "portal-salud", nombre: "Compras del sector salud" },
  { id: "portal-industrial", nombre: "Red privada de compras industriales" },
];

/** Una oportunidad de ejemplo: lo que un escaneo convierte en licitación de venta. */
export interface OportunidadSimulada {
  id: string;
  portalId: string;
  convocante: string;
  titulo: string;
  /** Días de la detección al cierre, de 2 a 30. */
  diasAlCierre: number;
  valoraciones: readonly ValoracionDeCriterio[];
  alcance: string;
}

/** Las cuatro valoraciones de una oportunidad, en el orden de los criterios, con sus notas. */
function valoraciones(
  servicios: number,
  requisitos: number,
  fechas: number,
  documentos: number,
  notas: Partial<Record<CriterioDeEncaje, string>> = {},
): ValoracionDeCriterio[] {
  const puntos: Record<CriterioDeEncaje, number> = {
    SERVICIOS: servicios,
    REQUISITOS: requisitos,
    FECHAS: fechas,
    DOCUMENTOS: documentos,
  };
  return CRITERIOS_DE_ENCAJE.map(({ id }) => {
    const nota = notas[id];
    return { criterio: id, puntos: puntos[id], ...(nota ? { nota } : {}) };
  });
}

/**
 * El fondo de oportunidades. Las cinco primeras son las de la semilla y
 * muestran los cinco encajes de la captura (92, 85, 78, 64 y 41).
 */
export const OPORTUNIDADES_SIMULADAS: readonly OportunidadSimulada[] = [
  {
    id: "opo-01",
    portalId: "portal-costa-afuera",
    convocante: "Operadora costa afuera",
    titulo: "Mantenimiento de equipo de bombeo en plataformas",
    diasAlCierre: 6,
    valoraciones: valoraciones(95, 90, 90, 90),
    alcance:
      "Suministro de refacciones y servicio de mantenimiento a bombas centrífugas.",
  },
  {
    id: "opo-02",
    portalId: "portal-energia",
    convocante: "Empresa productiva de energía",
    titulo: "Suministro de tubería y conexiones de acero",
    diasAlCierre: 15,
    valoraciones: valoraciones(90, 85, 80, 80),
    alcance: "Tubería de acero al carbón, codos y bridas con entrega en tres lotes.",
  },
  {
    id: "opo-03",
    portalId: "portal-estatal",
    convocante: "Secretaría estatal de obras",
    titulo: "Rehabilitación de naves de almacenamiento",
    diasAlCierre: 18,
    valoraciones: valoraciones(85, 80, 75, 60, {
      DOCUMENTOS: "Falta el registro vigente en el padrón estatal de contratistas.",
    }),
    alcance: "Láminas, estructura ligera y mano de obra para dos naves.",
  },
  {
    id: "opo-04",
    portalId: "portal-agua",
    convocante: "Organismo operador de agua",
    titulo: "Válvulas y medidores para la red de distribución",
    diasAlCierre: 11,
    valoraciones: valoraciones(70, 60, 65, 55, {
      REQUISITOS: "Piden certificación de los medidores que hoy no se tiene.",
      FECHAS: "La entrega en 30 días choca con dos obras en curso.",
      DOCUMENTOS: "Exigen fianza de cumplimiento del 10%.",
    }),
    alcance: "Válvulas de compuerta y medidores con su instalación.",
  },
  {
    id: "opo-05",
    portalId: "portal-salud",
    convocante: "Red hospitalaria regional",
    titulo: "Equipamiento de cocinas hospitalarias",
    diasAlCierre: 21,
    valoraciones: valoraciones(40, 40, 50, 35, {
      SERVICIOS: "El equipo de cocina no es de las líneas que se venden.",
      REQUISITOS: "Exigen registro sanitario de los equipos.",
      FECHAS: "La instalación se pide en dos semanas.",
      DOCUMENTOS: "Piden experiencia comprobable en hospitales.",
    }),
    alcance: "Equipo de acero inoxidable y su instalación en tres hospitales.",
  },
  {
    id: "opo-06",
    portalId: "portal-federal",
    convocante: "Dependencia federal de infraestructura",
    titulo: "Señalamiento y protecciones para carretera",
    diasAlCierre: 20,
    valoraciones: valoraciones(75, 70, 80, 70),
    alcance: "Defensas metálicas, postes y señalamiento vertical.",
  },
  {
    id: "opo-07",
    portalId: "portal-municipal",
    convocante: "Municipio de la zona metropolitana",
    titulo: "Materiales para bacheo y banquetas",
    diasAlCierre: 9,
    valoraciones: valoraciones(90, 75, 60, 85, {
      FECHAS: "Entregas semanales durante seis meses con la flotilla actual.",
    }),
    alcance: "Cemento, agregados y malla para el programa de banquetas.",
  },
  {
    id: "opo-08",
    portalId: "portal-industrial",
    convocante: "Parque industrial del norte",
    titulo: "Mantenimiento eléctrico de subestaciones",
    diasAlCierre: 14,
    valoraciones: valoraciones(65, 55, 70, 80, {
      SERVICIOS: "Solo una parte del alcance es material eléctrico.",
      REQUISITOS: "Piden ingeniero con cédula en alta tensión.",
    }),
    alcance: "Cable, tableros y mano de obra para tres subestaciones.",
  },
  {
    id: "opo-09",
    portalId: "portal-energia",
    convocante: "Generadora de ciclo combinado",
    titulo: "Aislamiento térmico de líneas de vapor",
    diasAlCierre: 25,
    valoraciones: valoraciones(85, 90, 85, 75),
    alcance: "Colchas de aislamiento, lámina de recubrimiento e instalación.",
  },
  {
    id: "opo-10",
    portalId: "portal-estatal",
    convocante: "Instituto estatal de vivienda",
    titulo: "Impermeabilización de unidades habitacionales",
    diasAlCierre: 12,
    valoraciones: valoraciones(80, 75, 55, 70, {
      FECHAS: "La temporada de lluvias obliga a terminar en un mes.",
    }),
    alcance: "Impermeabilizante, malla de refuerzo y aplicación en 120 viviendas.",
  },
  {
    id: "opo-11",
    portalId: "portal-costa-afuera",
    convocante: "Contratista de perforación",
    titulo: "Renta de equipo de izaje",
    diasAlCierre: 7,
    valoraciones: valoraciones(45, 60, 75, 70, {
      SERVICIOS: "El equipo de izaje pesado no está en la flota de renta.",
      REQUISITOS: "Piden certificación de operadores costa afuera.",
    }),
    alcance: "Renta de grúa y operadores por seis meses.",
  },
  {
    id: "opo-12",
    portalId: "portal-agua",
    convocante: "Comisión de agua y saneamiento",
    titulo: "Bombas sumergibles para cárcamos",
    diasAlCierre: 16,
    valoraciones: valoraciones(95, 85, 70, 90),
    alcance: "Bombas sumergibles, tableros de control y arranque.",
  },
  {
    id: "opo-13",
    portalId: "portal-federal",
    convocante: "Aeropuerto regional",
    titulo: "Pintura de pistas y señalización horizontal",
    diasAlCierre: 10,
    valoraciones: valoraciones(60, 50, 65, 60, {
      SERVICIOS: "La pintura de tráfico es una línea menor del catálogo.",
      REQUISITOS: "Exigen pintura con norma aeroportuaria.",
      FECHAS: "Solo se trabaja de noche, con cierres de pista programados.",
      DOCUMENTOS: "Piden acreditación de seguridad aeroportuaria.",
    }),
    alcance: "Pintura de tráfico, microesfera y aplicación nocturna.",
  },
  {
    id: "opo-14",
    portalId: "portal-municipal",
    convocante: "Municipio costero",
    titulo: "Luminarias para el malecón",
    diasAlCierre: 19,
    valoraciones: valoraciones(85, 80, 90, 65, {
      DOCUMENTOS: "Falta la carta del fabricante de las luminarias.",
    }),
    alcance: "Luminarias LED, postes y cableado para dos kilómetros.",
  },
  {
    id: "opo-15",
    portalId: "portal-salud",
    convocante: "Instituto de seguridad social",
    titulo: "Climatización de quirófanos",
    diasAlCierre: 28,
    valoraciones: valoraciones(70, 75, 80, 75),
    alcance: "Equipos de aire acondicionado, ductería y balanceo.",
  },
  {
    id: "opo-16",
    portalId: "portal-industrial",
    convocante: "Planta automotriz",
    titulo: "Estructura metálica para ampliación de nave",
    diasAlCierre: 22,
    valoraciones: valoraciones(90, 80, 70, 85),
    alcance: "Vigas, columnas y montaje de la ampliación de 2,400 m².",
  },
];

/** Partidas que se sugieren por licitación: de una a esta cantidad. */
const MAXIMO_DE_PARTIDAS_SUGERIDAS = 4;
/** Cantidad sugerida por partida: de una pieza a esta cantidad. */
const MAXIMO_DE_CANTIDAD_SUGERIDA = 40;
/** Licitaciones nuevas por escaneo: de una a esta cantidad. */
const MAXIMO_DE_NUEVAS_POR_ESCANEO = 3;

/**
 * Las oportunidades que encuentra el escaneo de `hoy`: de una a tres,
 * primero las que menos veces se han usado y, en empate, en el orden que da
 * la semilla de la fecha. El fondo nunca se agota.
 */
export function nuevasDelEscaneo(
  hoy: FechaISO,
  creadasPorOrigen: ReadonlyMap<string, number>,
): OportunidadSimulada[] {
  const prng = crearPrng(semillaDeTexto(`escaneo:${hoy}`));
  const cuantas = prng.entero(1, MAXIMO_DE_NUEVAS_POR_ESCANEO);
  const usos = (oportunidad: OportunidadSimulada) =>
    creadasPorOrigen.get(oportunidad.id) ?? 0;
  return prng
    .barajar(OPORTUNIDADES_SIMULADAS)
    .sort((a, b) => usos(a) - usos(b))
    .slice(0, cuantas);
}

/** Lo que dice un escaneo: el de la tarea, el del botón y el de la pantalla usan este texto. */
export function textoDeEscaneo(nuevas: number, yaEscaneado: boolean): string {
  const cuantas = formatCantidad(nuevas, "licitación nueva", "licitaciones nuevas");
  return yaEscaneado
    ? `Ya se escaneó hoy (${cuantas}): no se creó nada.`
    : `Se revisaron ${formatCantidad(PORTALES_SIMULADOS.length, "portal", "portales")}: ${cuantas}.`;
}

/** Cuántas licitaciones trae cada uno de los ocho portales, en su orden. */
export function resumenPorPortal(
  licitaciones: readonly Pick<LicitacionDeVenta, "portalId">[],
): { portalId: string; nuevas: number }[] {
  return PORTALES_SIMULADOS.map((portal) => ({
    portalId: portal.id,
    nuevas: licitaciones.filter((l) => l.portalId === portal.id).length,
  }));
}

/**
 * Partidas del catálogo que se sugieren a una licitación: de una a cuatro,
 * solo productos activos, con cantidades enteras positivas y deterministas
 * para la misma semilla. No hay relación real entre catálogo y licitación
 * (decisión 7, por validar con Allan).
 */
export function partidasSugeridas(
  productos: readonly Pick<Producto, "id" | "activo">[],
  semilla: string,
): PartidaDePrepropuesta[] {
  const activos = productos.filter((p) => p.activo);
  if (activos.length === 0) return [];
  const prng = crearPrng(semillaDeTexto(semilla));
  const cuantas = Math.min(prng.entero(1, MAXIMO_DE_PARTIDAS_SUGERIDAS), activos.length);
  return prng
    .barajar(activos)
    .slice(0, cuantas)
    .map((producto) => ({
      productoId: producto.id,
      cantidad: prng.entero(1, MAXIMO_DE_CANTIDAD_SUGERIDA),
    }));
}

/**
 * La licitación que nace de una oportunidad detectada en `detectadaEn`:
 * por validar, con cierre a sus días y partidas sugeridas. Sin folio; lo
 * pone quien la guarda. La usan la semilla y el escaneo.
 */
export function licitacionDeOportunidad(
  oportunidad: OportunidadSimulada,
  detectadaEn: FechaISO,
  productos: readonly Pick<Producto, "id" | "activo">[],
): Omit<LicitacionDeVenta, keyof Entidad | "folio"> {
  return {
    portalId: oportunidad.portalId,
    convocante: oportunidad.convocante,
    titulo: oportunidad.titulo,
    origenId: oportunidad.id,
    detectadaEn,
    cierre: sumarDias(detectadaEn, oportunidad.diasAlCierre),
    valoraciones: oportunidad.valoraciones.map((v) => ({ ...v })),
    estado: "POR_VALIDAR",
    prePropuesta: {
      alcance: oportunidad.alcance,
      partidas: partidasSugeridas(productos, `${oportunidad.id}:${detectadaEn}`),
    },
  };
}
