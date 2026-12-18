import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatFecha, formatKilos, formatMoneda } from "@/nucleo/formato";

import { ETIQUETA_ZONA } from "../dominio/parametros";
import type {
  CicloDeEngorda,
  ConsumoDiario,
  Corral,
  ListaDePrecio,
  Pesaje,
  ProveedorDeGanado,
  TipoDeLista,
} from "../dominio/tipos";
import {
  semillaCiclos,
  semillaConsumos,
  semillaCorrales,
  semillaListasDePrecio,
  semillaPesajes,
  semillaProveedoresDeGanado,
} from "./semillas";

/*
 * Repositorios de ganadería (C9.10). Proveedores y listas son de empresa;
 * corrales, ciclos, pesajes y consumos, de sucursal. Los prefijos no repiten
 * ninguno del repo (`cor`, `pes` y `con` ya están tomados).
 */

export const repoProveedoresDeGanado: Repositorio<ProveedorDeGanado> =
  crearRepositorio<ProveedorDeGanado>({
    coleccion: "ganaderia.proveedores",
    etiqueta: "Proveedores de ganado",
    prefijoId: "pga",
    semilla: semillaProveedoresDeGanado,
    describir: (p) => `${p.nombre} · zona ${ETIQUETA_ZONA[p.zona]}`,
  });

export const repoCorrales: Repositorio<Corral> = crearRepositorio<Corral>({
  coleccion: "ganaderia.corrales",
  etiqueta: "Corrales",
  prefijoId: "crl",
  porSucursal: true,
  semilla: semillaCorrales,
  describir: (c) => `Corral ${c.clave}`,
});

export const repoCiclos: Repositorio<CicloDeEngorda> = crearRepositorio<CicloDeEngorda>({
  coleccion: "ganaderia.ciclos",
  etiqueta: "Ciclos de engorda",
  prefijoId: "cic",
  porSucursal: true,
  semilla: semillaCiclos,
  describir: (c) => `Ciclo ${c.folio} · clase ${c.clase}`,
});

export const repoPesajes: Repositorio<Pesaje> = crearRepositorio<Pesaje>({
  coleccion: "ganaderia.pesajes",
  etiqueta: "Pesajes",
  prefijoId: "psj",
  porSucursal: true,
  semilla: semillaPesajes,
  describir: (p) =>
    `Pesaje del ciclo ${p.cicloId} del ${formatFecha(p.fecha)}: ${formatKilos(p.pesoPromedio)}`,
});

export const repoConsumos: Repositorio<ConsumoDiario> = crearRepositorio<ConsumoDiario>({
  coleccion: "ganaderia.consumos",
  etiqueta: "Consumos diarios",
  prefijoId: "cdi",
  porSucursal: true,
  semilla: semillaConsumos,
  describir: (c) =>
    `Consumo del ciclo ${c.cicloId} del ${formatFecha(c.fecha)}: ${formatKilos(c.kgPorCabeza)} por cabeza`,
});

const DE_LA_LISTA: Readonly<Record<TipoDeLista, string>> = {
  COMPRA: "de compra",
  VENTA: "de venta",
  MAIZ: "del maíz",
};

export const repoListasDePrecio: Repositorio<ListaDePrecio> =
  crearRepositorio<ListaDePrecio>({
    coleccion: "ganaderia.listas-de-precio",
    etiqueta: "Listas de precio de ganado",
    prefijoId: "lpr",
    semilla: semillaListasDePrecio,
    describir: (l) =>
      `Lista ${DE_LA_LISTA[l.tipo]} de la semana del ${formatFecha(l.semana)}: ${formatMoneda(l.precioPorKilo)} por kg`,
  });
