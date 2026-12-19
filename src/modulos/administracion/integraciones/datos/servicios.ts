import { repoClientes, repoProveedores } from "@/modulos/catalogos";
import { repoCuentasContables, repoPolizas } from "@/modulos/contabilidad";
import { aCsv } from "@/nucleo/csv";
import { contextoDatos, USUARIO_SISTEMA } from "@/nucleo/datos/contexto";
import { mesDe } from "@/nucleo/fechas";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  armarExportacion,
  errorDeConfiguracion,
  errorDePeriodo,
  estadoDeLote,
  type DatosAExportar,
} from "../dominio/exportacion";
import type {
  ConfiguracionDeIntegracion,
  EntidadSincronizable,
  LoteDeSincronizacion,
} from "../dominio/tipos";
import {
  repoConfiguracionDeIntegracion,
  repoLotesDeSincronizacion,
} from "./repositorios";

/* Configuración y envío al ERP externo (decisiones 5 a 7 del 20c). Nada se envía de verdad: el CSV se descarga. */

/** Cuántos motivos de rechazo guarda cada lote. */
const MOTIVOS_POR_LOTE = 20;

export const MOTIVO_SIN_CONTABILIDAD = "Para exportar pólizas, prende Contabilidad";
export const MOTIVO_SIN_SUCURSAL = "Elige una sucursal para exportar pólizas";

/** La fila única de configuración. */
export async function configuracionDeIntegracion(): Promise<ConfiguracionDeIntegracion> {
  const [fila] = await repoConfiguracionDeIntegracion.listarTodas();
  if (!fila) {
    throw new ErrorDeNegocio(
      "No hay configuración de la sincronización. Restablece los datos de la demo.",
    );
  }
  return fila;
}

/** Valida y guarda la configuración en su fila única. */
export async function guardarConfiguracion(
  entrada: Pick<
    ConfiguracionDeIntegracion,
    "destino" | "entidadesActivas" | "automatica"
  >,
): Promise<ConfiguracionDeIntegracion> {
  const error = errorDeConfiguracion(entrada);
  if (error) throw new ErrorDeNegocio(error);
  const actual = await configuracionDeIntegracion();
  return repoConfiguracionDeIntegracion.actualizar(actual.id, {
    destino: entrada.destino,
    entidadesActivas: entrada.entidadesActivas,
    automatica: entrada.automatica,
  });
}

export interface ResultadoDeSincronizacion {
  lote: LoteDeSincronizacion;
  nombreArchivo: string;
  csv: string;
}

/** Lee lo que se exporta de la entidad; las pólizas, solo las aplicadas del periodo. */
async function datosAExportar(
  entidad: EntidadSincronizable,
  periodo: string | undefined,
): Promise<DatosAExportar> {
  switch (entidad) {
    case "POLIZAS": {
      const [polizas, cuentas] = await Promise.all([
        repoPolizas.listar(),
        repoCuentasContables.listarTodas(),
      ]);
      return {
        entidad,
        registros: polizas.filter(
          (poliza) => poliza.estado === "APLICADA" && mesDe(poliza.fecha) === periodo,
        ),
        cuentas,
      };
    }
    case "CLIENTES":
      return {
        entidad,
        registros: (await repoClientes.listar()).filter((cliente) => cliente.activo),
      };
    case "PROVEEDORES":
      return {
        entidad,
        registros: (await repoProveedores.listar()).filter(
          (proveedor) => proveedor.activo,
        ),
      };
  }
}

/** Lo que las pólizas exigen además del periodo: Contabilidad prendida y una sucursal elegida. */
async function validarPolizas(): Promise<void> {
  if (!(await solucionPrendida("contabilidad"))) {
    throw new ErrorDeNegocio(MOTIVO_SIN_CONTABILIDAD);
  }
  if (contextoDatos().sucursalActivaId === null) {
    throw new ErrorDeNegocio(MOTIVO_SIN_SUCURSAL);
  }
}

/**
 * Arma el CSV del destino configurado, guarda el lote en la bitácora y lo
 * devuelve. Lo rechazado no va en el archivo y queda en el lote con su motivo.
 */
export async function sincronizar(entrada: {
  entidad: EntidadSincronizable;
  periodo?: string;
  automatica: boolean;
}): Promise<ResultadoDeSincronizacion> {
  const { entidad, periodo, automatica } = entrada;
  const errorDelPeriodo = errorDePeriodo(entidad, periodo);
  if (errorDelPeriodo) throw new ErrorDeNegocio(errorDelPeriodo);
  if (entidad === "POLIZAS") await validarPolizas();

  const { destino } = await configuracionDeIntegracion();
  const datos = await datosAExportar(entidad, periodo);
  const exportacion = armarExportacion(destino, datos);
  const enviados = datos.registros.length - exportacion.rechazados.length;
  const { hoy, sucursalActivaId, usuarioId } = contextoDatos();

  const lote = await repoLotesDeSincronizacion.crear({
    destino,
    entidad,
    ...(entidad === "POLIZAS" && sucursalActivaId !== null
      ? { periodo, sucursalId: sucursalActivaId }
      : {}),
    fecha: hoy,
    enviados,
    rechazados: exportacion.rechazados.length,
    motivosDeRechazo: exportacion.rechazados.slice(0, MOTIVOS_POR_LOTE),
    estado: estadoDeLote(enviados, exportacion.rechazados.length),
    automatico: automatica,
    usuarioId: automatica ? USUARIO_SISTEMA : usuarioId,
  });

  const sufijo = periodo !== undefined && entidad === "POLIZAS" ? `-${periodo}` : "";
  return {
    lote,
    nombreArchivo: `${destino}-${entidad}${sufijo}.csv`.toLowerCase(),
    csv: aCsv(exportacion.encabezados, exportacion.filas),
  };
}
