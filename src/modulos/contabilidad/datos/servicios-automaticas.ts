import { repoCategorias } from "@/modulos/catalogos";
import {
  repoCuentasPorCobrar,
  repoCuentasPorPagar,
  type CuentaPorCobrar,
  type CuentaPorPagar,
} from "@/modulos/finanzas";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { mesDe } from "@/nucleo/fechas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import type { PolizaPorGenerar } from "../dominio/automaticas";
import {
  cuentasDeCfdiSinPoliza,
  esSugerida,
  motivoParaNoConfirmar,
  polizaSugerida,
  type ResultadoContabilidadAutomatica,
} from "../dominio/sugeridas";
import type { Poliza } from "../dominio/tipos";
import { repoCuentasContables, repoPolizas } from "./repositorios";
import {
  aplicarPoliza,
  cancelarPoliza,
  folioDePoliza,
  generarPolizasDelMes,
} from "./servicios";

/*
 * Contabilidad automática (sub-plan 09 del catálogo 88): de la factura a la
 * póliza. Un CFDI registrado del Buzón SAT se vuelve un borrador sugerido que
 * el contador confirma (decisiones 3 y 5); lo demás del mes lo aplica la
 * tarea diaria, igual que «Generar pólizas del mes». Todo trabaja sobre la
 * sucursal activa (decisión 23).
 */

export const MENSAJE_ELIGE_SUCURSAL =
  "Elige una sucursal: la contabilidad automática trabaja sobre una a la vez.";

function sucursalElegida(): string {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_ELIGE_SUCURSAL);
  }
  return sucursalActivaId;
}

/** Crea los borradores sugeridos con folios consecutivos sobre `existentes`. */
async function crearBorradores(
  sugeridas: readonly PolizaPorGenerar[],
  existentes: readonly Poliza[],
): Promise<Poliza[]> {
  const folios = [...existentes];
  const creadas: Poliza[] = [];
  for (const sugerida of sugeridas) {
    const creada = await repoPolizas.crear({
      ...sugerida,
      folio: folioDePoliza(sugerida.tipo, sugerida.fecha, sugerida.sucursalId, folios),
      estado: "BORRADOR",
      origen: "AUTOMATICA",
    });
    folios.push(creada);
    creadas.push(creada);
  }
  return creadas;
}

/** La cuenta de origen de una póliza sugerida, de cualquier sucursal. */
async function cuentaDeOrigen(
  poliza: Poliza,
): Promise<CuentaPorCobrar | CuentaPorPagar | undefined> {
  const cuentas =
    poliza.origenTipo === "CXC"
      ? await repoCuentasPorCobrar.listarTodas()
      : poliza.origenTipo === "CXP"
        ? await repoCuentasPorPagar.listarTodas()
        : [];
  return cuentas.find((cuenta) => cuenta.id === poliza.origenId);
}

async function sugeridaDeLaSucursal(id: string): Promise<Poliza> {
  sucursalElegida();
  const poliza = await repoPolizas.obtener(id);
  if (!poliza) {
    throw new ErrorDeNegocio("No se encontró la póliza. Puede que sea de otra sucursal.");
  }
  if (!esSugerida(poliza)) {
    throw new ErrorDeNegocio(`La póliza ${poliza.folio} ya no está por confirmar.`);
  }
  return poliza;
}

/**
 * Propone el borrador de la póliza de una cuenta por cobrar o por pagar (el
 * camino inmediato del Buzón SAT), con la sucursal de la cuenta. Si la cuenta
 * no toca sugerirse (cancelada, en dólares, ya con póliza o ya en el libro
 * sembrado), no hace nada y devuelve `undefined`.
 */
export async function proponerPolizaDeCuenta(
  cuentaId: string,
): Promise<Poliza | undefined> {
  sucursalElegida();
  const [porCobrar, porPagar] = await Promise.all([
    repoCuentasPorCobrar.listarTodas(),
    repoCuentasPorPagar.listarTodas(),
  ]);
  const deCobro = porCobrar.find((cuenta) => cuenta.id === cuentaId);
  const cuenta = deCobro ?? porPagar.find((pagar) => pagar.id === cuentaId);
  if (!cuenta) {
    throw new ErrorDeNegocio("No se encontró la cuenta para proponer su póliza.");
  }
  const [categorias, cuentasContables, polizas] = await Promise.all([
    repoCategorias.listarTodas(),
    repoCuentasContables.listar(),
    repoPolizas.listarTodas(),
  ]);
  const sugerida = polizaSugerida(
    cuenta,
    deCobro ? "CXC" : "CXP",
    categorias,
    cuentasContables,
    polizas,
    contextoDatos().hoy,
  );
  if (!sugerida) return undefined;
  const [creada] = await crearBorradores([sugerida], polizas);
  await registrarEvento({
    accion: "CREAR",
    coleccion: repoPolizas.coleccion,
    etiqueta: "Pólizas",
    entidadId: creada.id,
    descripcion: `Póliza ${creada.folio} sugerida desde un CFDI, por confirmar`,
  });
  return creada;
}

/**
 * El lote: convierte en borradores los CFDI registrados de la sucursal activa
 * que siguen sin póliza, de los meses generables. No duplica: lo que ya tiene
 * póliza vigente no se vuelve a sugerir; lo descartado, sí.
 */
export async function sugerirPolizasDeCfdi(): Promise<Poliza[]> {
  sucursalElegida();
  const [porCobrar, porPagar, categorias, cuentasContables, polizas] = await Promise.all([
    repoCuentasPorCobrar.listar(),
    repoCuentasPorPagar.listar(),
    repoCategorias.listarTodas(),
    repoCuentasContables.listar(),
    repoPolizas.listarTodas(),
  ]);
  const hoy = contextoDatos().hoy;
  const sugeridas = cuentasDeCfdiSinPoliza(porCobrar, porPagar, polizas, hoy).flatMap(
    ({ cuenta, origenTipo }) => {
      const sugerida = polizaSugerida(
        cuenta,
        origenTipo,
        categorias,
        cuentasContables,
        polizas,
        hoy,
      );
      return sugerida ? [sugerida] : [];
    },
  );
  const creadas = await crearBorradores(sugeridas, polizas);
  if (creadas.length > 0) {
    await registrarEvento({
      accion: "CREAR",
      coleccion: repoPolizas.coleccion,
      etiqueta: "Pólizas",
      descripcion: `${creadas.length} pólizas sugeridas desde CFDI, por confirmar`,
    });
  }
  return creadas;
}

/** Aplica un borrador sugerido; si su cuenta se canceló, lo rechaza con el motivo. */
export async function confirmarPolizaSugerida(id: string): Promise<Poliza> {
  const poliza = await sugeridaDeLaSucursal(id);
  const motivo = motivoParaNoConfirmar(poliza, await cuentaDeOrigen(poliza));
  if (motivo !== undefined) {
    throw new ErrorDeNegocio(motivo);
  }
  return aplicarPoliza(id);
}

export interface ResultadoConfirmacion {
  confirmadas: Poliza[];
  fallidas: { id: string; folio: string; motivo: string }[];
}

/** Confirma varias sin detenerse: devuelve las confirmadas y las que fallaron con su motivo. */
export async function confirmarPolizasSugeridas(
  ids: readonly string[],
): Promise<ResultadoConfirmacion> {
  sucursalElegida();
  const resultado: ResultadoConfirmacion = { confirmadas: [], fallidas: [] };
  for (const id of ids) {
    try {
      resultado.confirmadas.push(await confirmarPolizaSugerida(id));
    } catch (error) {
      if (!(error instanceof ErrorDeNegocio)) throw error;
      const poliza = await repoPolizas.obtener(id);
      resultado.fallidas.push({ id, folio: poliza?.folio ?? id, motivo: error.message });
    }
  }
  return resultado;
}

/** Cancela un borrador sugerido; el CFDI se vuelve a sugerir en la siguiente corrida. */
export async function descartarPolizaSugerida(id: string): Promise<Poliza> {
  await sugeridaDeLaSucursal(id);
  return cancelarPoliza(id);
}

/**
 * La tarea diaria (decisión 23): primero sugiere los CFDI (borradores) y
 * después genera las pólizas del mes en curso (aplicadas). Así un CFDI nunca
 * se aplica sin confirmar: al generar, ya tiene su borrador.
 */
export async function ejecutarContabilidadAutomatica(): Promise<ResultadoContabilidadAutomatica> {
  sucursalElegida();
  const sugeridas = await sugerirPolizasDeCfdi();
  const { creadas } = await generarPolizasDelMes(mesDe(contextoDatos().hoy));
  return { sugeridas: sugeridas.length, generadas: creadas };
}
