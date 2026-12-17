import type { PinMapa } from "@/components/shared";
import type { Coordenadas } from "@/nucleo/geo";

import {
  paradaResuelta,
  estadoDeUnidad,
  etaVigente,
  desfaseDeRuta,
  resumenDelDia,
  type ResumenDelDia,
  type VistaDeUnidad,
} from "../dominio/monitor";
import type { HoraDelDia, RutaDeReparto, UnidadDeReparto } from "../dominio/tipos";
import {
  coordenadasDeCliente,
  llegadasPlaneadasDe,
  ubicacionDeSucursal,
} from "../datos/ubicacion";

/* Filas, tarjetas y pines del monitor de unidades (paso 12): solo rutas de reparto. */

export interface ParadaDelMonitor {
  id: string;
  orden: number;
  clienteId: string;
  motivo: string;
  estado: RutaDeReparto["paradas"][number]["estado"];
  llegadaPlaneada: HoraDelDia;
  llegadaReal?: HoraDelDia;
  /** Solo en las pendientes. */
  eta?: HoraDelDia;
}

export interface FilaUnidad {
  unidadId: string;
  clave: string;
  descripcion: string;
  placa: string;
  sucursalId: string;
  vista: VistaDeUnidad;
  /** Donde está: su parada actual o la base. */
  posicion: Coordenadas;
  ruta?: RutaDeReparto;
  /** Minutos de atraso de su ruta. */
  desfase: number;
  paradas: ParadaDelMonitor[];
}

export interface ModeloMonitor {
  filas: FilaUnidad[];
  resumen: ResumenDelDia;
  pines: PinMapa[];
}

/** La parada donde está la unidad: la que atiende o la última resuelta. */
function posicionDe(ruta: RutaDeReparto | undefined, base: Coordenadas): Coordenadas {
  if (!ruta || ruta.estado !== "EN_CURSO") return base;
  const enElLugar = ruta.paradas.find((p) => p.estado === "EN_CURSO");
  const ultima = enElLugar ?? ruta.paradas.filter(paradaResuelta).at(-1);
  return ultima ? coordenadasDeCliente(ultima.clienteId, ruta.sucursalId) : base;
}

const RESUMEN_VACIO: ResumenDelDia = {
  enOperacion: 0,
  entregas: 0,
  entregadas: 0,
  enRiesgo: [],
};

/**
 * Modelo del monitor con las unidades y las rutas del día. Las rutas de
 * visitas no entran. Sin rutas de reparto del día, todo queda vacío.
 */
export function modeloMonitor(datos: {
  unidades: readonly UnidadDeReparto[];
  rutas: readonly RutaDeReparto[];
}): ModeloMonitor {
  const reparto = datos.rutas.filter(
    (r) => r.tipo === "REPARTO" && r.estado !== "CANCELADA",
  );
  if (reparto.length === 0) return { filas: [], resumen: RESUMEN_VACIO, pines: [] };

  const filas: FilaUnidad[] = [...datos.unidades]
    .sort((a, b) => a.clave.localeCompare(b.clave))
    .map((unidad) => {
      const ruta = reparto.find((r) => r.unidadId === unidad.id);
      const llegadas = ruta ? llegadasPlaneadasDe(ruta) : [];
      const etas = ruta ? etaVigente(ruta, llegadas) : {};
      return {
        unidadId: unidad.id,
        clave: unidad.clave,
        descripcion: unidad.descripcion,
        placa: unidad.placa,
        sucursalId: unidad.sucursalId,
        vista: estadoDeUnidad(ruta, llegadas),
        posicion: posicionDe(ruta, ubicacionDeSucursal(unidad.sucursalId)),
        ...(ruta ? { ruta } : {}),
        desfase: ruta ? desfaseDeRuta(ruta, llegadas) : 0,
        paradas: (ruta?.paradas ?? []).map((p, i) => ({
          id: p.id,
          orden: p.orden,
          clienteId: p.clienteId,
          motivo: p.motivo,
          estado: p.estado,
          llegadaPlaneada: llegadas[i],
          ...(p.llegadaReal ? { llegadaReal: p.llegadaReal } : {}),
          ...(etas[p.id] ? { eta: etas[p.id] } : {}),
        })),
      };
    });

  const sucursales = [...new Set(filas.map((f) => f.sucursalId))];
  const pines: PinMapa[] = [
    ...sucursales.map((sucursalId): PinMapa => ({
      id: `base:${sucursalId}`,
      coordenadas: ubicacionDeSucursal(sucursalId),
      etiqueta: "Base de la sucursal",
      tono: "neutro",
      forma: "rombo",
      tamano: "md",
    })),
    ...filas.map((f): PinMapa => ({
      id: f.unidadId,
      coordenadas: f.posicion,
      etiqueta: `${f.clave} · ${f.vista.etiqueta}`,
      tono: f.vista.tono,
      valor: f.clave,
    })),
  ];

  return { filas, resumen: resumenDelDia(reparto, llegadasPlaneadasDe), pines };
}
