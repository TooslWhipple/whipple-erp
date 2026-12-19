import { describe, expect, it } from "vitest";

import type { LoteDeSincronizacion } from "@/modulos/administracion";
import type { Poliza } from "@/modulos/contabilidad";
import {
  tableroDeCartera,
  type CuentaPorCobrar,
  type MovimientoBancario,
  type Pago,
  type Seguimiento,
} from "@/modulos/finanzas";

import { crearContrato, crearLocal, crearPlaza } from "../../dominio/fixtures";
import { CONTRATOS_QUE_FACTURAN } from "../datos/contratos-que-facturan";
import { primeraCorrida } from "../dominio/rentas";
import {
  avisosDeHoy,
  avisosDeRentasPorEnviar,
  cobradoAlDia,
  conteoPorPestana,
  contratosYPlazasQueFacturan,
  enviosDeHoy,
  facturadoDelMes,
  filasDeRentas,
  filtrarPorPestana,
  locatariosConAtraso,
  proximasFacturas,
  resumenDeSincronizacion,
  textoDeAvisos,
} from "./agregados";

const HOY = "2026-12-16";
const [SUCURSAL, [FACTURA_A, FACTURA_B]] = Object.entries(CONTRATOS_QUE_FACTURAN)[0];

const PLAZA = crearPlaza({ id: "plz-1", nombre: "Plaza Norte" });
const LOCALES = [
  crearLocal({ id: "loc-1", codigo: "A-01" }),
  crearLocal({ id: "loc-2", codigo: "A-02" }),
  crearLocal({ id: "loc-3", codigo: "B-01", plazaId: "plz-2" }),
];
const PLAZAS = [PLAZA, crearPlaza({ id: "plz-2", nombre: "Plaza Sur" })];

/** Contrato que factura (está en la lista) con aniversario el día `dia`. */
function contrato(id: string, localId: string, dia: string, clienteId = "cli-0001") {
  return crearContrato({
    id,
    sucursalId: SUCURSAL,
    localId,
    clienteId,
    inicio: `2025-01-${dia}`,
    rentaMensual: 10_000,
  });
}

const CONTRATOS = [
  contrato(FACTURA_A, "loc-1", "10", "cli-0001"),
  contrato(FACTURA_B, "loc-2", "14", "cli-0002"),
];

/** Rentas emitidas por la primera corrida a `HOY`: la del 10 ya venció, la del 14 no. */
function rentas(): CuentaPorCobrar[] {
  return primeraCorrida(CONTRATOS, [], HOY);
}

function pagada(cuenta: CuentaPorCobrar): CuentaPorCobrar {
  return { ...cuenta, pagado: cuenta.total, saldo: 0 };
}

function pago(cuenta: CuentaPorCobrar): Pago {
  return {
    id: `pag-${cuenta.id}`,
    sucursalId: SUCURSAL,
    creadoEn: `${HOY}T10:00:00-06:00`,
    actualizadoEn: `${HOY}T10:00:00-06:00`,
    tipo: "COBRO",
    cuentaId: cuenta.id,
    monto: cuenta.total,
    fecha: HOY,
    metodo: "TRANSFERENCIA",
    registradoPor: "usr-003",
  };
}

describe("pestañas y filas", () => {
  it("separa por vencer, con atraso y pagadas, con inmueble y aniversario", () => {
    const [vencida, porVencer] = rentas();
    const cobrada = pagada({
      ...vencida,
      id: "cxc-pagada",
      origenId: `${FACTURA_A}:2026-11`,
    });
    const seguimiento: Seguimiento = {
      id: "seg-1",
      sucursalId: SUCURSAL,
      creadoEn: `${HOY}T09:00:00-06:00`,
      actualizadoEn: `${HOY}T09:00:00-06:00`,
      cuentaId: vencida.id,
      tipo: "LLAMADA",
      resultado: "PROMESA_DE_PAGO",
      descripcion: "Paga el viernes",
      proximaFecha: "2026-12-18",
      registradoPor: "usr-003",
    };
    const tarjetas = tableroDeCartera(
      [vencida, porVencer, cobrada],
      [seguimiento],
      [],
      [pago(cobrada)],
      new Map(),
      HOY,
    );
    const filas = filasDeRentas(tarjetas, CONTRATOS, LOCALES, PLAZAS, [seguimiento]);
    expect(conteoPorPestana(filas)).toEqual({
      TODAS: 3,
      POR_VENCER: 1,
      CON_ATRASO: 1,
      PAGADAS: 1,
    });
    const [atrasada] = filtrarPorPestana(filas, "CON_ATRASO");
    expect(atrasada).toMatchObject({
      inmueble: "Plaza Norte · Local A-01",
      aniversario: 10,
      ultimoSeguimiento: { id: "seg-1" },
    });
    expect(filtrarPorPestana(filas, "PAGADAS")[0].tarjeta.etapa).toBe("PAGADA");
  });
});

describe("indicadores", () => {
  it("cobrado al día con la meta de 95% y «Sin dato» sin rentas exigibles", () => {
    const [vencida, porVencer] = rentas();
    expect(cobradoAlDia([porVencer], HOY)).toBeNull();
    expect(cobradoAlDia([vencida, porVencer], HOY)).toBe(0);
    expect(cobradoAlDia([pagada(vencida), porVencer], HOY)).toBe(1);
    expect(facturadoDelMes([vencida, porVencer], HOY)).toBe(23_200);
  });

  it("cuenta locatarios con atraso y los de más de 60 días", () => {
    const [vencida] = rentas();
    const vieja = {
      ...vencida,
      id: "cxc-vieja",
      clienteId: "cli-0009",
      fechaVencimiento: "2026-09-01",
    };
    expect(locatariosConAtraso([vencida, vieja], HOY)).toEqual({ total: 2, graves: 1 });
  });

  it("cuenta los avisos de hoy sobre estas rentas", () => {
    const [vencida] = rentas();
    const envio = {
      id: "env-1",
      sucursalId: SUCURSAL,
      creadoEn: `${HOY}T08:00:00-06:00`,
      actualizadoEn: `${HOY}T08:00:00-06:00`,
      reglaId: "reg-1",
      cuentaId: vencida.id,
      clienteId: vencida.clienteId,
      canal: "WHATSAPP" as const,
      estado: "ENVIADO" as const,
      fecha: HOY,
    };
    const envios = [
      envio,
      { ...envio, id: "env-2", fecha: "2026-12-15" },
      { ...envio, id: "env-3", estado: "FALLIDO" as const },
    ];
    expect(avisosDeHoy(envios, [vencida], HOY)).toBe(1);
    expect(enviosDeHoy(envios, [vencida], HOY)).toEqual({ ENVIADO: 1, FALLIDO: 1 });
  });
});

describe("avisos de rentas por enviar", () => {
  it("cuenta solo los envíos pendientes que caen sobre estas rentas", () => {
    const [primera, segunda] = rentas();
    const porHacer = [
      { cuenta: primera },
      { cuenta: { id: "cxc-de-otra-venta" } },
      { cuenta: segunda },
    ];
    expect(avisosDeRentasPorEnviar(porHacer, [primera, segunda])).toBe(2);
    expect(avisosDeRentasPorEnviar(porHacer, [])).toBe(0);
  });
});

describe("textoDeAvisos", () => {
  const SIN_AVISOS = {
    deRentas: 0,
    fallidosDeRentas: 0,
    yaEnviadosHoy: 0,
    yaFallidosHoy: 0,
    cobranza: { evaluadas: 5, enviados: 3, fallidos: 0, ligas: 0 },
  };

  it("con cero avisos de rentas dice por qué", () => {
    expect(textoDeAvisos(SIN_AVISOS)).toBe(
      "Ningún aviso de renta: ninguna renta está hoy en etapa de aviso, o su locatario ya recibió el de una cuenta más atrasada. En toda la sucursal: 3 recordatorios enviados, 0 fallidos.",
    );
  });

  it("cuenta los avisos de rentas y resume la corrida de la sucursal con ligas", () => {
    expect(
      textoDeAvisos({
        ...SIN_AVISOS,
        deRentas: 1,
        cobranza: { evaluadas: 5, enviados: 1, fallidos: 0, ligas: 1 },
      }),
    ).toBe(
      "1 aviso de renta enviado. En toda la sucursal: 1 recordatorio enviado, 0 fallidos, 1 liga de pago nueva.",
    );
  });

  it("si los avisos de hoy ya salieron, lo dice con su número", () => {
    expect(
      textoDeAvisos({
        ...SIN_AVISOS,
        yaEnviadosHoy: 2,
        cobranza: { evaluadas: 5, enviados: 0, fallidos: 0, ligas: 0 },
      }),
    ).toBe(
      "Ningún aviso de renta nuevo: los de hoy ya se mandaron (2 avisos de rentas enviados) y la cobranza automática no repite un aviso el mismo día. En toda la sucursal: 0 recordatorios enviados, 0 fallidos.",
    );
  });

  it("cuenta los avisos de rentas fallidos aparte", () => {
    expect(
      textoDeAvisos({
        ...SIN_AVISOS,
        deRentas: 1,
        fallidosDeRentas: 1,
        cobranza: { evaluadas: 5, enviados: 1, fallidos: 2, ligas: 0 },
      }),
    ).toBe(
      "1 aviso de renta enviado, 1 fallido (el motivo de cada fallido queda en el historial de la cobranza automática). En toda la sucursal: 1 recordatorio enviado, 2 fallidos.",
    );
  });
});

describe("contratos que facturan y próximas", () => {
  it("cuenta contratos y plazas sin contratos terminados", () => {
    const terminado = { ...CONTRATOS[1], fin: "2026-12-01", localId: "loc-3" };
    expect(contratosYPlazasQueFacturan(CONTRATOS, LOCALES, HOY)).toEqual({
      contratos: 2,
      plazas: 1,
    });
    expect(contratosYPlazasQueFacturan([CONTRATOS[0], terminado], LOCALES, HOY)).toEqual({
      contratos: 1,
      plazas: 1,
    });
  });

  it("lista los aniversarios de los próximos 7 días con su inmueble", () => {
    const proximo = contrato(FACTURA_A, "loc-1", "20");
    expect(proximasFacturas([proximo], [], LOCALES, PLAZAS, HOY)).toEqual([
      {
        contratoId: FACTURA_A,
        clienteId: "cli-0001",
        fecha: "2026-12-20",
        subtotal: 10_000,
        inmueble: "Plaza Norte · Local A-01",
      },
    ]);
  });
});

describe("resumen de sincronización con el ERP contable", () => {
  const MOMENTO = `${HOY}T10:00:00-06:00`;

  function poliza(id: string, origenTipo: "CXC" | "COBRO", origenId: string): Poliza {
    return {
      id,
      sucursalId: SUCURSAL,
      creadoEn: MOMENTO,
      actualizadoEn: MOMENTO,
      folio: `I-2026-${id}`,
      tipo: "INGRESO",
      fecha: HOY,
      concepto: "Renta",
      estado: "APLICADA",
      origen: "AUTOMATICA",
      origenTipo,
      origenId,
      movimientos: [],
    };
  }

  function lote(
    id: string,
    creadoEn: string,
    entidad: "POLIZAS" | "CLIENTES",
  ): LoteDeSincronizacion {
    return {
      id,
      creadoEn,
      actualizadoEn: creadoEn,
      destino: "ODOO",
      entidad,
      fecha: creadoEn.slice(0, 10),
      enviados: 1,
      rechazados: 0,
      motivosDeRechazo: [],
      estado: "ENVIADO",
      automatico: false,
      usuarioId: "usr-001",
    };
  }

  it("con datos de la demo cuenta rentas, pagos, pólizas, diferencias y el último envío", () => {
    const [vencida, porVencer] = rentas();
    const cobrada = pagada(vencida);
    const cobro = pago(vencida);
    const movimiento: MovimientoBancario = {
      id: "mov-1",
      sucursalId: SUCURSAL,
      creadoEn: MOMENTO,
      actualizadoEn: MOMENTO,
      cuentaBancariaId: "cb-1",
      fecha: HOY,
      concepto: "SPEI",
      tipo: "INGRESO",
      monto: cobro.monto,
      conciliado: false,
      pagoId: cobro.id,
    };
    const resumen = resumenDeSincronizacion({
      rentas: [cobrada, porVencer],
      pagos: [cobro],
      movimientos: [movimiento],
      polizas: [poliza("p1", "CXC", vencida.id), poliza("p2", "COBRO", cobro.id)],
      lotes: [
        lote("l1", "2026-12-15T09:00:00-06:00", "POLIZAS"),
        lote("l2", "2026-12-16T09:00:00-06:00", "POLIZAS"),
        lote("l3", "2026-12-16T11:00:00-06:00", "CLIENTES"),
      ],
      hoy: HOY,
    });
    expect(resumen.rentasFacturadas).toEqual({
      cuantas: 2,
      importe: vencida.total + porVencer.total,
    });
    expect(resumen.pagosAplicados).toEqual({ cuantas: 1, importe: cobro.monto });
    expect(resumen.polizasGeneradas).toBe(2);
    // La renta sin póliza y el cobro sin conciliar con el banco.
    expect(resumen.diferenciasPorConciliar).toEqual({
      cuantas: 2,
      importe: porVencer.total + cobro.monto,
    });
    expect(resumen.ultimaSincronizacion?.id).toBe("l2");
  });

  it("con listas vacías todo sale en cero y sin último envío", () => {
    expect(
      resumenDeSincronizacion({
        rentas: [],
        pagos: [],
        movimientos: [],
        polizas: [],
        lotes: [],
        hoy: HOY,
      }),
    ).toEqual({
      rentasFacturadas: { cuantas: 0, importe: 0 },
      pagosAplicados: { cuantas: 0, importe: 0 },
      polizasGeneradas: 0,
      diferenciasPorConciliar: { cuantas: 0, importe: 0 },
    });
  });
});
