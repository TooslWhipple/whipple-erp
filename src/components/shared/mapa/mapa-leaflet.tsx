"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { divIcon, latLngBounds, type DivIcon, type Map as MapaDeLeaflet } from "leaflet";
import {
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { limitesDe, type Coordenadas } from "@/nucleo/geo";

import { FONDO_TONO, type TonoChip } from "../status-chip";
import {
  RELLENO_TONO,
  TRAZO_TONO,
  armarPines,
  dashArrayDe,
  type ContenidoPin,
  type PinMapa,
  type PoligonoMapa,
  type TrayectoMapa,
} from "./pines";

/**
 * Este archivo es el único que importa Leaflet: Leaflet toca `window` al
 * importarse, así que solo se carga desde `mapa.tsx` con `dynamic` y `ssr: false`.
 */
export interface PropsMapaLeaflet {
  pines: readonly PinMapa[];
  trayectos?: readonly TrayectoMapa[];
  poligonos?: readonly PoligonoMapa[];
  seleccionadoId?: string | null;
  onSeleccionar?: (id: string) => void;
  onClicMapa?: (coordenadas: Coordenadas) => void;
}

/** Centro de México: el encuadre cuando no hay pines. */
const CENTRO_PAIS: [number, number] = [23.6, -102.5];
const ZOOM_PAIS = 5;
/** Tope del encuadre automático, para que un solo punto no acerque el mapa al límite. */
const ZOOM_MAXIMO_ENCUADRE = 13;
/** A este zoom ya no se agrupa: los pines encimados van sueltos. */
const ZOOM_MAXIMO = 18;
const MARGEN_ENCUADRE: [number, number] = [48, 48];

const ATRIBUCION_OSM = "https://www.openstreetmap.org/copyright";

const TAMANO_CIRCULO: Record<ContenidoPin["tamano"], string> = {
  sm: "h-6 min-w-6 px-1 text-xs",
  md: "h-8 min-w-8 px-1.5 text-xs",
  lg: "h-10 min-w-10 px-2 text-sm",
};

const TAMANO_ROMBO: Record<ContenidoPin["tamano"], string> = {
  sm: "size-5 text-xs",
  md: "size-6 text-xs",
  lg: "size-8 text-xs",
};

/** Halo de los grupos: el tono del grupo, translúcido. */
const HALO_TONO: Record<TonoChip, string> = {
  verde: "ring-exito/30",
  ambar: "ring-atencion/30",
  rojo: "ring-peligro/30",
  azul: "ring-informacion/30",
  morado: "ring-nuevo/30",
  neutro: "ring-neutro/30",
};

const ARO_SELECCION = "ring-2 ring-texto ring-offset-2 ring-offset-superficie";

function escaparHtml(texto: string): string {
  return texto
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** HTML del pin: centrado sobre su punto, con los tokens del sistema de diseño. */
function htmlDePin(c: ContenidoPin): string {
  const base =
    "absolute top-0 left-0 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center border-2 border-superficie font-sans leading-none font-semibold whitespace-nowrap text-superficie tabular-nums shadow-flotante";
  const texto = escaparHtml(c.texto);
  if (c.forma === "rombo") {
    const clases = cn(
      base,
      "rotate-45 rounded-xs",
      TAMANO_ROMBO[c.tamano],
      FONDO_TONO[c.tono],
      c.seleccionado && ARO_SELECCION,
    );
    return `<span class="${clases}"><span class="-rotate-45">${texto}</span></span>`;
  }
  const clases = cn(
    base,
    "rounded-full",
    TAMANO_CIRCULO[c.tamano],
    FONDO_TONO[c.tono],
    c.esGrupo && `ring-4 ${HALO_TONO[c.tono]}`,
    c.seleccionado && ARO_SELECCION,
  );
  return `<span class="${clases}">${texto}</span>`;
}

function iconoDePin(c: ContenidoPin): DivIcon {
  return divIcon({ className: "", iconSize: [0, 0], html: htmlDePin(c) });
}

/** Agrupa los pines al zoom actual; el clic en un grupo acerca el mapa a sus puntos. */
function CapaPines({
  pines,
  seleccionadoId,
  onSeleccionar,
}: Pick<PropsMapaLeaflet, "pines" | "seleccionadoId" | "onSeleccionar">) {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });

  const contenidos = useMemo(
    () =>
      armarPines(pines, zoom, seleccionadoId, zoom < ZOOM_MAXIMO).map((c) => ({
        contenido: c,
        icono: iconoDePin(c),
      })),
    [pines, zoom, seleccionadoId],
  );

  const acercarGrupo = (c: ContenidoPin) => {
    const limites = latLngBounds(c.puntos.map((p) => [p.lat, p.lng] as [number, number]));
    if (limites.getNorthEast().equals(limites.getSouthWest())) {
      map.setView(limites.getCenter(), ZOOM_MAXIMO);
      return;
    }
    map.fitBounds(limites, { padding: MARGEN_ENCUADRE, maxZoom: ZOOM_MAXIMO });
  };

  return contenidos.map(({ contenido, icono }) => (
    <Marker
      key={contenido.id}
      position={[contenido.centro.lat, contenido.centro.lng]}
      icon={icono}
      title={contenido.titulo}
      alt={contenido.titulo}
      zIndexOffset={contenido.seleccionado ? 1000 : 0}
      eventHandlers={{
        click: () => {
          if (contenido.esGrupo) acercarGrupo(contenido);
          else if (contenido.pinId) onSeleccionar?.(contenido.pinId);
        },
      }}
    />
  ));
}

/** Grosor del trazo de un trayecto, y el de la ruta elegida. */
const GROSOR_TRAYECTO = 3;
const GROSOR_RESALTADO = 6;

/**
 * Una línea por trayecto, con el color de trazo de su tono (clase de tokens,
 * que gana al color por omisión de Leaflet). Con uno resaltado, los demás se
 * atenúan. No reciben clics: los pines siguen siendo lo que se elige. La clave
 * lleva el tono porque Leaflet no cambia la clase de una línea ya dibujada.
 */
function CapaTrayectos({ trayectos }: { trayectos: readonly TrayectoMapa[] }) {
  const hayResaltado = trayectos.some((t) => t.resaltado);
  return trayectos
    .filter((t) => t.puntos.length > 1)
    .map((t) => (
      <Polyline
        key={`${t.id}:${t.tono}:${t.resaltado ? "r" : "n"}`}
        positions={t.puntos.map((p) => [p.lat, p.lng] as [number, number])}
        pathOptions={{
          className: TRAZO_TONO[t.tono],
          weight: t.resaltado ? GROSOR_RESALTADO : GROSOR_TRAYECTO,
          opacity: hayResaltado && !t.resaltado ? 0.4 : 0.9,
          dashArray: dashArrayDe(t.punteado),
          interactive: false,
        }}
      />
    ));
}

/** Grosor del contorno de una zona y opacidad de su relleno. */
const GROSOR_ZONA = 2;
const OPACIDAD_RELLENO_ZONA = 0.18;

/**
 * Una zona sombreada por polígono, con el trazo y el relleno de su tono
 * (clases de tokens, que ganan a los colores por omisión de Leaflet). Van antes
 * que trayectos y pines, así que quedan debajo. No reciben clics; el título lo
 * da la lista accesible del contenedor. La clave lleva el tono por la misma
 * razón que los trayectos.
 */
function CapaPoligonos({ poligonos }: { poligonos: readonly PoligonoMapa[] }) {
  return poligonos
    .filter((p) => p.anillo.length > 2)
    .map((p) => (
      <Polygon
        key={`${p.id}:${p.tono}`}
        positions={p.anillo.map((v): [number, number] => [v.lat, v.lng])}
        pathOptions={{
          className: cn(TRAZO_TONO[p.tono], RELLENO_TONO[p.tono]),
          weight: GROSOR_ZONA,
          opacity: 0.8,
          fillOpacity: OPACIDAD_RELLENO_ZONA,
          interactive: false,
        }}
      />
    ));
}

/**
 * Encuadra el mapa sobre los pines al montar y cada vez que cambia el conjunto
 * de ids. Mover un pin no reencuadra, para no perder el zoom del usuario.
 */
function Encuadrar({ pines }: { pines: readonly PinMapa[] }) {
  const map = useMap();
  const claveIds = useMemo(
    () =>
      pines
        .map((p) => p.id)
        .sort()
        .join("|"),
    [pines],
  );
  const encuadrar = useEffectEvent(() => {
    const limites = limitesDe(pines);
    if (!limites) {
      map.setView(CENTRO_PAIS, ZOOM_PAIS);
      return;
    }
    const [suroeste, noreste] = limites;
    map.fitBounds(
      [
        [suroeste.lat, suroeste.lng],
        [noreste.lat, noreste.lng],
      ],
      { padding: MARGEN_ENCUADRE, maxZoom: ZOOM_MAXIMO_ENCUADRE },
    );
  });
  useEffect(() => {
    encuadrar();
  }, [claveIds]);
  return null;
}

/** Modo colocar: cursor de colocación y el clic sobre el mapa entrega sus coordenadas. */
function ClicMapa({ onClicMapa }: { onClicMapa?: (c: Coordenadas) => void }) {
  const map = useMap();
  const colocando = onClicMapa !== undefined;
  useMapEvents({
    click: (evento) => onClicMapa?.({ lat: evento.latlng.lat, lng: evento.latlng.lng }),
  });
  useEffect(() => {
    const contenedor = map.getContainer();
    contenedor.style.cursor = colocando ? "crosshair" : "";
    return () => {
      contenedor.style.cursor = "";
    };
  }, [map, colocando]);
  return null;
}

/** Leaflet no se entera de que su contenedor cambió de tamaño si no es la ventana. */
function SeguirTamano() {
  const map = useMap();
  useEffect(() => {
    const observador = new ResizeObserver(() => map.invalidateSize());
    observador.observe(map.getContainer());
    return () => observador.disconnect();
  }, [map]);
  return null;
}

export default function MapaLeaflet({
  pines,
  trayectos,
  poligonos,
  seleccionadoId,
  onSeleccionar,
  onClicMapa,
}: PropsMapaLeaflet) {
  const [mapa, setMapa] = useState<MapaDeLeaflet | null>(null);
  return (
    <>
      <MapContainer
        ref={setMapa}
        center={CENTRO_PAIS}
        zoom={ZOOM_PAIS}
        maxZoom={ZOOM_MAXIMO}
        zoomControl={false}
        attributionControl={false}
        scrollWheelZoom
        className="isolate size-full"
        style={{ background: "var(--superficie-hundida)" }}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={ZOOM_MAXIMO}
          className="dark:brightness-90 dark:hue-rotate-180 dark:invert"
        />
        <Encuadrar pines={pines} />
        {poligonos && <CapaPoligonos poligonos={poligonos} />}
        {trayectos && <CapaTrayectos trayectos={trayectos} />}
        <CapaPines
          pines={pines}
          seleccionadoId={seleccionadoId}
          onSeleccionar={onSeleccionar}
        />
        <ClicMapa onClicMapa={onClicMapa} />
        <SeguirTamano />
      </MapContainer>
      <div className="absolute top-2 left-2 z-10 flex flex-col gap-1">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Acercar"
          disabled={!mapa}
          onClick={() => mapa?.zoomIn()}
        >
          <Plus />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Alejar"
          disabled={!mapa}
          onClick={() => mapa?.zoomOut()}
        >
          <Minus />
        </Button>
      </div>
      <p className="absolute bottom-0 left-0 z-10 rounded-tr-md bg-superficie/80 px-1.5 py-0.5 text-xs text-texto-secundario">
        ©{" "}
        <a
          href={ATRIBUCION_OSM}
          target="_blank"
          rel="noreferrer"
          className="underline-offset-2 hover:text-texto hover:underline"
        >
          OpenStreetMap
        </a>
      </p>
    </>
  );
}
