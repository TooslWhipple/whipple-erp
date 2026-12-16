import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatMoneda } from "@/nucleo/formato";

import type { LineaDeCredito } from "../dominio/credito";
import {
  ETIQUETA_ESTADO_SOLICITUD,
  type SolicitudDeCredito,
} from "../dominio/solicitudes-credito";
import { semillaLineasDeCredito, semillaSolicitudesDeCredito } from "./semillas-credito";

/*
 * Crédito (sub-plan 09 del catálogo 88, decisiones 16 y 24): la línea es de
 * la empresa, una por cliente; la solicitud es de la sucursal que la captura.
 */

export const repoLineasDeCredito: Repositorio<LineaDeCredito> =
  crearRepositorio<LineaDeCredito>({
    coleccion: "finanzas.lineasCredito",
    etiqueta: "Líneas de crédito",
    prefijoId: "lin",
    semilla: semillaLineasDeCredito,
    describir: (linea) => `Línea de ${formatMoneda(linea.limite)} de ${linea.clienteId}`,
  });

export const repoSolicitudesDeCredito: Repositorio<SolicitudDeCredito> =
  crearRepositorio<SolicitudDeCredito>({
    coleccion: "finanzas.solicitudesCredito",
    etiqueta: "Solicitudes de crédito",
    prefijoId: "sol",
    porSucursal: true,
    semilla: semillaSolicitudesDeCredito,
    describir: (solicitud) =>
      `${solicitud.folio} ${solicitud.nombre} (${ETIQUETA_ESTADO_SOLICITUD[solicitud.estado]})`,
  });
