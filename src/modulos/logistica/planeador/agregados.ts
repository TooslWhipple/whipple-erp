import type { PinMapa, TonoChip, TrayectoMapa } from "@/components/shared";
import { sumar } from "@/nucleo/dinero";
import { formatCantidad, formatMoneda, formatNumero } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { avanceDeRuta, semaforoDeAvance, unDecimal } from "../dominio/rutas";
import {
  ETIQUETA_ESTADO_RUTA,
  TONO_ESTADO_RUTA,
  type EstadoRuta,
  type RutaDeReparto,
  type UnidadDeReparto,
} from "../dominio/tipos";
import { kmPlaneadosDe, puntosDeRuta, ubicacionDeSucursal } from "../datos/ubicacion";

/* Filas, trayectos e indicadores del planeador (paso 12): puros, sin leer repositorios. */

/** Etiqueta del semáforo de avance de una ruta de visitas. */
export const ETIQUETA_SEMAFORO_AVANCE: Readonly<
  Record<"verde" | "ambar" | "rojo", string>
> = {
  verde: "Al día",
  ambar: "Atrasada",
  rojo: "Muy atrasada",
};

export const TEXTO_SIN_SENAL = "Sin señal · offline";

/** Lo que la pantalla ya calculó y le pasa al agregador. */
export interface DatosDelPlaneador {
  /** Rutas del día. */
  rutas: readonly RutaDeReparto[];
  unidades: readonly UnidadDeReparto[];
  /** Nombre de cada usuario, por id. */
  nombres: Readonly<Record<string, string>>;
  /** Costo de traslado de cada ruta (`costoDeRuta`), por id. */
  costos: Readonly<Record<string, number>>;
  /** Fecha de hoy: decide si una ruta de visitas ya lleva semáforo de avance. */
  hoy: FechaISO;
  seleccionadaId?: string | null;
}

export interface FilaAsesor {
  rutaId: string;
  nombre: string;
  vendedor: string;
  /** «7/9 visitas» */
  avance: string;
  fraccion: number;
  tono: TonoChip;
  /** «Al día», «Atrasada», «Muy atrasada», «Sin señal · offline» o «Programada». */
  semaforo: string;
  sinSenal: boolean;
  km: string;
  costo: string;
}

export interface FilaReparto {
  rutaId: string;
  folio: string;
  nombre: string;
  unidad: string;
  operador: string;
  salida: string;
  estado: EstadoRuta;
  /** «2/3 entregas» */
  paradas: string;
  km: number;
  costo: number;
}

export interface IndicadoresDelPlaneador {
  rutas: number;
  paradas: number;
  km: number;
  costo: number;
}

export interface ModeloPlaneador {
  asesores: FilaAsesor[];
  reparto: FilaReparto[];
  pines: PinMapa[];
  trayectos: TrayectoMapa[];
  indicadores: IndicadoresDelPlaneador;
}

export interface SemaforoDeRuta {
  tono: TonoChip;
  etiqueta: string;
}

/**
 * Semáforo de la ruta en el panel «Asesores» y en el mapa (decisión 12): las
 * de visitas por su avance; las de reparto, y las de visitas programadas para
 * un día posterior a `hoy` (aún no arrancan, su 0 % no es atraso), por su estado.
 */
export function semaforoDeRuta(ruta: RutaDeReparto, hoy: FechaISO): SemaforoDeRuta {
  const porAvance =
    ruta.tipo === "VISITAS" && !(ruta.estado === "PROGRAMADA" && ruta.fecha > hoy);
  if (!porAvance) {
    return {
      tono: TONO_ESTADO_RUTA[ruta.estado],
      etiqueta: ETIQUETA_ESTADO_RUTA[ruta.estado],
    };
  }
  const tono = semaforoDeAvance(ruta);
  if (ruta.sinSenal) return { tono, etiqueta: TEXTO_SIN_SENAL };
  return {
    tono,
    etiqueta:
      tono === "verde" || tono === "ambar" || tono === "rojo"
        ? ETIQUETA_SEMAFORO_AVANCE[tono]
        : "",
  };
}

const kmTexto = (km: number) => `${formatNumero(km)} km`;

/** Id del pin de una parada: «<ruta>:<parada>». */
export function idDePinDeParada(rutaId: string, paradaId: string): string {
  return `${rutaId}:${paradaId}`;
}

/** Id de la ruta de un pin de parada; nulo si es el pin de una base. */
export function rutaDePin(pinId: string): string | null {
  return pinId.startsWith("base:") ? null : pinId.split(":")[0];
}

export function modeloPlaneador(datos: DatosDelPlaneador): ModeloPlaneador {
  const vigentes = datos.rutas.filter((r) => r.estado !== "CANCELADA");
  const km = new Map(datos.rutas.map((r) => [r.id, kmPlaneadosDe(r)]));
  const claveDeUnidad = new Map(datos.unidades.map((u) => [u.id, u.clave]));
  const costoDe = (id: string) => datos.costos[id] ?? 0;

  const asesores: FilaAsesor[] = vigentes
    .filter((r) => r.tipo === "VISITAS")
    .map((r) => {
      const avance = avanceDeRuta(r);
      const semaforo = semaforoDeRuta(r, datos.hoy);
      return {
        rutaId: r.id,
        nombre: r.nombre,
        vendedor: (r.operadorId && datos.nombres[r.operadorId]) || "Sin vendedor",
        avance: `${avance.hechas}/${formatCantidad(avance.total, "visita", "visitas")}`,
        fraccion: avance.fraccion,
        tono: semaforo.tono,
        semaforo: semaforo.etiqueta,
        sinSenal: r.sinSenal === true,
        km: kmTexto(km.get(r.id) ?? 0),
        costo: formatMoneda(costoDe(r.id)),
      };
    });

  const reparto: FilaReparto[] = datos.rutas
    .filter((r) => r.tipo === "REPARTO")
    .map((r) => {
      const avance = avanceDeRuta(r);
      return {
        rutaId: r.id,
        folio: r.folio,
        nombre: r.nombre,
        unidad: (r.unidadId && claveDeUnidad.get(r.unidadId)) || "—",
        operador:
          (r.operadorId && datos.nombres[r.operadorId]) || "Sin operador asignado",
        salida: r.salida,
        estado: r.estado,
        paradas: `${avance.hechas}/${formatCantidad(avance.total, "entrega", "entregas")}`,
        km: km.get(r.id) ?? 0,
        costo: costoDe(r.id),
      };
    });

  const sucursales = [...new Set(vigentes.map((r) => r.sucursalId))];
  const pines: PinMapa[] = [
    ...sucursales.map((sucursalId): PinMapa => ({
      id: `base:${sucursalId}`,
      coordenadas: ubicacionDeSucursal(sucursalId),
      etiqueta: "Base de la sucursal",
      tono: "neutro",
      forma: "rombo",
      tamano: "md",
    })),
    ...vigentes.flatMap((r) => {
      const { tono } = semaforoDeRuta(r, datos.hoy);
      return puntosDeRuta(r).map((punto, i): PinMapa => ({
        id: idDePinDeParada(r.id, punto.id),
        coordenadas: punto.coordenadas,
        etiqueta: `${r.nombre} · parada ${i + 1}`,
        tono,
        valor: String(i + 1),
        tamano: "sm",
      }));
    }),
  ];

  const trayectos: TrayectoMapa[] = vigentes.map((r) => {
    const base = ubicacionDeSucursal(r.sucursalId);
    return {
      id: r.id,
      etiqueta: `${r.nombre}: ${formatCantidad(r.paradas.length, "parada", "paradas")}, ${ETIQUETA_ESTADO_RUTA[r.estado].toLowerCase()}`,
      puntos: [base, ...puntosDeRuta(r).map((p) => p.coordenadas), base],
      tono: semaforoDeRuta(r, datos.hoy).tono,
      punteado: r.tipo === "REPARTO",
      resaltado: r.id === datos.seleccionadaId,
    };
  });

  return {
    asesores,
    reparto,
    pines,
    trayectos,
    indicadores: {
      rutas: vigentes.length,
      paradas: vigentes.reduce((s, r) => s + r.paradas.length, 0),
      km: unDecimal(vigentes.reduce((s, r) => s + (km.get(r.id) ?? 0), 0)),
      costo: sumar(vigentes.map((r) => costoDe(r.id))),
    },
  };
}
