import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatMoneda } from "@/nucleo/formato";

import type {
  ParametrosDeTraslado,
  RutaDeReparto,
  UnidadDeReparto,
} from "../dominio/tipos";
import { semillaParametrosDeTraslado, semillaRutas, semillaUnidades } from "./semillas";

/* Rutas y unidades son de sucursal; los parámetros de traslado, una sola fila de empresa. */

export const repoRutas: Repositorio<RutaDeReparto> = crearRepositorio<RutaDeReparto>({
  coleccion: "logistica.rutas",
  etiqueta: "Rutas",
  prefijoId: "rut",
  porSucursal: true,
  semilla: semillaRutas,
  describir: (ruta) => `${ruta.folio} · ${ruta.nombre}`,
});

export const repoUnidadesDeReparto: Repositorio<UnidadDeReparto> =
  crearRepositorio<UnidadDeReparto>({
    coleccion: "logistica.unidades",
    etiqueta: "Unidades de reparto",
    prefijoId: "uni",
    porSucursal: true,
    semilla: semillaUnidades,
    describir: (unidad) => `${unidad.clave} · ${unidad.descripcion}`,
  });

/** Esencial: `parametrosDeTraslado()` encuentra su fila también en modo «vacío». */
export const repoParametrosDeTraslado: Repositorio<ParametrosDeTraslado> =
  crearRepositorio<ParametrosDeTraslado>({
    coleccion: "logistica.parametros",
    etiqueta: "Parámetros de traslado",
    prefijoId: "ptr",
    esencial: true,
    semilla: semillaParametrosDeTraslado,
    describir: (p) =>
      `${formatMoneda(p.costoPorKm)} por km · tope ${formatMoneda(p.topeGasolinaMes)}`,
  });
