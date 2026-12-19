import { semillaClientes } from "@/modulos/catalogos";
import { sumarDias } from "@/nucleo/fechas";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import {
  canalSegunContacto,
  evaluarReglas,
  type EnvioDeCobranza,
  type ReglaDeCobranza,
} from "../dominio/cobranza";
import { semillaCuentasPorCobrar } from "./semillas";

/*
 * Semilla de la cobranza automática (sub-plan 09 del catálogo 88): las nueve
 * reglas de la captura p09-2 por sucursal, cuatro activas, y el historial de
 * las dos semanas anteriores, que sale de evaluar las reglas día por día
 * sobre las cuentas sembradas. Todos los envíos sembrados son exitosos y sin
 * mensaje ligado (el caso fallido se ve en el recorrido). Pura y determinista.
 */

/** Días de historial: de hoy menos 14 a hoy menos 1. */
const DIAS_DE_HISTORIAL = 14;
const MAXIMO_ENVIOS = 300;

type DefinicionRegla = Pick<
  ReglaDeCobranza,
  "campo" | "operador" | "dias" | "plantilla" | "canal" | "incluirLiga" | "activa"
>;

/** Las nueve reglas de la captura, en su orden. */
const REGLAS: readonly DefinicionRegla[] = [
  {
    campo: "DIAS_PARA_VENCER",
    operador: "IGUAL",
    dias: 7,
    plantilla: "RECORDATORIO_SEMANA",
    canal: "CORREO",
    incluirLiga: false,
    activa: true,
  },
  {
    campo: "DIAS_PARA_VENCER",
    operador: "IGUAL",
    dias: 3,
    plantilla: "RECORDATORIO_WHATSAPP",
    canal: "WHATSAPP",
    incluirLiga: false,
    activa: false,
  },
  {
    campo: "DIAS_PARA_VENCER",
    operador: "IGUAL",
    dias: 1,
    plantilla: "RECORDATORIO_WHATSAPP",
    canal: "WHATSAPP",
    incluirLiga: true,
    activa: true,
  },
  {
    campo: "DIAS_PARA_VENCER",
    operador: "IGUAL",
    dias: 0,
    plantilla: "RECORDATORIO_WHATSAPP",
    canal: "WHATSAPP",
    incluirLiga: false,
    activa: false,
  },
  {
    campo: "DIAS_VENCIDA",
    operador: "MAYOR",
    dias: 1,
    plantilla: "RECORDATORIO_PAGO",
    canal: "WHATSAPP",
    incluirLiga: false,
    activa: false,
  },
  {
    campo: "DIAS_VENCIDA",
    operador: "MAYOR",
    dias: 3,
    plantilla: "RECORDATORIO_PAGO",
    canal: "WHATSAPP",
    incluirLiga: false,
    activa: false,
  },
  {
    campo: "DIAS_VENCIDA",
    operador: "MAYOR",
    dias: 7,
    plantilla: "RECORDATORIO_PAGO",
    canal: "WHATSAPP",
    incluirLiga: false,
    activa: true,
  },
  {
    campo: "DIAS_VENCIDA",
    operador: "MAYOR",
    dias: 15,
    plantilla: "RECORDATORIO_PAGO",
    canal: "WHATSAPP",
    incluirLiga: true,
    activa: true,
  },
  {
    campo: "DIAS_VENCIDA",
    operador: "MAYOR",
    dias: 30,
    plantilla: "INVITACION_PAGO",
    canal: "CORREO",
    incluirLiga: false,
    activa: false,
  },
];

function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

function momento(fecha: FechaISO, hora: string): MomentoISO {
  return `${fecha}T${hora}`;
}

interface DatosCobranza {
  reglas: ReglaDeCobranza[];
  envios: EnvioDeCobranza[];
}

function construir(hoy: FechaISO): DatosCobranza {
  const alta = sumarDias(hoy, -120);
  const reglas: ReglaDeCobranza[] = IDS_SUCURSALES_DEMO.flatMap((sucursalId) =>
    REGLAS.map((definicion) => ({ ...definicion, sucursalId })),
  ).map((regla, indice) => ({
    ...regla,
    id: idDe("rcb", indice),
    creadoEn: momento(alta, "09:00:00"),
    actualizadoEn: momento(alta, "09:00:00"),
  }));

  const cuentas = semillaCuentasPorCobrar(hoy);
  const clientes = new Map(semillaClientes(hoy).map((cliente) => [cliente.id, cliente]));
  const envios: EnvioDeCobranza[] = [];
  for (let atras = DIAS_DE_HISTORIAL; atras >= 1; atras--) {
    const dia = sumarDias(hoy, -atras);
    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      const porHacer = evaluarReglas(
        reglas.filter((regla) => regla.sucursalId === sucursalId),
        cuentas.filter((cuenta) => cuenta.sucursalId === sucursalId),
        envios.filter((envio) => envio.sucursalId === sucursalId),
        dia,
      );
      for (const { regla, cuenta } of porHacer) {
        const cliente = clientes.get(cuenta.clienteId);
        envios.push({
          id: idDe("env", envios.length),
          sucursalId,
          reglaId: regla.id,
          cuentaId: cuenta.id,
          clienteId: cuenta.clienteId,
          canal: canalSegunContacto(regla.canal, cliente ?? {}),
          estado: "ENVIADO",
          fecha: dia,
          creadoEn: momento(dia, "08:00:00"),
          actualizadoEn: momento(dia, "08:00:00"),
        });
      }
    }
  }
  return { reglas, envios: envios.slice(-MAXIMO_ENVIOS) };
}

export function semillaReglasCobranza(hoy: FechaISO): ReglaDeCobranza[] {
  return construir(hoy).reglas;
}

export function semillaEnviosCobranza(hoy: FechaISO): EnvioDeCobranza[] {
  return construir(hoy).envios;
}
