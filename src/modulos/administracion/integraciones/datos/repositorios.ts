import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import { ETIQUETA_DESTINO, ETIQUETA_ENTIDAD } from "../dominio/exportacion";
import type { ConfiguracionDeIntegracion, LoteDeSincronizacion } from "../dominio/tipos";
import {
  semillaConfiguracionDeIntegracion,
  semillaLotesDeSincronizacion,
} from "./semillas";

/* La configuración es una sola fila de empresa; los lotes, la bitácora (300 como máximo). */

/** Esencial: `configuracionDeIntegracion()` encuentra su fila también en modo «vacío». */
export const repoConfiguracionDeIntegracion: Repositorio<ConfiguracionDeIntegracion> =
  crearRepositorio<ConfiguracionDeIntegracion>({
    coleccion: "administracion.integracion",
    etiqueta: "Configuración de la sincronización con ERP externo",
    prefijoId: "cin",
    esencial: true,
    semilla: semillaConfiguracionDeIntegracion,
    describir: (c) =>
      `${ETIQUETA_DESTINO[c.destino]} · ${c.automatica ? "automática" : "manual"}`,
  });

export const repoLotesDeSincronizacion: Repositorio<LoteDeSincronizacion> =
  crearRepositorio<LoteDeSincronizacion>({
    coleccion: "administracion.lotes-de-sincronizacion",
    etiqueta: "Lotes de sincronización con ERP externo",
    prefijoId: "lsi",
    maximoFilas: 300,
    semilla: semillaLotesDeSincronizacion,
    describir: (lote) =>
      `${ETIQUETA_ENTIDAD[lote.entidad]} a ${ETIQUETA_DESTINO[lote.destino]}`,
  });
