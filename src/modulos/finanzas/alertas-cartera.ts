import type { Cliente } from "@/modulos/catalogos";
import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { diasEntre } from "@/nucleo/fechas";
import { formatMoneda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { EnvioDeCobranza } from "./dominio/cobranza";
import {
  resumenDeCredito,
  rutaDeEstadoDeCuenta,
  type LineaDeCredito,
} from "./dominio/credito";
import type { SolicitudDeCredito } from "./dominio/solicitudes-credito";
import type { CuentaPorCobrar } from "./dominio/tipos";

/*
 * Alertas de cartera y crédito (sub-plan 09 del catálogo 88): líneas
 * rebasadas, solicitudes que esperan revisión y recordatorios de cobranza
 * que fallaron. Se calculan, no se guardan.
 */

const REGLA_REBASADA = "finanzas.credito-rebasado";
const REGLA_SOLICITUD = "finanzas.solicitud-pendiente";
const REGLA_COBRANZA_FALLIDA = "finanzas.cobranza-fallida";

/** Días que un envío fallido sigue avisando. */
export const DIAS_AVISO_COBRANZA_FALLIDA = 7;

/** Días en revisión desde los que una solicitud avisa, y desde los que urge. */
export const DIAS_AVISO_SOLICITUD = 2;
export const DIAS_URGENCIA_SOLICITUD = 5;

export interface DatosAlertasCartera {
  lineas: readonly LineaDeCredito[];
  cuentas: readonly CuentaPorCobrar[];
  clientes: readonly Pick<Cliente, "id" | "nombre">[];
  solicitudes: readonly SolicitudDeCredito[];
  envios: readonly EnvioDeCobranza[];
}

/** Una línea activa cuyo uso pasa del límite. La línea es de la empresa: la alerta no lleva sucursal. */
function alertasRebasadas(datos: DatosAlertasCartera, hoy: FechaISO): Alerta[] {
  const nombres = new Map(datos.clientes.map((cliente) => [cliente.id, cliente.nombre]));
  return datos.lineas.flatMap((linea): Alerta[] => {
    if (linea.estado !== "ACTIVA") return [];
    const resumen = resumenDeCredito(linea, datos.cuentas, linea.clienteId, hoy);
    if (resumen.semaforo !== "REBASADA") return [];
    const cliente = nombres.get(linea.clienteId) ?? linea.clienteId;
    return [
      {
        id: `${REGLA_REBASADA}:${linea.id}`,
        regla: REGLA_REBASADA,
        etiquetaRegla: "Líneas de crédito rebasadas",
        modulo: "finanzas",
        severidad: "ATENCION",
        titulo: `${cliente} rebasó su línea de crédito`,
        detalle: `Usa ${formatMoneda(resumen.usado)} de una línea de ${formatMoneda(linea.limite)}.`,
        fecha: hoy,
        ruta: rutaDeEstadoDeCuenta(linea.clienteId),
        permiso: "finanzas.credito.ver",
      },
    ];
  });
}

/** Solicitudes en revisión desde hace 2 días o más (ATENCION); 5 o más, URGENTE. */
function alertasSolicitudes(
  solicitudes: readonly SolicitudDeCredito[],
  hoy: FechaISO,
): Alerta[] {
  return solicitudes.flatMap((solicitud): Alerta[] => {
    if (solicitud.estado !== "PENDIENTE") return [];
    const enviada = (solicitud.enviadaEn ?? solicitud.creadoEn).slice(0, 10);
    const dias = diasEntre(enviada, hoy);
    if (dias < DIAS_AVISO_SOLICITUD) return [];
    return [
      {
        id: `${REGLA_SOLICITUD}:${solicitud.id}`,
        regla: REGLA_SOLICITUD,
        etiquetaRegla: "Solicitudes de crédito por revisar",
        modulo: "finanzas",
        severidad: dias >= DIAS_URGENCIA_SOLICITUD ? "URGENTE" : "ATENCION",
        titulo: `Solicitud ${solicitud.folio} por revisar`,
        detalle: `${solicitud.nombre} espera respuesta desde hace ${dias} días.`,
        fecha: enviada,
        ruta: "/finanzas/solicitudes-de-credito",
        permiso: "finanzas.solicitudes-credito.ver",
        sucursalId: solicitud.sucursalId,
      },
    ];
  });
}

/** Recordatorios de cobranza que fallaron en los últimos 7 días. */
function alertasCobranzaFallida(datos: DatosAlertasCartera, hoy: FechaISO): Alerta[] {
  const folios = new Map(datos.cuentas.map((cuenta) => [cuenta.id, cuenta.folio]));
  const nombres = new Map(datos.clientes.map((cliente) => [cliente.id, cliente.nombre]));
  return datos.envios.flatMap((envio): Alerta[] => {
    if (envio.estado !== "FALLIDO") return [];
    const dias = diasEntre(envio.fecha, hoy);
    if (dias < 0 || dias > DIAS_AVISO_COBRANZA_FALLIDA) return [];
    const folio = folios.get(envio.cuentaId) ?? envio.cuentaId;
    return [
      {
        id: `${REGLA_COBRANZA_FALLIDA}:${envio.id}`,
        regla: REGLA_COBRANZA_FALLIDA,
        etiquetaRegla: "Recordatorios de cobranza fallidos",
        modulo: "finanzas",
        severidad: "ATENCION",
        titulo: `No salió el recordatorio de ${folio}`,
        detalle: `${nombres.get(envio.clienteId) ?? envio.clienteId}: ${envio.motivoFalla ?? "sin motivo"}`,
        fecha: envio.fecha,
        ruta: "/finanzas/cobranza-automatica",
        permiso: "finanzas.cobranza-automatica.ver",
        sucursalId: envio.sucursalId,
      },
    ];
  });
}

/** Las alertas de cartera y crédito; puras. */
export function alertasCartera(datos: DatosAlertasCartera, hoy: FechaISO): Alerta[] {
  return [
    ...alertasRebasadas(datos, hoy),
    ...alertasSolicitudes(datos.solicitudes, hoy),
    ...alertasCobranzaFallida(datos, hoy),
  ];
}

/**
 * Lo que carga el aporte: líneas y cuentas de toda la empresa; solicitudes y
 * envíos de cobranza de la sucursal activa.
 */
export async function alertasDeCartera(): Promise<Alerta[]> {
  const [
    { repoCuentasPorCobrar },
    { repoLineasDeCredito, repoSolicitudesDeCredito },
    { repoEnviosCobranza },
    catalogos,
  ] = await Promise.all([
    import("./datos/repositorios"),
    import("./datos/repositorios-credito"),
    import("./datos/repositorios-cobranza-automatica"),
    import("@/modulos/catalogos"),
  ]);
  const [lineas, cuentas, clientes, solicitudes, envios] = await Promise.all([
    repoLineasDeCredito.listarTodas(),
    repoCuentasPorCobrar.listarTodas(),
    catalogos.repoClientes.listarTodas(),
    repoSolicitudesDeCredito.listar(),
    repoEnviosCobranza.listar(),
  ]);
  return alertasCartera(
    { lineas, cuentas, clientes, solicitudes, envios },
    contextoDatos().hoy,
  );
}
