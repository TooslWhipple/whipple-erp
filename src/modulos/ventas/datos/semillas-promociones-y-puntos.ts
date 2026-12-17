import { semillaClientes } from "@/modulos/catalogos";
import { FAMILIAS } from "@/modulos/inventario";
import { TASA_IVA, redondearCentavos } from "@/nucleo/dinero";
import { anioDe, finDeMes, sumarDias } from "@/nucleo/fechas";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import type { FechaISO } from "@/nucleo/tipos";

import { subtotalNeto } from "../dominio/documentos";
import { tipoDeVentaDeCliente } from "../dominio/descuentos";
import type { Promocion } from "../dominio/promociones";
import {
  claveDePuntosDeFactura,
  fechaDeCaducidad,
  movimientosDeCaducidad,
  puntosGanados,
  saldosPorLote,
  valorDeCanje,
  type MovimientoDePuntos,
  type MovimientoDePuntosNuevo,
  type ReglaDePuntos,
} from "../dominio/puntos";
import { momentoDe } from "./demo";
import { semillaFacturasVenta, semillaVentasHistoricas } from "./semillas";

/*
 * Semillas de promociones y puntos (sub-plan 13 del catálogo 88). Todas las
 * fechas salen de `hoy`. Los puntos se acumulan con la misma regla que la
 * factura (`puntosGanados` sobre el subtotal neto) y la caducidad del año
 * anterior la escribe `movimientosDeCaducidad`: una sola fuente por regla.
 */

/* ------------------------------------------------------------------ promociones */

const [
  CEMENTANTES,
  ACERO,
  MAMPOSTERIA,
  ,
  TUBERIA,
  ELECTRICO,
  PINTURAS,
  ACABADOS,
  SEGURIDAD,
] = FAMILIAS;

interface PromocionDemo extends Omit<
  Promocion,
  "inicio" | "fin" | "creadoEn" | "actualizadoEn"
> {
  /** Días desde hoy al inicio y al fin (sin fin: `undefined`). */
  inicio: number;
  fin?: number;
}

/**
 * Ocho promociones: tres vigentes, una por vencer en la semana, una
 * programada, una vencida, una de liquidación sin fin y una a crédito sin
 * descuento («promo de plazos»).
 */
const PROMOCIONES: readonly PromocionDemo[] = [
  {
    id: "prom-0001",
    nombre: "Temporada de colados",
    descuento: 10,
    tipo: "TODOS",
    origen: "CAMPANA",
    inicio: -20,
    fin: 40,
    departamentos: [CEMENTANTES],
    sucursales: [],
  },
  {
    id: "prom-0002",
    nombre: "Acero a precio de obra",
    descuento: 8,
    tipo: "CONTADO",
    origen: "CAMPANA",
    inicio: -10,
    fin: 20,
    departamentos: [ACERO],
    sucursales: ["suc-001"],
  },
  {
    id: "prom-0003",
    nombre: "Mampostería y mezcla en volumen",
    descuento: 12,
    tipo: "TODOS",
    origen: "BAJA_ROTACION",
    inicio: -30,
    fin: 30,
    departamentos: [MAMPOSTERIA, CEMENTANTES],
    sucursales: [],
  },
  {
    id: "prom-0004",
    nombre: "Cierre de temporada en pinturas",
    descuento: 15,
    tipo: "TODOS",
    origen: "CAMPANA",
    inicio: -25,
    fin: 5,
    departamentos: [PINTURAS],
    sucursales: [],
  },
  {
    id: "prom-0005",
    nombre: "Semana eléctrica",
    descuento: 7,
    tipo: "CONTADO",
    origen: "CAMPANA",
    inicio: 10,
    fin: 17,
    departamentos: [ELECTRICO],
    sucursales: [],
  },
  {
    id: "prom-0006",
    nombre: "Fin de semana de acabados",
    descuento: 20,
    tipo: "TODOS",
    origen: "CAMPANA",
    inicio: -60,
    fin: -30,
    departamentos: [ACABADOS],
    sucursales: [],
  },
  {
    id: "prom-0007",
    nombre: "Liquidación de herramienta",
    descuento: 50.04,
    tipo: "TODOS",
    origen: "LIQUIDACION",
    inicio: -15,
    departamentos: [SEGURIDAD],
    sucursales: ["suc-002"],
  },
  {
    id: "prom-0008",
    nombre: "Plazos sin intereses en tubería",
    descuento: 0,
    tipo: "CREDITO",
    origen: "CAMPANA",
    inicio: -5,
    fin: 60,
    departamentos: [TUBERIA],
    sucursales: [],
  },
];

export function semillaPromociones(hoy: FechaISO): Promocion[] {
  return PROMOCIONES.map(({ inicio, fin, ...promocion }) => {
    const creadoEn = momentoDe(sumarDias(hoy, Math.min(inicio, 0) - 1), "10:00");
    return {
      ...promocion,
      departamentos: [...promocion.departamentos],
      sucursales: [...promocion.sucursales],
      inicio: sumarDias(hoy, inicio),
      ...(fin === undefined ? {} : { fin: sumarDias(hoy, fin) }),
      creadoEn,
      actualizadoEn: creadoEn,
    };
  });
}

/* ------------------------------------------------------------------ reglas de puntos */

export const ID_REGLA_PUNTOS_CONTADO = "regla-puntos-contado";
export const ID_REGLA_PUNTOS_CREDITO = "regla-puntos-credito";

/** Contado: la captura ($50 → 1 punto, 1 punto = $1.00). Crédito: diseño propio, por validar con Allan. */
export function semillaReglasDePuntos(hoy: FechaISO): ReglaDePuntos[] {
  const creadoEn = momentoDe(sumarDias(hoy, -90), "10:00");
  return [
    {
      id: ID_REGLA_PUNTOS_CONTADO,
      tipoDeVenta: "CONTADO",
      pesosPorBloque: 50,
      puntosPorBloque: 1,
      valorDelPunto: 1,
      creadoEn,
      actualizadoEn: creadoEn,
    },
    {
      id: ID_REGLA_PUNTOS_CREDITO,
      tipoDeVenta: "CREDITO",
      pesosPorBloque: 100,
      puntosPorBloque: 1,
      valorDelPunto: 1,
      creadoEn,
      actualizadoEn: creadoEn,
    },
  ];
}

/* ------------------------------------------------------------------ movimientos de puntos */

const SEMILLA_PUNTOS = "ventas.movimientos-de-puntos";
/** Clientes con facturas que tienen puntos. */
const CLIENTES_CON_PUNTOS = 14;
/** Facturas por cliente que acumulan, las más recientes. */
const FACTURAS_POR_CLIENTE = 3;
/** Meses del año anterior que acumulan, por cliente con historial. */
const MESES_ANTERIORES = 2;

interface MovimientoSembrado extends MovimientoDePuntosNuevo {
  sucursalId: string;
}

/**
 * Unas 60 filas: lo acumulado por las facturas vigentes de 14 clientes (año
 * en curso) y por su historial del año anterior, algunos canjes de cada lote
 * y la caducidad al 31/12 del año anterior de lo que dejó saldo.
 */
export function semillaMovimientosDePuntos(hoy: FechaISO): MovimientoDePuntos[] {
  const prng = crearPrng(semillaDeTexto(SEMILLA_PUNTOS));
  const reglas = semillaReglasDePuntos(hoy);
  const clientes = new Map(semillaClientes(hoy).map((c) => [c.id, c]));
  const anioAnterior = String(anioDe(hoy) - 1);
  const facturas = semillaFacturasVenta(hoy).filter((f) => f.estado === "VIGENTE");
  const historicas = semillaVentasHistoricas(hoy).filter((h) =>
    h.mes.startsWith(anioAnterior),
  );
  const ids = [...new Set(facturas.map((f) => f.clienteId))]
    .sort()
    .slice(0, CLIENTES_CON_PUNTOS);

  const sembrados: MovimientoSembrado[] = [];
  for (const clienteId of ids) {
    const cliente = clientes.get(clienteId);
    if (!cliente) continue;
    const regla = reglas.find((r) => r.tipoDeVenta === tipoDeVentaDeCliente(cliente));
    if (!regla) continue;
    const delCliente: MovimientoSembrado[] = [];

    for (const historica of historicas
      .filter((h) => h.clienteId === clienteId)
      .slice(-MESES_ANTERIORES)) {
      const fecha = finDeMes(`${historica.mes}-01`);
      delCliente.push({
        clienteId,
        tipo: "ACUMULAR",
        puntos: puntosGanados(
          redondearCentavos(historica.facturado / (1 + TASA_IVA)),
          regla,
        ),
        anioDeLote: anioDe(fecha),
        fecha,
        referencia: `Ventas de ${historica.mes}`,
        clave: `historico:${historica.id}`,
        sucursalId: historica.sucursalId,
      });
    }

    for (const factura of facturas
      .filter((f) => f.clienteId === clienteId)
      .slice(-FACTURAS_POR_CLIENTE)) {
      delCliente.push({
        clienteId,
        tipo: "ACUMULAR",
        puntos: puntosGanados(subtotalNeto(factura), regla),
        anioDeLote: anioDe(factura.fecha),
        fecha: factura.fecha,
        referencia: `Factura ${factura.folio}`,
        clave: claveDePuntosDeFactura(factura),
        sucursalId: factura.sucursalId,
      });
    }

    // Un canje por lote en la mitad de los casos: entre la décima y la tercera parte del lote.
    for (const lote of saldosPorLote(delCliente, clienteId)) {
      if (lote.saldo <= 0 || !prng.prob(0.5)) continue;
      const ultimo = ultimoDelLote(delCliente, lote.anioDeLote);
      const puntos = Math.max(1, Math.floor((lote.saldo * prng.entero(10, 33)) / 100));
      delCliente.push({
        clienteId,
        tipo: "CANJEAR",
        puntos,
        anioDeLote: lote.anioDeLote,
        fecha: fechaDeCanje(
          sumarDias(ultimo.fecha, prng.entero(1, 10)),
          hoy,
          lote.anioDeLote,
        ),
        referencia: "Canje en mostrador",
        valorEnPesos: valorDeCanje(puntos, regla),
        sucursalId: ultimo.sucursalId,
      });
    }

    for (const caducidad of movimientosDeCaducidad(delCliente, hoy)) {
      const { sucursalId } = ultimoDelLote(delCliente, caducidad.anioDeLote);
      delCliente.push({ ...caducidad, sucursalId });
    }
    sembrados.push(...delCliente);
  }

  return conIds(
    [...sembrados].sort((a, b) => a.fecha.localeCompare(b.fecha)),
    hoy,
  );
}

/** El movimiento más reciente de un lote del cliente (todo lote sembrado tiene al menos uno). */
function ultimoDelLote(
  movimientos: readonly MovimientoSembrado[],
  anioDeLote: number,
): MovimientoSembrado {
  return movimientos
    .filter((m) => m.anioDeLote === anioDeLote)
    .reduce((a, b) => (a.fecha >= b.fecha ? a : b));
}

/** El canje cae antes del cierre de su lote y nunca después de hoy. */
function fechaDeCanje(fecha: FechaISO, hoy: FechaISO, anioDeLote: number): FechaISO {
  return [fecha, hoy, fechaDeCaducidad(anioDeLote)].sort()[0];
}

/** Ids `pts-NNNN` y fechas de registro en el orden dado. */
function conIds(
  movimientos: readonly MovimientoSembrado[],
  hoy: FechaISO,
): MovimientoDePuntos[] {
  return movimientos.map((movimiento, i) => {
    const creadoEn = momentoDe(movimiento.fecha <= hoy ? movimiento.fecha : hoy, "12:00");
    return {
      ...movimiento,
      id: `pts-${String(i + 1).padStart(4, "0")}`,
      creadoEn,
      actualizadoEn: creadoEn,
    };
  });
}
