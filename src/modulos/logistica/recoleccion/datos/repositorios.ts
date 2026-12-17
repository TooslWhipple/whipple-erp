import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import { ETIQUETA_ESTADO_SERVICIO } from "../dominio/trazabilidad";
import type { ServicioDeRecoleccion } from "../dominio/tipos";
import { semillaServiciosDeRecoleccion } from "./semillas";

/* Los servicios de recolección son de sucursal; `rec` ya es de las recepciones de compras. */

export const repoServiciosDeRecoleccion: Repositorio<ServicioDeRecoleccion> =
  crearRepositorio<ServicioDeRecoleccion>({
    coleccion: "logistica.serviciosDeRecoleccion",
    etiqueta: "Servicios de recolección",
    prefijoId: "rco",
    porSucursal: true,
    semilla: semillaServiciosDeRecoleccion,
    describir: (servicio) =>
      `${servicio.folio} · ${ETIQUETA_ESTADO_SERVICIO[servicio.estado]}`,
  });
