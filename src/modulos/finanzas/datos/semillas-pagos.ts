import { semillaClientes, type Cliente } from "@/modulos/catalogos";
import { redondearCentavos } from "@/nucleo/dinero";
import { diasEntre, inicioDeMes, sumarDias } from "@/nucleo/fechas";
import { normalizarBusqueda } from "@/nucleo/formato";
import { crearPrng, type Prng } from "@/nucleo/prng";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { clabeVirtual } from "../dominio/clabe";
import {
  cuentasAbiertas,
  emparejarDeposito,
  type ClabeDeCliente,
  type ContextoEmparejamiento,
  type DepositoBancario,
  type MetodoIdentificacion,
} from "../dominio/conciliacion";
import { tokenDeLiga, vencimientoDeLiga, type LigaDePago } from "../dominio/liga";
import type { CuentaBancaria, CuentaPorCobrar, Pago } from "../dominio/tipos";
import {
  semillaCuentasBancarias,
  semillaCuentasPorCobrar,
  semillaMovimientosBancarios,
  semillaPagos,
} from "./semillas";

/*
 * Semilla de pagos STP y liga de pago (sub-plan 07, decisiones 9 y 10): pura
 * y determinista, y no siembra pagos (C7). Los depósitos aplicados se ligan a
 * cobros por transferencia ya sembrados cuyo movimiento está conciliado; el
 * de tarjeta es el de la liga pagada. Los pendientes caen en el mes en curso:
 * unos recibidos que la corrida diaria aplica al abrir, uno o dos
 * identificados con excedente para «Por revisar» y unos sin identificar.
 */

const SEMILLA_PAGOS = 2026_12_15;

const DEPOSITOS_APLICADOS = 30;
/** Cada cuántos aplicados uno se identificó por referencia y otro a mano. */
const CADA_REFERENCIA = 6;
const CADA_MANUAL = 8;

/** Atraso de cada depósito recibido (sin salir del mes) y cómo lo identificará el emparejador. */
const RECIBIDOS: readonly { atraso: number; metodo: MetodoIdentificacion }[] = [
  { atraso: 0, metodo: "CLABE" },
  { atraso: 1, metodo: "CLABE" },
  { atraso: 2, metodo: "CLABE" },
  { atraso: 3, metodo: "CLABE" },
  { atraso: 1, metodo: "REFERENCIA" },
  { atraso: 2, metodo: "MONTO" },
];

/** Atraso de cada depósito sin identificar, sin salir del mes. */
const ATRASOS_SIN_IDENTIFICAR: readonly number[] = [0, 2, 3, 3];

/** Consecutivo desde el que las CLABE no son de ningún cliente: las de los sin identificar. */
const CONSECUTIVO_DESCONOCIDO = 90_000;

const ORDENANTES_DESCONOCIDOS: readonly string[] = [
  "JUAN CARLOS MENDEZ RUIZ",
  "SERVICIOS INTEGRALES DEL BAJIO SA DE CV",
  "MARIA FERNANDA OCHOA LARA",
  "COMERCIALIZADORA RIVAS",
];

const REFERENCIAS_DESCONOCIDAS: readonly string[] = [
  "PAGO",
  "ANTICIPO",
  "TRANSFERENCIA",
  "LIQUIDACION",
];

/** Atraso con que se creó cada liga de demostración. */
const ATRASO_LIGA = { activa: [1, 3], vencida: 12, cancelada: 4 } as const;

interface DatosPagos {
  clabes: ClabeDeCliente[];
  depositos: DepositoBancario[];
  ligas: LigaDePago[];
}

type DepositoSinId = Omit<DepositoBancario, "id">;

function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

function momento(fecha: FechaISO, hora: string): MomentoISO {
  return `${fecha}T${hora}`;
}

function hora(horas: number, minutos: number): string {
  return `${String(horas).padStart(2, "0")}:${String(minutos).padStart(2, "0")}:00`;
}

function mayorFecha(a: FechaISO, b: FechaISO): FechaISO {
  return a > b ? a : b;
}

/** Como lo escribe el banco: mayúsculas y sin acentos. */
function ordenanteDe(cliente: Cliente): string {
  return normalizarBusqueda(cliente.nombre).toUpperCase();
}

function claveRastreo(prng: Prng, fecha: FechaISO): string {
  return `STP${fecha.replace(/-/g, "")}${prng.entero(10_000_000, 99_999_999)}`;
}

function construir(hoy: FechaISO): DatosPagos {
  const prng = crearPrng(SEMILLA_PAGOS);
  const cuentas = semillaCuentasPorCobrar(hoy);
  const pagos = semillaPagos(hoy);
  const bancos = semillaCuentasBancarias(hoy);
  const clientes = semillaClientes(hoy);
  const conciliados = new Set(
    semillaMovimientosBancarios(hoy).flatMap((movimiento) =>
      movimiento.pagoId !== undefined && movimiento.conciliado ? [movimiento.pagoId] : [],
    ),
  );
  const cuentaPorId = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta]));
  const bancoPorId = new Map(bancos.map((banco) => [banco.id, banco]));
  const clientePorId = new Map(clientes.map((cliente) => [cliente.id, cliente]));
  const inicio = inicioDeMes(hoy);
  const fechaDelMes = (atraso: number) => mayorFecha(inicio, sumarDias(hoy, -atraso));

  /* CLABE: una por cliente y cuenta bancaria, creada al primer uso. */
  const clabes: ClabeDeCliente[] = [];
  const clabeDe = (clienteId: string, banco: CuentaBancaria, fecha: FechaISO): string => {
    const existente = clabes.find(
      (clabe) => clabe.clienteId === clienteId && clabe.cuentaBancariaId === banco.id,
    );
    if (existente) return existente.clabe;
    const alta = momento(fecha, "08:00:00");
    const nueva: ClabeDeCliente = {
      id: idDe("clb", clabes.length),
      sucursalId: banco.sucursalId,
      clienteId,
      cuentaBancariaId: banco.id,
      clabe: clabeVirtual(clabes.length + 1),
      creadoEn: alta,
      actualizadoEn: alta,
    };
    clabes.push(nueva);
    return nueva.clabe;
  };

  /* Cobros en pesos con banco y movimiento conciliado: los más recientes primero. */
  interface Cobro {
    pago: Pago;
    cuenta: CuentaPorCobrar;
    banco: CuentaBancaria;
    cliente: Cliente;
  }
  const cobros: Cobro[] = pagos
    .flatMap((pago): Cobro[] => {
      const cuenta = cuentaPorId.get(pago.cuentaId);
      const banco = bancoPorId.get(pago.cuentaBancariaId ?? "");
      const cliente = clientePorId.get(cuenta?.clienteId ?? "");
      return pago.tipo === "COBRO" &&
        cuenta?.moneda === "MXN" &&
        banco?.moneda === "MXN" &&
        cliente !== undefined &&
        conciliados.has(pago.id)
        ? [{ pago, cuenta, banco, cliente }]
        : [];
    })
    .sort(
      (a, b) =>
        b.pago.fecha.localeCompare(a.pago.fecha) || a.pago.id.localeCompare(b.pago.id),
    );
  const abiertasDe = (clienteId: string, sucursalId: string) =>
    cuentasAbiertas(cuentas, sucursalId).filter(
      (cuenta) => cuenta.clienteId === clienteId,
    );

  const pendientes: DepositoSinId[] = [];

  /* Identificado con excedente, ligado a un cobro que saldó la última cuenta del cliente. */
  const conExcedente = cobros.find(
    ({ pago, cuenta }) =>
      pago.metodo === "TRANSFERENCIA" &&
      redondearCentavos(cuenta.saldo) === 0 &&
      abiertasDe(cuenta.clienteId, cuenta.sucursalId).length === 0,
  );

  /* Aplicados por transferencia, en orden de llegada. */
  const aplicados = cobros
    .filter((cobro) => cobro.pago.metodo === "TRANSFERENCIA" && cobro !== conExcedente)
    .slice(0, DEPOSITOS_APLICADOS)
    .reverse();
  const depositosAplicados = aplicados.map(
    ({ pago, cuenta, banco, cliente }, indice): DepositoSinId => {
      const metodo: MetodoIdentificacion =
        indice % CADA_MANUAL === CADA_MANUAL - 1
          ? "MANUAL"
          : indice % CADA_REFERENCIA === 2
            ? "REFERENCIA"
            : "CLABE";
      const recibidoEn =
        metodo === "MANUAL"
          ? momento(pago.fecha, hora(9, prng.entero(5, 50)))
          : momento(pago.fecha, hora(11, 60 - prng.entero(1, 14)));
      return {
        sucursalId: banco.sucursalId,
        cuentaBancariaId: banco.id,
        ...(metodo === "CLABE" ? { clabe: clabeDe(cliente.id, banco, pago.fecha) } : {}),
        origen: "SPEI_STP",
        fechaOperacion: pago.fecha,
        recibidoEn,
        monto: pago.monto,
        ordenante: ordenanteDe(cliente),
        claveRastreo: claveRastreo(prng, pago.fecha),
        referencia: metodo === "REFERENCIA" ? `PAGO ${cuenta.folio}` : "PAGO A PROVEEDOR",
        estado: "APLICADO",
        metodoIdentificacion: metodo,
        clienteId: cliente.id,
        aplicaciones: [{ cuentaId: cuenta.id, pagoId: pago.id, monto: pago.monto }],
        excedente: 0,
        aplicadoEn: pago.creadoEn,
        ...(metodo === "MANUAL" ? { identificadoPor: pago.registradoPor } : {}),
        creadoEn: recibidoEn,
        actualizadoEn: pago.creadoEn,
      };
    },
  );

  if (conExcedente) {
    const { pago, banco, cliente } = conExcedente;
    const excedente = redondearCentavos(prng.entero(100_000, 800_000) / 100);
    const recibidoEn = momento(pago.fecha, hora(11, 60 - prng.entero(1, 14)));
    pendientes.push({
      sucursalId: banco.sucursalId,
      cuentaBancariaId: banco.id,
      clabe: clabeDe(cliente.id, banco, pago.fecha),
      origen: "SPEI_STP",
      fechaOperacion: pago.fecha,
      recibidoEn,
      monto: redondearCentavos(pago.monto + excedente),
      ordenante: ordenanteDe(cliente),
      claveRastreo: claveRastreo(prng, pago.fecha),
      referencia: "PAGO FACTURAS",
      estado: "IDENTIFICADO",
      metodoIdentificacion: "CLABE",
      clienteId: cliente.id,
      aplicaciones: [{ cuentaId: pago.cuentaId, pagoId: pago.id, monto: pago.monto }],
      excedente,
      aplicadoEn: pago.creadoEn,
      creadoEn: recibidoEn,
      actualizadoEn: pago.creadoEn,
    });
  }

  /* La liga pagada con tarjeta y su depósito. */
  const conTarjeta = cobros.find((cobro) => cobro.pago.metodo === "TARJETA");
  if (!conTarjeta) {
    throw new Error("La semilla de pagos no encontró un cobro con tarjeta conciliado.");
  }
  const altaLigaPagada = mayorFecha(
    conTarjeta.cuenta.fechaEmision,
    sumarDias(conTarjeta.pago.fecha, -2),
  );
  const ligaPagada: Omit<LigaDePago, "id" | "depositoId"> = {
    sucursalId: conTarjeta.cuenta.sucursalId,
    cuentaId: conTarjeta.cuenta.id,
    clienteId: conTarjeta.cliente.id,
    monto: conTarjeta.pago.monto,
    token: tokenDeLiga(conTarjeta.cuenta.id, momento(altaLigaPagada, "10:00:00")),
    vence: vencimientoDeLiga(altaLigaPagada),
    cancelada: false,
    enviadaEn: momento(altaLigaPagada, "10:05:00"),
    creadoEn: momento(altaLigaPagada, "10:00:00"),
    actualizadoEn: conTarjeta.pago.creadoEn,
  };
  const recibidoLiga = momento(conTarjeta.pago.fecha, hora(11, 60 - prng.entero(1, 5)));
  const depositoLiga: DepositoSinId = {
    sucursalId: conTarjeta.banco.sucursalId,
    cuentaBancariaId: conTarjeta.banco.id,
    origen: "TARJETA_LIGA",
    fechaOperacion: conTarjeta.pago.fecha,
    recibidoEn: recibidoLiga,
    monto: conTarjeta.pago.monto,
    ordenante: ordenanteDe(conTarjeta.cliente),
    claveRastreo: claveRastreo(prng, conTarjeta.pago.fecha),
    referencia: `LIGA ${ligaPagada.token}`,
    estado: "APLICADO",
    metodoIdentificacion: "LIGA",
    clienteId: conTarjeta.cliente.id,
    aplicaciones: [
      {
        cuentaId: conTarjeta.cuenta.id,
        pagoId: conTarjeta.pago.id,
        monto: conTarjeta.pago.monto,
      },
    ],
    excedente: 0,
    aplicadoEn: conTarjeta.pago.creadoEn,
    creadoEn: recibidoLiga,
    actualizadoEn: conTarjeta.pago.creadoEn,
  };

  /* Recibidos del mes: clientes con cuenta abierta en la sucursal del banco. */
  const bancoDeSucursal = (sucursalId: string) =>
    bancos.find(
      (banco) =>
        banco.activa && banco.moneda === "MXN" && banco.sucursalId === sucursalId,
    );
  const abiertas = cuentas
    .filter(
      (cuenta) =>
        cuenta.moneda === "MXN" &&
        !cuenta.cancelada &&
        redondearCentavos(cuenta.saldo) > 0 &&
        clientePorId.has(cuenta.clienteId) &&
        bancoDeSucursal(cuenta.sucursalId) !== undefined,
    )
    .sort((a, b) => a.id.localeCompare(b.id));
  const clientesUsados = new Set([conTarjeta.cliente.id]);
  const contexto = (): ContextoEmparejamiento => ({
    cuentaBancaria: { id: "", sucursalId: "", moneda: "MXN" },
    cuentasPorCobrar: cuentas,
    clabes,
    ligas: [],
    clientes,
  });

  RECIBIDOS.forEach(({ atraso, metodo }, indice) => {
    const fecha = fechaDelMes(atraso);
    const recibidoEn = momento(fecha, hora(9 + indice, prng.entero(0, 59)));
    const candidatas = abiertas.filter((cuenta) => !clientesUsados.has(cuenta.clienteId));
    for (const cuenta of prng.barajar(candidatas)) {
      const banco = bancoDeSucursal(cuenta.sucursalId);
      const cliente = clientePorId.get(cuenta.clienteId);
      if (!banco || !cliente) continue;
      const monto =
        metodo === "MONTO"
          ? cuenta.saldo
          : redondearCentavos((cuenta.saldo * prng.entero(40, 100)) / 100);
      const deposito: DepositoSinId = {
        sucursalId: banco.sucursalId,
        cuentaBancariaId: banco.id,
        ...(metodo === "CLABE" ? { clabe: clabeDe(cliente.id, banco, fecha) } : {}),
        origen: "SPEI_STP",
        fechaOperacion: fecha,
        recibidoEn,
        monto,
        ordenante: ordenanteDe(cliente),
        claveRastreo: claveRastreo(prng, fecha),
        ...(metodo === "REFERENCIA"
          ? { referencia: `FACTURA ${cuenta.folio}` }
          : metodo === "MONTO"
            ? {}
            : { referencia: "PAGO" }),
        estado: "RECIBIDO",
        aplicaciones: [],
        excedente: 0,
        creadoEn: recibidoEn,
        actualizadoEn: recibidoEn,
      };
      const resultado = emparejarDeposito(deposito, {
        ...contexto(),
        cuentaBancaria: banco,
      });
      if (
        resultado.identificado &&
        resultado.metodo === metodo &&
        resultado.excedente === 0 &&
        monto > 0
      ) {
        clientesUsados.add(cliente.id);
        pendientes.push(deposito);
        return;
      }
    }
    throw new Error(
      "La semilla de pagos no encontró a quién acreditar un depósito recibido.",
    );
  });

  /* Identificado sin cuenta abierta: todo el depósito queda como excedente. */
  const sinCuentas = clientes.find(
    (cliente) =>
      cliente.activo &&
      !clientesUsados.has(cliente.id) &&
      abiertasDe(cliente.id, bancos[0].sucursalId).length === 0,
  );
  const bancoSinCuentas = bancoDeSucursal(bancos[0].sucursalId);
  if (sinCuentas && bancoSinCuentas) {
    const fecha = fechaDelMes(1);
    const recibidoEn = momento(fecha, hora(16, prng.entero(0, 59)));
    const monto = redondearCentavos(prng.entero(500_000, 3_000_000) / 100);
    pendientes.push({
      sucursalId: bancoSinCuentas.sucursalId,
      cuentaBancariaId: bancoSinCuentas.id,
      clabe: clabeDe(sinCuentas.id, bancoSinCuentas, fecha),
      origen: "SPEI_STP",
      fechaOperacion: fecha,
      recibidoEn,
      monto,
      ordenante: ordenanteDe(sinCuentas),
      claveRastreo: claveRastreo(prng, fecha),
      referencia: "ANTICIPO",
      estado: "IDENTIFICADO",
      metodoIdentificacion: "CLABE",
      clienteId: sinCuentas.id,
      aplicaciones: [],
      excedente: monto,
      creadoEn: recibidoEn,
      actualizadoEn: recibidoEn,
    });
  }

  /* Sin identificar: CLABE que no es de nadie y ordenantes que no son clientes. */
  const enPesos = bancos.filter((banco) => banco.activa && banco.moneda === "MXN");
  ATRASOS_SIN_IDENTIFICAR.forEach((atraso, indice) => {
    const banco = enPesos[indice % enPesos.length];
    const fecha = fechaDelMes(atraso);
    const recibidoEn = momento(fecha, hora(10 + indice, prng.entero(0, 59)));
    const deposito: DepositoSinId = {
      sucursalId: banco.sucursalId,
      cuentaBancariaId: banco.id,
      clabe: clabeVirtual(CONSECUTIVO_DESCONOCIDO + indice),
      origen: "SPEI_STP",
      fechaOperacion: fecha,
      recibidoEn,
      monto: redondearCentavos(prng.entero(300_000, 6_000_000) / 100),
      ordenante: ORDENANTES_DESCONOCIDOS[indice % ORDENANTES_DESCONOCIDOS.length],
      claveRastreo: claveRastreo(prng, fecha),
      referencia: REFERENCIAS_DESCONOCIDAS[indice % REFERENCIAS_DESCONOCIDAS.length],
      estado: "SIN_IDENTIFICAR",
      aplicaciones: [],
      excedente: 0,
      creadoEn: recibidoEn,
      actualizadoEn: recibidoEn,
    };
    const resultado = emparejarDeposito(deposito, {
      ...contexto(),
      cuentaBancaria: banco,
    });
    pendientes.push({
      ...deposito,
      ...(resultado.identificado ? {} : { motivoSinIdentificar: resultado.motivo }),
    });
  });

  /* Ids por orden de llegada; la liga pagada apunta a su depósito. */
  const todos = [...depositosAplicados, depositoLiga, ...pendientes]
    .map((deposito, orden) => ({ deposito, orden }))
    .sort(
      (a, b) =>
        a.deposito.recibidoEn.localeCompare(b.deposito.recibidoEn) || a.orden - b.orden,
    );
  const idDeposito = new Map(
    todos.map(({ deposito }, indice) => [deposito, idDe("dep", indice)]),
  );
  const idLigaPagada = idDe("lig", 0);
  const depositos = todos.map(({ deposito }): DepositoBancario => ({
    ...deposito,
    ...(deposito === depositoLiga ? { ligaId: idLigaPagada } : {}),
    id: idDeposito.get(deposito) ?? "",
  }));

  /* Ligas: la pagada, dos activas, una vencida y una cancelada, sobre cuentas con saldo. */
  const ligas: LigaDePago[] = [
    { ...ligaPagada, id: idLigaPagada, depositoId: idDeposito.get(depositoLiga) },
  ];
  const paraLiga = (atraso: number, cancelada: boolean, enviada: boolean): void => {
    const cuenta = abiertas.find(
      (candidata) =>
        !clientesUsados.has(candidata.clienteId) &&
        diasEntre(candidata.fechaEmision, hoy) >= atraso,
    );
    if (!cuenta) {
      throw new Error("La semilla de pagos no encontró cuentas para las ligas de pago.");
    }
    clientesUsados.add(cuenta.clienteId);
    const alta = momento(sumarDias(hoy, -atraso), "10:00:00");
    ligas.push({
      id: idDe("lig", ligas.length),
      sucursalId: cuenta.sucursalId,
      cuentaId: cuenta.id,
      clienteId: cuenta.clienteId,
      monto: cuenta.saldo,
      token: tokenDeLiga(cuenta.id, alta),
      vence: vencimientoDeLiga(sumarDias(hoy, -atraso)),
      cancelada,
      ...(enviada ? { enviadaEn: momento(sumarDias(hoy, -atraso), "10:05:00") } : {}),
      creadoEn: alta,
      actualizadoEn: alta,
    });
  };
  paraLiga(ATRASO_LIGA.activa[0], false, true);
  paraLiga(ATRASO_LIGA.activa[1], false, false);
  paraLiga(ATRASO_LIGA.vencida, false, true);
  paraLiga(ATRASO_LIGA.cancelada, true, false);

  return { clabes, depositos, ligas };
}

/* ------------------------------------------------------------ exportaciones */

let ultima: { hoy: FechaISO; datos: DatosPagos } | undefined;

function datosDe(hoy: FechaISO): DatosPagos {
  if (ultima?.hoy !== hoy) {
    ultima = { hoy, datos: construir(hoy) };
  }
  return ultima.datos;
}

/* Cada exportación entrega copias: quien las recibe puede guardarlas sin tocar la caché. */

export function semillaClabes(hoy: FechaISO): ClabeDeCliente[] {
  return datosDe(hoy).clabes.map((fila) => ({ ...fila }));
}

export function semillaDepositos(hoy: FechaISO): DepositoBancario[] {
  return datosDe(hoy).depositos.map((fila) => ({
    ...fila,
    aplicaciones: fila.aplicaciones.map((aplicacion) => ({ ...aplicacion })),
  }));
}

export function semillaLigasDePago(hoy: FechaISO): LigaDePago[] {
  return datosDe(hoy).ligas.map((fila) => ({ ...fila }));
}
