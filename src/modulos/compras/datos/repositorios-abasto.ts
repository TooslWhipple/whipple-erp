import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import type { LlegadaDeOrden } from "../dominio/llegadas";
import type { SeguimientoDePedido } from "../dominio/pedidos";
import type { ExpedienteDeRecepcion } from "../dominio/recepciones";
import { semillaSeguimientos } from "./semillas-pedidos";
import { semillaExpedientes, semillaLlegadas } from "./semillas-recepcion";

/*
 * Colecciones del abasto en compras (sub-plan 10b), todas por sucursal y
 * ligadas por id a la orden o a la recepción: ni `OrdenCompra` ni `Recepcion`
 * cambian de forma (C7).
 */

export const repoSeguimientosDePedido: Repositorio<SeguimientoDePedido> =
  crearRepositorio<SeguimientoDePedido>({
    coleccion: "compras.seguimientos",
    etiqueta: "Seguimiento de pedidos",
    prefijoId: "seg",
    porSucursal: true,
    semilla: semillaSeguimientos,
    describir: (seguimiento) => `Seguimiento de la orden ${seguimiento.ordenId}`,
  });

export const repoExpedientesDeRecepcion: Repositorio<ExpedienteDeRecepcion> =
  crearRepositorio<ExpedienteDeRecepcion>({
    coleccion: "compras.expedientesRecepcion",
    etiqueta: "Expedientes de recepción",
    prefijoId: "exp",
    porSucursal: true,
    semilla: semillaExpedientes,
    describir: (expediente) =>
      `Expediente de recepción de la orden ${expediente.ordenId}`,
  });

export const repoLlegadas: Repositorio<LlegadaDeOrden> = crearRepositorio<LlegadaDeOrden>(
  {
    coleccion: "compras.llegadas",
    etiqueta: "Llegadas de órdenes",
    prefijoId: "lle",
    porSucursal: true,
    semilla: semillaLlegadas,
    describir: (llegada) => `Llegada de la orden ${llegada.ordenId}`,
  },
);
