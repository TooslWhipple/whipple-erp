import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import { ETIQUETA_CONCEPTO_DE_COMISION } from "../dominio/comisiones";
import type {
  Campana,
  CasoDeServicio,
  Comision,
  EsquemaDeComisiones,
} from "../dominio/tipos";
import {
  semillaCampanas,
  semillaCasosDeServicio,
  semillaComisiones,
  semillaEsquemasDeComisiones,
} from "./semillas";

/* Colecciones de la operación de plazas; todas son de sucursal. */

export const repoCasosDeServicio: Repositorio<CasoDeServicio> =
  crearRepositorio<CasoDeServicio>({
    coleccion: "inmuebles.casosDeServicio",
    etiqueta: "Casos de servicio",
    prefijoId: "cas",
    porSucursal: true,
    semilla: semillaCasosDeServicio,
    describir: (caso) => caso.folio,
  });

export const repoComisiones: Repositorio<Comision> = crearRepositorio<Comision>({
  coleccion: "inmuebles.comisiones",
  etiqueta: "Comisiones",
  prefijoId: "com",
  porSucursal: true,
  semilla: semillaComisiones,
  describir: (comision) =>
    `Comisión de ${ETIQUETA_CONCEPTO_DE_COMISION[comision.concepto].toLowerCase()} del contrato ${comision.contratoId}`,
});

export const repoEsquemasDeComisiones: Repositorio<EsquemaDeComisiones> =
  crearRepositorio<EsquemaDeComisiones>({
    coleccion: "inmuebles.esquemasDeComisiones",
    etiqueta: "Esquemas de comisiones",
    prefijoId: "esq",
    porSucursal: true,
    semilla: semillaEsquemasDeComisiones,
    describir: (esquema) => `Esquema de comisiones de ${esquema.sucursalId}`,
  });

export const repoCampanas: Repositorio<Campana> = crearRepositorio<Campana>({
  coleccion: "inmuebles.campanas",
  etiqueta: "Campañas",
  prefijoId: "cmp",
  porSucursal: true,
  semilla: semillaCampanas,
  describir: (campana) => campana.nombre,
});
