import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import type { CotizacionRenta } from "../dominio/tipos";
import { semillaCotizaciones } from "./semillas";

/** Cotizaciones de renta, por sucursal: `listar` muestra las de la sucursal activa. */
export const repoCotizaciones: Repositorio<CotizacionRenta> =
  crearRepositorio<CotizacionRenta>({
    coleccion: "inmuebles.cotizaciones",
    etiqueta: "Cotizaciones de renta",
    prefijoId: "cre",
    porSucursal: true,
    semilla: semillaCotizaciones,
    describir: (cotizacion) => cotizacion.folio,
  });
