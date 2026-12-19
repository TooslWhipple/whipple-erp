import { redondearCentavos } from "@/nucleo/dinero";
import { sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng } from "@/nucleo/prng";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import {
  CONDICIONES_RECIBIDAS,
  cuentasRecuperables,
  type EstadoHoja,
  type HojaDeRecuperacion,
  type OrigenHoja,
  type TipoHoja,
} from "../dominio/hojas-recuperacion";
import { semillaCuentasPorCobrar } from "./semillas";

/*
 * Semilla de hojas de recuperación (sub-plan 09 del catálogo 88): unas 10
 * hojas sobre cuentas vencidas reales, pendientes, programadas y recuperadas,
 * de ambos orígenes. Las recuperadas son de mercancía: las de saldo no se
 * siembran como recuperadas para no sembrar cobros (C7). Pura y determinista.
 */

const SEMILLA_HOJAS = 2026_12_11;

const PLAN: readonly { tipo: TipoHoja; estado: EstadoHoja; origen: OrigenHoja }[] = [
  { tipo: "SALDO", estado: "PENDIENTE", origen: "COBRANZA" },
  { tipo: "MERCANCIA", estado: "PENDIENTE", origen: "ATENCION_AL_CLIENTE" },
  { tipo: "SALDO", estado: "PENDIENTE", origen: "COBRANZA" },
  { tipo: "MERCANCIA", estado: "PENDIENTE", origen: "COBRANZA" },
  { tipo: "SALDO", estado: "PROGRAMADA", origen: "COBRANZA" },
  { tipo: "MERCANCIA", estado: "PROGRAMADA", origen: "ATENCION_AL_CLIENTE" },
  { tipo: "SALDO", estado: "PROGRAMADA", origen: "ATENCION_AL_CLIENTE" },
  { tipo: "MERCANCIA", estado: "RECUPERADA", origen: "COBRANZA" },
  { tipo: "MERCANCIA", estado: "RECUPERADA", origen: "ATENCION_AL_CLIENTE" },
  { tipo: "MERCANCIA", estado: "RECUPERADA", origen: "COBRANZA" },
];

const ARTICULOS: readonly string[] = [
  "Rotomartillo SDS Plus de 800 W",
  "Andamio tubular de 1.5 m, dos cuerpos",
  "Revolvedora de concreto de un saco",
  "Bomba sumergible de 1 HP",
  "Rollo de cable THW calibre 10",
  "Cortadora de piso de 14 pulgadas",
];

const RESPONSABLES: readonly string[] = [
  "Héctor Salinas",
  "Mariana Cantú",
  "Jorge Treviño",
  "Lucía Garza",
];

function idDe(indice: number): string {
  return `hoj-${String(indice + 1).padStart(4, "0")}`;
}

function momento(fecha: FechaISO, hora: string): MomentoISO {
  return `${fecha}T${hora}`;
}

function mayor(a: FechaISO, b: FechaISO): FechaISO {
  return a > b ? a : b;
}

function menor(a: FechaISO, b: FechaISO): FechaISO {
  return a < b ? a : b;
}

export function semillaHojasRecuperacion(hoy: FechaISO): HojaDeRecuperacion[] {
  const prng = crearPrng(SEMILLA_HOJAS);
  const vencidas = prng.barajar(
    cuentasRecuperables(semillaCuentasPorCobrar(hoy), [], hoy),
  );
  const folios: string[] = [];
  return PLAN.slice(0, vencidas.length).map((plan, indice): HojaDeRecuperacion => {
    const cuenta = vencidas[indice];
    // La hoja nace después de que la cuenta venció, y nunca después de hoy.
    const creada = mayor(
      sumarDias(cuenta.fechaVencimiento ?? hoy, 1),
      sumarDias(hoy, -prng.entero(2, 25)),
    );
    const folio = siguienteFolio("HR", folios, Number(creada.slice(0, 4)));
    folios.push(folio);
    const articulo = ARTICULOS[indice % ARTICULOS.length];
    const monto =
      plan.tipo === "SALDO"
        ? cuenta.saldo
        : redondearCentavos(Math.min(cuenta.saldo, prng.entero(3_000, 25_000)));
    const programada =
      plan.estado === "PROGRAMADA"
        ? sumarDias(hoy, prng.entero(1, 7))
        : plan.estado === "RECUPERADA"
          ? menor(hoy, sumarDias(creada, prng.entero(1, 2)))
          : undefined;
    const recuperada = plan.estado === "RECUPERADA" ? programada : undefined;
    return {
      id: idDe(indice),
      sucursalId: cuenta.sucursalId,
      folio,
      tipo: plan.tipo,
      origen: plan.origen,
      cuentaId: cuenta.id,
      clienteId: cuenta.clienteId,
      concepto: plan.tipo === "SALDO" ? `Saldo vencido de ${cuenta.folio}` : articulo,
      monto,
      estado: plan.estado,
      ...(programada
        ? {
            fechaProgramada: programada,
            responsable: RESPONSABLES[indice % RESPONSABLES.length],
          }
        : {}),
      ...(recuperada
        ? {
            recuperadaEn: recuperada,
            condicion: CONDICIONES_RECIBIDAS[indice % CONDICIONES_RECIBIDAS.length],
          }
        : {}),
      creadoEn: momento(creada, "10:30:00"),
      actualizadoEn: momento(recuperada ?? creada, "10:30:00"),
    };
  });
}
