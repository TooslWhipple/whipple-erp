import { repoClientes } from "@/modulos/catalogos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { redondearCentavos } from "@/nucleo/dinero";
import { enviarMensaje, renderPlantilla } from "@/nucleo/mensajeria";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import { ErrorDeNegocio, type DatosNuevos } from "@/nucleo/tipos";

import {
  canalSegunContacto,
  contactoSegunCanal,
  cuentasCobrables,
  evaluarReglas,
  plantillaDe,
  valoresDePlantilla,
  type EnvioDeCobranza,
  type EnvioPorHacer,
  type ReglaDeCobranza,
} from "../dominio/cobranza";
import { estadoDeLiga, urlDeLiga, type LigaDePago } from "../dominio/liga";
import type { CuentaPorCobrar } from "../dominio/tipos";
import { repoCuentasPorCobrar } from "./repositorios";
import {
  repoEnviosCobranza,
  repoReglasCobranza,
} from "./repositorios-cobranza-automatica";
import { repoLigasDePago } from "./repositorios-pagos";
import { cancelarLigaDePago, crearLigaDePago } from "./servicios-pagos";

/*
 * Cobranza automática (sub-plan 09 del catálogo 88): reglas por sucursal y la
 * corrida que manda los recordatorios por la mensajería simulada. Nada sale
 * de verdad (decisión 1). La corrida trabaja sobre la sucursal activa.
 */

export const MENSAJE_ELIGE_SUCURSAL_COBRANZA =
  "Elige una sucursal: la cobranza automática corre en una a la vez.";

/** Asunto cuando una plantilla de WhatsApp sale por correo (cliente sin teléfono). */
const ASUNTO_GENERICO = "Recordatorio de tu factura {{folio}}";

function sucursalElegida(): string {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_ELIGE_SUCURSAL_COBRANZA);
  }
  return sucursalActivaId;
}

/* ------------------------------------------------------------------ reglas */

export type EntradaRegla = Pick<
  ReglaDeCobranza,
  "campo" | "operador" | "dias" | "plantilla" | "canal" | "incluirLiga" | "activa"
> & { id?: string };

async function reglaDe(id: string): Promise<ReglaDeCobranza> {
  const regla = await repoReglasCobranza.obtener(id);
  if (!regla) {
    throw new ErrorDeNegocio("No se encontró la regla. Puede que sea de otra sucursal.");
  }
  return regla;
}

/** Crea o edita una regla: días enteros no negativos y una plantilla conocida. */
export async function guardarRegla(entrada: EntradaRegla): Promise<ReglaDeCobranza> {
  sucursalElegida();
  if (!Number.isInteger(entrada.dias) || entrada.dias < 0) {
    throw new ErrorDeNegocio("Los días de la regla deben ser un entero de 0 o más.");
  }
  if (!plantillaDe(entrada.plantilla)) {
    throw new ErrorDeNegocio("Elige una de las plantillas de cobranza.");
  }
  const datos: DatosNuevos<ReglaDeCobranza> = {
    campo: entrada.campo,
    operador: entrada.operador,
    dias: entrada.dias,
    plantilla: entrada.plantilla,
    canal: entrada.canal,
    incluirLiga: entrada.incluirLiga,
    activa: entrada.activa,
  };
  if (entrada.id === undefined) return repoReglasCobranza.crear(datos);
  await reglaDe(entrada.id);
  return repoReglasCobranza.actualizar(entrada.id, datos);
}

/** Activa o desactiva una regla. */
export async function alternarRegla(id: string): Promise<ReglaDeCobranza> {
  const regla = await reglaDe(id);
  return repoReglasCobranza.actualizar(id, { activa: !regla.activa });
}

/** Borra una regla; su historial de envíos se conserva. */
export async function eliminarRegla(id: string): Promise<void> {
  await reglaDe(id);
  await repoReglasCobranza.eliminar(id);
}

/* ----------------------------------------------------------------- corrida */

export interface ResultadoCobranza {
  evaluadas: number;
  enviados: number;
  fallidos: number;
  ligas: number;
}

/** «7 recordatorios enviados, 1 fallido» (más las ligas, si hubo). */
export function textoDeResumenCobranza(resultado: ResultadoCobranza): string {
  const enviados = `${resultado.enviados} ${resultado.enviados === 1 ? "recordatorio enviado" : "recordatorios enviados"}`;
  const fallidos = `${resultado.fallidos} ${resultado.fallidos === 1 ? "fallido" : "fallidos"}`;
  const ligas =
    resultado.ligas > 0
      ? `, ${resultado.ligas} ${resultado.ligas === 1 ? "liga de pago nueva" : "ligas de pago nuevas"}`
      : "";
  return `${enviados}, ${fallidos}${ligas}`;
}

/**
 * La liga que acompaña el recordatorio (decisión 12): reutiliza la activa si
 * su monto es el saldo; si el monto difiere (hubo un cobro parcial), la
 * cancela y crea otra por el saldo; sin liga activa, crea una. Una cuenta sin
 * saldo o en dólares no recibe liga.
 */
async function ligaParaCuenta(
  cuenta: CuentaPorCobrar,
): Promise<{ liga: LigaDePago; nueva: boolean } | undefined> {
  if (cuenta.moneda !== "MXN" || redondearCentavos(cuenta.saldo) <= 0) return undefined;
  const { hoy } = contextoDatos();
  const activa = (await repoLigasDePago.listarTodas()).find(
    (liga) =>
      liga.cuentaId === cuenta.id && estadoDeLiga(liga, hoy, cuenta.saldo) === "ACTIVA",
  );
  if (activa && redondearCentavos(activa.monto) === redondearCentavos(cuenta.saldo)) {
    return { liga: activa, nueva: false };
  }
  if (activa) await cancelarLigaDePago(activa.id);
  return { liga: await crearLigaDePago(cuenta.id), nueva: true };
}

/** Manda un recordatorio y guarda su envío; un `ErrorDeNegocio` queda como envío fallido. */
async function enviarRecordatorio(
  { regla, cuenta, dias }: EnvioPorHacer,
  conLigas: boolean,
): Promise<{ envio: EnvioDeCobranza; ligaNueva: boolean }> {
  const { hoy } = contextoDatos();
  const cliente = await repoClientes.obtener(cuenta.clienteId);
  const canal = canalSegunContacto(regla.canal, cliente ?? {});
  const base = {
    sucursalId: cuenta.sucursalId,
    reglaId: regla.id,
    cuentaId: cuenta.id,
    clienteId: cuenta.clienteId,
    canal,
    fecha: hoy,
  };
  try {
    const plantilla = plantillaDe(regla.plantilla);
    if (!plantilla) {
      throw new ErrorDeNegocio(
        `La regla usa una plantilla que ya no existe: ${regla.plantilla}.`,
      );
    }
    const liga = regla.incluirLiga && conLigas ? await ligaParaCuenta(cuenta) : undefined;
    const valores = valoresDePlantilla(
      cuenta,
      cliente?.contacto ?? cliente?.nombre ?? "cliente",
      dias,
      liga ? urlDeLiga(liga.liga) : undefined,
    );
    const contacto = contactoSegunCanal(canal, cliente ?? {});
    const mensaje = await enviarMensaje({
      canal,
      destinatario: {
        nombre: cliente?.nombre ?? "Cliente",
        ...(contacto ? { contacto } : {}),
      },
      ...(canal === "CORREO"
        ? { asunto: renderPlantilla(plantilla.asunto ?? ASUNTO_GENERICO, valores).texto }
        : {}),
      cuerpo: renderPlantilla(plantilla.cuerpo, valores).texto,
      origen: {
        modulo: "finanzas",
        id: cuenta.id,
        etiqueta: `Cobranza de ${cuenta.folio}`,
      },
      automatico: true,
      sucursalId: cuenta.sucursalId,
    });
    const envio = await repoEnviosCobranza.crear({
      ...base,
      estado: mensaje.estado,
      mensajeId: mensaje.id,
      ...(liga ? { ligaId: liga.liga.id } : {}),
      ...(mensaje.motivoFalla ? { motivoFalla: mensaje.motivoFalla } : {}),
    });
    return { envio, ligaNueva: liga?.nueva ?? false };
  } catch (error) {
    if (!(error instanceof ErrorDeNegocio)) throw error;
    const envio = await repoEnviosCobranza.crear({
      ...base,
      estado: "FALLIDO",
      motivoFalla: error.message,
    });
    return { envio, ligaNueva: false };
  }
}

/**
 * La corrida de la cobranza en la sucursal activa: evalúa las reglas activas
 * contra las cuentas y el historial, y manda un recordatorio por cliente. Un
 * fallo de un cliente no detiene a los demás. Correrla dos veces el mismo día
 * no repite ningún aviso.
 */
export async function ejecutarCobranza(): Promise<ResultadoCobranza> {
  sucursalElegida();
  const [reglas, cuentas, envios, conLigas] = await Promise.all([
    repoReglasCobranza.listar(),
    repoCuentasPorCobrar.listar(),
    repoEnviosCobranza.listar(),
    solucionPrendida("pagos-y-conciliacion"),
  ]);
  const porHacer = evaluarReglas(reglas, cuentas, envios, contextoDatos().hoy);
  const resultado: ResultadoCobranza = {
    evaluadas: cuentasCobrables(cuentas).length,
    enviados: 0,
    fallidos: 0,
    ligas: 0,
  };
  for (const pendiente of porHacer) {
    const { envio, ligaNueva } = await enviarRecordatorio(pendiente, conLigas);
    if (envio.estado === "ENVIADO") resultado.enviados += 1;
    else resultado.fallidos += 1;
    if (ligaNueva) resultado.ligas += 1;
  }
  if (porHacer.length > 0) {
    await registrarEvento({
      accion: "CREAR",
      coleccion: repoEnviosCobranza.coleccion,
      etiqueta: "Envíos de cobranza",
      descripcion: `Cobranza automática: ${textoDeResumenCobranza(resultado)}`,
    });
  }
  return resultado;
}
