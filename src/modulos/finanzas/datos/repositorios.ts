import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatMoneda } from "@/nucleo/formato";

import type {
  CuentaBancaria,
  CuentaPorCobrar,
  CuentaPorPagar,
  FacturaSat,
  MovimientoBancario,
  Pago,
  Seguimiento,
} from "../dominio/tipos";
import {
  semillaCuentasBancarias,
  semillaCuentasPorCobrar,
  semillaCuentasPorPagar,
  semillaFacturasSat,
  semillaMovimientosBancarios,
  semillaPagos,
  semillaSeguimientos,
} from "./semillas";

/* Todo lo de finanzas es por sucursal, salvo el buzón SAT, que es de la empresa (decisión 6). */

export const repoCuentasPorCobrar: Repositorio<CuentaPorCobrar> =
  crearRepositorio<CuentaPorCobrar>({
    coleccion: "finanzas.cuentasPorCobrar",
    etiqueta: "Cuentas por cobrar",
    prefijoId: "cxc",
    porSucursal: true,
    semilla: semillaCuentasPorCobrar,
    describir: (cuenta) => `${cuenta.folio} ${cuenta.descripcion}`,
  });

export const repoCuentasPorPagar: Repositorio<CuentaPorPagar> =
  crearRepositorio<CuentaPorPagar>({
    coleccion: "finanzas.cuentasPorPagar",
    etiqueta: "Cuentas por pagar",
    prefijoId: "cxp",
    porSucursal: true,
    semilla: semillaCuentasPorPagar,
    describir: (cuenta) => `${cuenta.folio} ${cuenta.descripcion}`,
  });

export const repoPagos: Repositorio<Pago> = crearRepositorio<Pago>({
  coleccion: "finanzas.pagos",
  etiqueta: "Pagos y cobros",
  prefijoId: "pag",
  porSucursal: true,
  semilla: semillaPagos,
  describir: (pago) =>
    `${pago.tipo === "COBRO" ? "Cobro" : "Pago"} de ${formatMoneda(pago.monto)} (${pago.fecha})`,
});

export const repoSeguimientos: Repositorio<Seguimiento> = crearRepositorio<Seguimiento>({
  coleccion: "finanzas.seguimientos",
  etiqueta: "Seguimientos de cobranza",
  prefijoId: "seg",
  porSucursal: true,
  semilla: semillaSeguimientos,
  describir: (seguimiento) => seguimiento.descripcion,
});

export const repoCuentasBancarias: Repositorio<CuentaBancaria> =
  crearRepositorio<CuentaBancaria>({
    coleccion: "finanzas.cuentasBancarias",
    etiqueta: "Cuentas bancarias",
    prefijoId: "cb",
    porSucursal: true,
    semilla: semillaCuentasBancarias,
    describir: (cuenta) => `${cuenta.banco} ${cuenta.alias} (${cuenta.terminacion})`,
  });

export const repoMovimientosBancarios: Repositorio<MovimientoBancario> =
  crearRepositorio<MovimientoBancario>({
    coleccion: "finanzas.movimientosBancarios",
    etiqueta: "Movimientos bancarios",
    prefijoId: "mov",
    porSucursal: true,
    semilla: semillaMovimientosBancarios,
    describir: (movimiento) =>
      `${movimiento.concepto} · ${formatMoneda(movimiento.monto)}`,
  });

export const repoFacturasSat: Repositorio<FacturaSat> = crearRepositorio<FacturaSat>({
  coleccion: "finanzas.facturasSat",
  etiqueta: "Buzón SAT",
  prefijoId: "fsat",
  semilla: semillaFacturasSat,
  describir: (factura) => `${factura.folio} ${factura.nombreEmisor}`,
});
