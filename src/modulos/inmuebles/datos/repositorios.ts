import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import type {
  CambioDePrecio,
  ContratoRenta,
  Local,
  OcupacionMensual,
  Plaza,
} from "../dominio/tipos";
import {
  semillaCambiosDePrecio,
  semillaContratos,
  semillaLocales,
  semillaOcupacionMensual,
  semillaPlazas,
} from "./semillas";

/* Todas son de sucursal: `listar` muestra las de la sucursal activa (o todas con «Todas»). */

export const repoPlazas: Repositorio<Plaza> = crearRepositorio<Plaza>({
  coleccion: "inmuebles.plazas",
  etiqueta: "Plazas",
  prefijoId: "plz",
  porSucursal: true,
  semilla: semillaPlazas,
  describir: (plaza) => `${plaza.nombre} (${plaza.ciudad})`,
});

export const repoLocales: Repositorio<Local> = crearRepositorio<Local>({
  coleccion: "inmuebles.locales",
  etiqueta: "Locales",
  prefijoId: "loc",
  porSucursal: true,
  semilla: semillaLocales,
  describir: (local) => `Local ${local.codigo}`,
});

export const repoContratos: Repositorio<ContratoRenta> = crearRepositorio<ContratoRenta>({
  coleccion: "inmuebles.contratos",
  etiqueta: "Contratos de renta",
  prefijoId: "ctr",
  porSucursal: true,
  semilla: semillaContratos,
  describir: (contrato) => contrato.folio,
});

export const repoCambiosDePrecio: Repositorio<CambioDePrecio> =
  crearRepositorio<CambioDePrecio>({
    coleccion: "inmuebles.cambiosDePrecio",
    etiqueta: "Cambios de precio",
    prefijoId: "cdp",
    porSucursal: true,
    semilla: semillaCambiosDePrecio,
    describir: (cambio) => `Cambio de precio ${cambio.anio} del local ${cambio.localId}`,
  });

export const repoOcupacionMensual: Repositorio<OcupacionMensual> =
  crearRepositorio<OcupacionMensual>({
    coleccion: "inmuebles.ocupacion-mensual",
    etiqueta: "Ocupación mensual",
    prefijoId: "ocm",
    porSucursal: true,
    semilla: semillaOcupacionMensual,
    describir: (fila) => `Ocupación ${fila.mes} de la plaza ${fila.plazaId}`,
  });
