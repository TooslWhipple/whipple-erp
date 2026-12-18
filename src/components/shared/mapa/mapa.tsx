"use client";

import dynamic from "next/dynamic";

import { Skeleton } from "@/components/ui/skeleton";
import type { Coordenadas } from "@/nucleo/geo";

import type { PinMapa, PoligonoMapa, TrayectoMapa } from "./pines";

/**
 * Leaflet toca `window` al importarse: se carga solo en el cliente y, mientras
 * llega, se muestra un esqueleto del mismo tamaño.
 */
const MapaLeaflet = dynamic(() => import("./mapa-leaflet"), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-none" />,
});

export interface PropsMapa {
  pines: readonly PinMapa[];
  /** Líneas que unen puntos (rutas); el mapa no las agrupa ni las encuadra. */
  trayectos?: readonly TrayectoMapa[];
  /** Zonas sombreadas (geocercas), debajo de trayectos y pines; no se encuadran ni reciben clics. */
  poligonos?: readonly PoligonoMapa[];
  seleccionadoId?: string | null;
  /** Clic en un pin suelto. El clic en un grupo solo acerca el mapa. */
  onSeleccionar?: (id: string) => void;
  /** Si llega, el mapa entra en modo colocar: cursor de colocación y cada clic entrega sus coordenadas. */
  onClicMapa?: (coordenadas: Coordenadas) => void;
  /** Alto del mapa: píxeles o cualquier longitud de CSS. */
  altura?: number | string;
  /** Nombre accesible del mapa. */
  etiqueta?: string;
}

/**
 * Mapa con teselas de OpenStreetMap y pines propios del sistema de diseño.
 * Agrupa los pines cercanos, encuadra al cargar y solo se pinta en el cliente.
 * Aísla su apilamiento: los z-index de Leaflet no salen del contenedor, así que
 * paneles, diálogos y desplegables quedan siempre por encima.
 */
export function Mapa({ altura = 480, etiqueta = "Mapa", ...props }: PropsMapa) {
  return (
    <div
      role="region"
      aria-label={etiqueta}
      className="relative isolate w-full overflow-hidden rounded-lg border border-borde bg-superficie-hundida"
      style={{ height: altura }}
    >
      <MapaLeaflet {...props} />
      {props.poligonos && props.poligonos.length > 0 && (
        <ul className="sr-only" aria-label="Zonas del mapa">
          {props.poligonos.map((p) => (
            <li key={p.id}>{p.etiqueta}</li>
          ))}
        </ul>
      )}
      {props.trayectos && props.trayectos.length > 0 && (
        <ul className="sr-only" aria-label="Trayectos del mapa">
          {props.trayectos.map((t) => (
            <li key={t.id}>{t.etiqueta}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
