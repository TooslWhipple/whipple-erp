import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import {
  ETIQUETA_FUENTE,
  type IdentidadDeCliente,
  type RegistroDeFuente,
} from "../dominio/coincidencia";
import { semillaFuentesDeCliente, semillaIdentidades } from "./semillas";

/* Identidad única de cliente: de la empresa, como el catálogo de clientes. */

export const repoFuentesDeCliente: Repositorio<RegistroDeFuente> =
  crearRepositorio<RegistroDeFuente>({
    coleccion: "catalogos.fuentesDeCliente",
    etiqueta: "Fuentes de clientes",
    prefijoId: "fue",
    semilla: semillaFuentesDeCliente,
    describir: (registro) => `${ETIQUETA_FUENTE[registro.fuente]}: ${registro.nombre}`,
  });

export const repoIdentidades: Repositorio<IdentidadDeCliente> =
  crearRepositorio<IdentidadDeCliente>({
    coleccion: "catalogos.identidades",
    etiqueta: "Identidades de clientes",
    prefijoId: "idn",
    semilla: semillaIdentidades,
    describir: (identidad) => `${identidad.uni} de ${identidad.clienteId}`,
  });
