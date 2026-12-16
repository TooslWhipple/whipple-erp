import type { TonoChip } from "@/components/shared";
import { redondearCentavos } from "@/nucleo/dinero";
import { diasEntre } from "@/nucleo/fechas";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import type { CanalMensaje } from "@/nucleo/mensajeria";
import type { EntidadDeSucursal, FechaISO } from "@/nucleo/tipos";

import { rangoAntiguedad } from "./cartera";
import type { CuentaPorCobrar, Pago, RangoAntiguedad, Seguimiento } from "./tipos";

/*
 * Cobranza automática (decisiones 8 a 13 del sub-plan 09 del catálogo 88),
 * con la lógica de FolySoft (`automated-collection`): por regla, una cuenta
 * por cliente, la más cercana al umbral; una regla no repite sobre una cuenta
 * a la que ya avisó. Se agrega un recordatorio por cliente y corrida: gana la
 * regla más severa. El kanban por etapa es diseño propio, por validar con
 * Allan.
 */

/** «Fecha límite de pago» (días que faltan para vencer) o «Días vencidos». */
export type CampoRegla = "DIAS_PARA_VENCER" | "DIAS_VENCIDA";

export type OperadorRegla =
  "MAYOR" | "MAYOR_O_IGUAL" | "IGUAL" | "MENOR" | "MENOR_O_IGUAL";

export type IdPlantilla =
  | "RECORDATORIO_SEMANA"
  | "RECORDATORIO_PAGO"
  | "RECORDATORIO_WHATSAPP"
  | "INVITACION_PAGO";

export interface PlantillaDeCobranza {
  id: IdPlantilla;
  nombre: string;
  canal: CanalMensaje;
  /** Solo en correo. */
  asunto?: string;
  /** Variables: cliente, folio, total, fecha_limite, dias y liga. */
  cuerpo: string;
}

export interface ReglaDeCobranza extends EntidadDeSucursal {
  campo: CampoRegla;
  operador: OperadorRegla;
  dias: number;
  plantilla: IdPlantilla;
  canal: CanalMensaje;
  /** Con la solución de pagos prendida, el recordatorio lleva una liga de pago. */
  incluirLiga: boolean;
  activa: boolean;
}

export type EstadoEnvio = "ENVIADO" | "FALLIDO";

/** Un recordatorio que salió (o falló) en una corrida. */
export interface EnvioDeCobranza extends EntidadDeSucursal {
  reglaId: string;
  cuentaId: string;
  clienteId: string;
  canal: CanalMensaje;
  estado: EstadoEnvio;
  fecha: FechaISO;
  mensajeId?: string;
  ligaId?: string;
  motivoFalla?: string;
}

export type EtapaDeGestion =
  | "POR_VENCER"
  | "VENCIDA_SIN_GESTION"
  | "RECORDATORIO_ENVIADO"
  | "PROMESA_DE_PAGO"
  | "PAGADA";

export const ETIQUETA_CAMPO_REGLA: Record<CampoRegla, string> = {
  DIAS_PARA_VENCER: "Fecha límite de pago",
  DIAS_VENCIDA: "Días vencidos",
};

export const ETIQUETA_OPERADOR_REGLA: Record<OperadorRegla, string> = {
  MAYOR: "Mayor que",
  MAYOR_O_IGUAL: "Mayor o igual que",
  IGUAL: "Igual a",
  MENOR: "Menor que",
  MENOR_O_IGUAL: "Menor o igual que",
};

export const CAMPOS_REGLA: readonly CampoRegla[] = ["DIAS_PARA_VENCER", "DIAS_VENCIDA"];
export const OPERADORES_REGLA: readonly OperadorRegla[] = [
  "MAYOR",
  "MAYOR_O_IGUAL",
  "IGUAL",
  "MENOR",
  "MENOR_O_IGUAL",
];

export const ETAPAS_DE_GESTION: readonly EtapaDeGestion[] = [
  "POR_VENCER",
  "VENCIDA_SIN_GESTION",
  "RECORDATORIO_ENVIADO",
  "PROMESA_DE_PAGO",
  "PAGADA",
];

export const ETIQUETA_ETAPA_GESTION: Record<EtapaDeGestion, string> = {
  POR_VENCER: "Por vencer",
  VENCIDA_SIN_GESTION: "Vencida sin gestión",
  RECORDATORIO_ENVIADO: "Recordatorio enviado",
  PROMESA_DE_PAGO: "Promesa de pago",
  PAGADA: "Pagada",
};

export const TONO_ETAPA_GESTION: Record<EtapaDeGestion, TonoChip> = {
  POR_VENCER: "azul",
  VENCIDA_SIN_GESTION: "rojo",
  RECORDATORIO_ENVIADO: "ambar",
  PROMESA_DE_PAGO: "morado",
  PAGADA: "verde",
};

/** Las cuatro plantillas de la captura p09-2. Editarlas queda fuera de alcance. */
export const PLANTILLAS_DE_COBRANZA: readonly PlantillaDeCobranza[] = [
  {
    id: "RECORDATORIO_SEMANA",
    nombre: "Recordatorio de una semana",
    canal: "CORREO",
    asunto: "Tu factura {{folio}} vence el {{fecha_limite}}",
    cuerpo:
      "Hola {{cliente}}, te recordamos que tu factura {{folio}} por {{total}} vence el {{fecha_limite}}, en {{dias}} días.{{liga}}",
  },
  {
    id: "RECORDATORIO_PAGO",
    nombre: "Recordatorio de pago",
    canal: "WHATSAPP",
    cuerpo:
      "Hola {{cliente}}, tu factura {{folio}} por {{total}} venció el {{fecha_limite}} y lleva {{dias}} días vencida. Te pedimos realizar tu pago a la brevedad.{{liga}}",
  },
  {
    id: "RECORDATORIO_WHATSAPP",
    nombre: "Recordatorio por WhatsApp",
    canal: "WHATSAPP",
    cuerpo:
      "Hola {{cliente}}, tu factura {{folio}} por {{total}} vence el {{fecha_limite}}. Evita recargos pagando a tiempo.{{liga}}",
  },
  {
    id: "INVITACION_PAGO",
    nombre: "Invitación de pago",
    canal: "CORREO",
    asunto: "Invitación a regularizar tu factura {{folio}}",
    cuerpo:
      "Estimado {{cliente}}, tu factura {{folio}} por {{total}} lleva {{dias}} días vencida desde el {{fecha_limite}}. Te invitamos a ponerte al corriente o a comunicarte con nosotros para acordar una fecha de pago.{{liga}}",
  },
];

export function plantillaDe(id: IdPlantilla): PlantillaDeCobranza | undefined {
  return PLANTILLAS_DE_COBRANZA.find((plantilla) => plantilla.id === id);
}

/** `compareDays` de FolySoft. */
export function compararDias(
  real: number,
  operador: OperadorRegla,
  umbral: number,
): boolean {
  switch (operador) {
    case "MAYOR":
      return real > umbral;
    case "MAYOR_O_IGUAL":
      return real >= umbral;
    case "IGUAL":
      return real === umbral;
    case "MENOR":
      return real < umbral;
    case "MENOR_O_IGUAL":
      return real <= umbral;
  }
}

/** «Si Días vencidos es Mayor que 7 Días enviar: Recordatorio de pago», como en la captura. */
export function describirRegla(
  regla: Pick<ReglaDeCobranza, "campo" | "operador" | "dias" | "plantilla">,
): string {
  const plantilla = plantillaDe(regla.plantilla)?.nombre ?? regla.plantilla;
  return `Si ${ETIQUETA_CAMPO_REGLA[regla.campo]} es ${ETIQUETA_OPERADOR_REGLA[regla.operador]} ${regla.dias} Días enviar: ${plantilla}`;
}

/** WhatsApp pasa a correo si el cliente no tiene teléfono y sí correo (decisión 11). */
export function canalSegunContacto(
  canal: CanalMensaje,
  cliente: { telefono?: string; correo?: string },
): CanalMensaje {
  if (canal === "WHATSAPP" && !cliente.telefono?.trim() && cliente.correo?.trim()) {
    return "CORREO";
  }
  return canal;
}

/** El contacto del cliente para el canal: su teléfono por WhatsApp o su correo; sin él, nada. */
export function contactoSegunCanal(
  canal: CanalMensaje,
  cliente: { telefono?: string; correo?: string },
): string | undefined {
  return (canal === "WHATSAPP" ? cliente.telefono : cliente.correo)?.trim() || undefined;
}

/**
 * La métrica de la cuenta para el campo de la regla (`resolveConditionMetric`
 * de FolySoft): los días que faltan para vencer (si no ha vencido) o los días
 * vencida (si ya venció); `null` si la cuenta no aplica al campo.
 */
export function metricaDeCuenta(
  campo: CampoRegla,
  fechaVencimiento: FechaISO,
  hoy: FechaISO,
): number | null {
  const faltan = diasEntre(hoy, fechaVencimiento);
  if (campo === "DIAS_PARA_VENCER") return faltan >= 0 ? faltan : null;
  return faltan < 0 ? -faltan : null;
}

/** Cuanto mayor, más severa: una vencida pesa más que una por vencer; más días vencida, o menos para vencer. */
function severidad(regla: Pick<ReglaDeCobranza, "campo" | "dias">): number {
  return regla.campo === "DIAS_VENCIDA" ? 100_000 + regla.dias : -regla.dias;
}

/** Lo que una corrida debe enviar: la regla, la cuenta y los días de su métrica. */
export interface EnvioPorHacer {
  regla: ReglaDeCobranza;
  cuenta: CuentaPorCobrar;
  dias: number;
}

/** Cuentas que la cobranza considera: en MXN, no canceladas, con saldo y con vencimiento. */
export function cuentasCobrables(cuentas: readonly CuentaPorCobrar[]): CuentaPorCobrar[] {
  return cuentas.filter(
    (cuenta) =>
      !cuenta.cancelada &&
      cuenta.moneda === "MXN" &&
      redondearCentavos(cuenta.saldo) > 0 &&
      cuenta.fechaVencimiento !== undefined,
  );
}

/**
 * Lo que una corrida envía hoy (decisión 9): por regla activa, una cuenta por
 * cliente, la más cercana al umbral; una regla no repite sobre una cuenta a
 * la que ya avisó (un envío `FALLIDO` no cuenta como aviso, pero no se
 * reintenta el mismo día), ni sobre una a la que una regla más severa del
 * mismo campo ya avisó. Al final, un solo envío por cliente: el de la regla
 * más severa. Un cliente que ya tuvo un envío hoy (exitoso o fallido) no
 * recibe otro: correr la cobranza dos veces el mismo día no repite avisos.
 */
export function evaluarReglas(
  reglas: readonly ReglaDeCobranza[],
  cuentas: readonly CuentaPorCobrar[],
  envios: readonly EnvioDeCobranza[],
  hoy: FechaISO,
): EnvioPorHacer[] {
  const activas = reglas.filter((regla) => regla.activa);
  const porId = new Map(reglas.map((regla) => [regla.id, regla]));
  const avisadosHoy = new Set(
    envios.filter((envio) => envio.fecha === hoy).map((envio) => envio.clienteId),
  );
  const candidatas = cuentasCobrables(cuentas).filter(
    (cuenta) => !avisadosHoy.has(cuenta.clienteId),
  );

  const yaAvisada = (regla: ReglaDeCobranza, cuenta: CuentaPorCobrar) =>
    envios.some(
      (envio) =>
        envio.reglaId === regla.id &&
        envio.cuentaId === cuenta.id &&
        (envio.estado === "ENVIADO" || envio.fecha === hoy),
    );
  const cubierta = (regla: ReglaDeCobranza, cuenta: CuentaPorCobrar) =>
    envios.some((envio) => {
      if (envio.estado !== "ENVIADO" || envio.cuentaId !== cuenta.id) return false;
      const otra = porId.get(envio.reglaId);
      return (
        otra !== undefined &&
        otra.id !== regla.id &&
        otra.campo === regla.campo &&
        severidad(otra) > severidad(regla)
      );
    });

  const porCliente = new Map<string, EnvioPorHacer>();
  for (const regla of activas) {
    const elegidas = new Map<string, EnvioPorHacer>();
    for (const cuenta of candidatas) {
      const dias = metricaDeCuenta(regla.campo, cuenta.fechaVencimiento ?? hoy, hoy);
      if (dias === null || !compararDias(dias, regla.operador, regla.dias)) continue;
      if (yaAvisada(regla, cuenta) || cubierta(regla, cuenta)) continue;
      const actual = elegidas.get(cuenta.clienteId);
      if (
        !actual ||
        Math.abs(dias - regla.dias) < Math.abs(actual.dias - regla.dias) ||
        (Math.abs(dias - regla.dias) === Math.abs(actual.dias - regla.dias) &&
          cuenta.id < actual.cuenta.id)
      ) {
        elegidas.set(cuenta.clienteId, { regla, cuenta, dias });
      }
    }
    for (const [clienteId, envio] of elegidas) {
      const actual = porCliente.get(clienteId);
      if (
        !actual ||
        severidad(envio.regla) > severidad(actual.regla) ||
        (severidad(envio.regla) === severidad(actual.regla) &&
          envio.regla.id < actual.regla.id)
      ) {
        porCliente.set(clienteId, envio);
      }
    }
  }
  return [...porCliente.values()].sort((a, b) =>
    a.cuenta.clienteId.localeCompare(b.cuenta.clienteId),
  );
}

/** Los valores de las variables de una plantilla; `liga` va vacía si no hay liga. */
export function valoresDePlantilla(
  cuenta: Pick<CuentaPorCobrar, "folio" | "saldo" | "fechaVencimiento">,
  cliente: string,
  dias: number,
  urlLiga?: string,
): Record<string, string> {
  return {
    cliente,
    folio: cuenta.folio,
    total: formatMoneda(cuenta.saldo),
    fecha_limite: cuenta.fechaVencimiento ? formatFecha(cuenta.fechaVencimiento) : "—",
    dias: String(dias),
    liga: urlLiga ? ` Paga en línea: ${urlLiga}` : "",
  };
}

/** Días que un recordatorio enviado mantiene la cuenta en «Recordatorio enviado». */
export const DIAS_RECORDATORIO_VIGENTE = 14;
/** Días que una cuenta saldada se queda en «Pagada». */
export const DIAS_PAGADA_VISIBLE = 7;

/**
 * Etapa de la cuenta (decisión 13), la primera que se cumple: pagada (saldo
 * cero y un cobro en los últimos 7 días), promesa (el último seguimiento es
 * una promesa con fecha de hoy o futura), recordatorio (un envío exitoso en
 * los últimos 14 días), vencida sin gestión y por vencer.
 */
export function etapaDeGestion(
  cuenta: CuentaPorCobrar,
  seguimientos: readonly Seguimiento[],
  envios: readonly EnvioDeCobranza[],
  pagos: readonly Pago[],
  hoy: FechaISO,
): EtapaDeGestion {
  const dentroDe = (fecha: FechaISO, dias: number) => {
    const transcurridos = diasEntre(fecha, hoy);
    return transcurridos >= 0 && transcurridos <= dias;
  };
  if (
    redondearCentavos(cuenta.saldo) <= 0 &&
    pagos.some(
      (pago) =>
        pago.tipo === "COBRO" &&
        pago.cuentaId === cuenta.id &&
        dentroDe(pago.fecha, DIAS_PAGADA_VISIBLE),
    )
  ) {
    return "PAGADA";
  }
  const ultimo = seguimientos
    .filter((seguimiento) => seguimiento.cuentaId === cuenta.id)
    .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn))[0];
  if (
    ultimo?.resultado === "PROMESA_DE_PAGO" &&
    ultimo.proximaFecha !== undefined &&
    ultimo.proximaFecha >= hoy
  ) {
    return "PROMESA_DE_PAGO";
  }
  if (
    envios.some(
      (envio) =>
        envio.cuentaId === cuenta.id &&
        envio.estado === "ENVIADO" &&
        dentroDe(envio.fecha, DIAS_RECORDATORIO_VIGENTE),
    )
  ) {
    return "RECORDATORIO_ENVIADO";
  }
  if (cuenta.fechaVencimiento !== undefined && cuenta.fechaVencimiento < hoy) {
    return "VENCIDA_SIN_GESTION";
  }
  return "POR_VENCER";
}

export interface TarjetaDeCartera {
  cuenta: CuentaPorCobrar;
  cliente: string;
  rango: RangoAntiguedad;
  diasVencida: number;
  etapa: EtapaDeGestion;
}

/**
 * Las tarjetas del tablero: cuentas en MXN no canceladas con saldo, más las
 * saldadas en los últimos 7 días (columna «Pagada»), con su rango de
 * antigüedad y su etapa; agrupables por rango o por etapa.
 */
export function tableroDeCartera(
  cuentas: readonly CuentaPorCobrar[],
  seguimientos: readonly Seguimiento[],
  envios: readonly EnvioDeCobranza[],
  pagos: readonly Pago[],
  nombres: ReadonlyMap<string, string>,
  hoy: FechaISO,
): TarjetaDeCartera[] {
  return cuentas
    .filter((cuenta) => !cuenta.cancelada && cuenta.moneda === "MXN")
    .map((cuenta): TarjetaDeCartera => {
      const diasVencida =
        cuenta.fechaVencimiento && cuenta.fechaVencimiento < hoy
          ? diasEntre(cuenta.fechaVencimiento, hoy)
          : 0;
      return {
        cuenta,
        cliente: nombres.get(cuenta.clienteId) ?? cuenta.clienteId,
        rango: rangoAntiguedad(diasVencida),
        diasVencida,
        etapa: etapaDeGestion(cuenta, seguimientos, envios, pagos, hoy),
      };
    })
    .filter(
      (tarjeta) =>
        redondearCentavos(tarjeta.cuenta.saldo) > 0 || tarjeta.etapa === "PAGADA",
    )
    .sort(
      (a, b) =>
        b.diasVencida - a.diasVencida || a.cuenta.folio.localeCompare(b.cuenta.folio),
    );
}
