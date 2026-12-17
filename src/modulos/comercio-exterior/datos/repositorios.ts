import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import { ETIQUETA_CONCEPTO_DE_COSTO } from "../dominio/costos";
import { ETIQUETA_ESTADO_EMBARQUE } from "../dominio/estados";
import type { Embarque, ExpedienteAduanal, LineaDeCosto } from "../dominio/tipos";
import { semillaCostos, semillaEmbarques, semillaExpedientes } from "./semillas";

/* Embarques, expedientes y costos son de la sucursal que importa. */

export const repoEmbarques: Repositorio<Embarque> = crearRepositorio<Embarque>({
  coleccion: "comercioExterior.embarques",
  etiqueta: "Embarques",
  prefijoId: "emb",
  porSucursal: true,
  semilla: semillaEmbarques,
  describir: (embarque) =>
    `${embarque.referencia} · ${ETIQUETA_ESTADO_EMBARQUE[embarque.estado]}`,
});

export const repoExpedientes: Repositorio<ExpedienteAduanal> =
  crearRepositorio<ExpedienteAduanal>({
    coleccion: "comercioExterior.expedientes",
    etiqueta: "Expedientes aduanales",
    prefijoId: "exp",
    porSucursal: true,
    semilla: semillaExpedientes,
    describir: (expediente) => `${expediente.referencia} · ${expediente.agenteAduanal}`,
  });

export const repoCostos: Repositorio<LineaDeCosto> = crearRepositorio<LineaDeCosto>({
  coleccion: "comercioExterior.costos",
  etiqueta: "Costos logísticos",
  prefijoId: "cos",
  porSucursal: true,
  semilla: semillaCostos,
  describir: (linea) =>
    `${ETIQUETA_CONCEPTO_DE_COSTO[linea.concepto]} del embarque ${linea.embarqueId}`,
});
