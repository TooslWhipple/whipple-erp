import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import {
  describirRegla,
  type EnvioDeCobranza,
  type ReglaDeCobranza,
} from "../dominio/cobranza";
import {
  semillaEnviosCobranza,
  semillaReglasCobranza,
} from "./semillas-cobranza-automatica";

/*
 * Cobranza automática (sub-plan 09 del catálogo 88, decisiones 10 y 24): las
 * reglas y el historial de envíos son de sucursal. El historial es el «ya
 * enviado» de la cobranza y conserva solo los 300 más recientes.
 */

const MAXIMO_ENVIOS = 300;

export const repoReglasCobranza: Repositorio<ReglaDeCobranza> =
  crearRepositorio<ReglaDeCobranza>({
    coleccion: "finanzas.reglasCobranza",
    etiqueta: "Reglas de cobranza",
    prefijoId: "rcb",
    porSucursal: true,
    semilla: semillaReglasCobranza,
    describir: (regla) => describirRegla(regla),
  });

export const repoEnviosCobranza: Repositorio<EnvioDeCobranza> =
  crearRepositorio<EnvioDeCobranza>({
    coleccion: "finanzas.enviosCobranza",
    etiqueta: "Envíos de cobranza",
    prefijoId: "env",
    porSucursal: true,
    maximoFilas: MAXIMO_ENVIOS,
    semilla: semillaEnviosCobranza,
    describir: (envio) =>
      `Recordatorio ${envio.estado === "ENVIADO" ? "enviado" : "fallido"} de ${envio.cuentaId}`,
  });
