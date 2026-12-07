import { ETIQUETA_PARTIDA } from "@/modulos/catalogos";
import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatFecha } from "@/nucleo/formato";

import type {
  ActividadCronograma,
  ContratoObra,
  CorteSemanal,
  EstimacionObra,
  Licitacion,
} from "../dominio/tipos";
import {
  semillaContratosObra,
  semillaCortes,
  semillaCronograma,
  semillaEstimaciones,
  semillaLicitaciones,
} from "./semillas";

/* Colecciones de obra: todas por sucursal (la del proyecto al que pertenecen). */

export const repoContratosObra: Repositorio<ContratoObra> =
  crearRepositorio<ContratoObra>({
    coleccion: "obra.contratos",
    etiqueta: "Contratos de obra",
    prefijoId: "co",
    porSucursal: true,
    semilla: semillaContratosObra,
    describir: (contrato) => `${contrato.folio} ${ETIQUETA_PARTIDA[contrato.partida]}`,
  });

export const repoCortes: Repositorio<CorteSemanal> = crearRepositorio<CorteSemanal>({
  coleccion: "obra.cortes",
  etiqueta: "Cortes semanales",
  prefijoId: "cor",
  porSucursal: true,
  semilla: semillaCortes,
  describir: (corte) => `Corte de la semana del ${formatFecha(corte.semana)}`,
});

export const repoEstimaciones: Repositorio<EstimacionObra> =
  crearRepositorio<EstimacionObra>({
    coleccion: "obra.estimaciones",
    etiqueta: "Estimaciones de obra",
    prefijoId: "est",
    porSucursal: true,
    semilla: semillaEstimaciones,
    describir: (estimacion) => `Estimación ${estimacion.numero}`,
  });

export const repoLicitaciones: Repositorio<Licitacion> = crearRepositorio<Licitacion>({
  coleccion: "obra.licitaciones",
  etiqueta: "Licitaciones",
  prefijoId: "lic",
  porSucursal: true,
  semilla: semillaLicitaciones,
  describir: (licitacion) =>
    `${licitacion.folio} ${ETIQUETA_PARTIDA[licitacion.partida]}`,
});

export const repoCronograma: Repositorio<ActividadCronograma> =
  crearRepositorio<ActividadCronograma>({
    coleccion: "obra.cronograma",
    etiqueta: "Cronograma de obra",
    prefijoId: "act",
    porSucursal: true,
    semilla: semillaCronograma,
    describir: (actividad) => actividad.titulo,
  });
