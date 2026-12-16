import {
  cargoAProveedor,
  cargosDeProveedor,
  danosDeProveedor,
  estadoDeCargo,
  type DanoDeMercancia,
} from "@/modulos/inventario";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { mesDe } from "@/nucleo/fechas";

import type {
  EstadoDeCuentaDeProveedor,
  FilaDeCobro,
  FilaDeFactura,
  MovimientoDeCuenta,
  TipoDeMovimiento,
} from "./tipos";

/*
 * Estado de cuenta del proveedor (decisiones 6 y 13 del sub-plan 10c, lógica
 * de `getAccountStatement` de foly): sus facturas suman a su favor; los pagos
 * que le hicimos y los cargos por daño pendientes restan; un cargo ya
 * descontado aparece como renglón informativo, sin mover el saldo. El saldo
 * final es el «Total a cobrar» del inicio.
 */

export const ETIQUETA_TIPO_MOVIMIENTO: Readonly<Record<TipoDeMovimiento, string>> = {
  FACTURA: "Factura",
  CARGO_PENDIENTE: "Cargo por daño",
  PAGO: "Pago recibido",
  CARGO_DESCONTADO: "Cargo descontado",
};

/** En el mismo día, factura, cargo pendiente, pago y cargo descontado. */
const ORDEN_EN_EL_DIA: readonly TipoDeMovimiento[] = [
  "FACTURA",
  "CARGO_PENDIENTE",
  "PAGO",
  "CARGO_DESCONTADO",
];

type MovimientoSinSaldo = Omit<MovimientoDeCuenta, "saldo">;

function movimientosDeDanos(
  danos: readonly DanoDeMercancia[],
  proveedorId: string,
): MovimientoSinSaldo[] {
  return danosDeProveedor(danos, proveedorId).flatMap((dano): MovimientoSinSaldo[] => {
    const estado = estadoDeCargo(dano);
    const cargo = cargoAProveedor(dano);
    if (estado === "PENDIENTE") {
      return [
        {
          id: `cargo-${dano.id}`,
          fecha: dano.fecha,
          tipo: "CARGO_PENDIENTE",
          referencia: dano.folio,
          aFavor: 0,
          enContra: cargo,
          informativo: 0,
        },
      ];
    }
    if (estado === "DESCONTADO") {
      return [
        {
          id: `descontado-${dano.id}`,
          fecha: dano.cargoDescontadoEn ?? dano.fecha,
          tipo: "CARGO_DESCONTADO",
          referencia: dano.folio,
          aFavor: 0,
          enContra: 0,
          informativo: cargo,
        },
      ];
    }
    return [];
  });
}

/**
 * Los movimientos por fecha (y en el mismo día, en el orden de la decisión 13)
 * con su saldo corrido. Sin daños (solución apagada), no hay cargos.
 */
export function estadoDeCuentaDeProveedor(
  facturas: readonly FilaDeFactura[],
  cobros: readonly FilaDeCobro[],
  danos: readonly DanoDeMercancia[] | undefined,
  proveedorId: string,
): EstadoDeCuentaDeProveedor {
  const sinSaldo: MovimientoSinSaldo[] = [
    ...facturas.map((factura) => ({
      id: `factura-${factura.id}`,
      fecha: factura.fechaEmision,
      tipo: "FACTURA" as const,
      referencia: factura.folio,
      aFavor: factura.total,
      enContra: 0,
      informativo: 0,
    })),
    ...cobros.map((cobro) => ({
      id: `pago-${cobro.id}`,
      fecha: cobro.fecha,
      tipo: "PAGO" as const,
      referencia: cobro.folioFactura,
      aFavor: 0,
      enContra: cobro.monto,
      informativo: 0,
    })),
    ...(danos ? movimientosDeDanos(danos, proveedorId) : []),
  ].sort(
    (a, b) =>
      a.fecha.localeCompare(b.fecha) ||
      ORDEN_EN_EL_DIA.indexOf(a.tipo) - ORDEN_EN_EL_DIA.indexOf(b.tipo) ||
      a.referencia.localeCompare(b.referencia),
  );
  let saldo = 0;
  const movimientos = sinSaldo.map((movimiento) => {
    saldo = redondearCentavos(saldo + movimiento.aFavor - movimiento.enContra);
    return { ...movimiento, saldo };
  });
  const cargos = danos
    ? cargosDeProveedor(danos, proveedorId)
    : { pendiente: 0, descontado: 0 };
  const facturado = sumar(facturas.map((f) => f.total));
  const pagado = sumar(cobros.map((c) => c.monto));
  return {
    movimientos,
    facturado,
    pagado,
    cargosPendientes: cargos.pendiente,
    cargosDescontados: cargos.descontado,
    saldoFinal: sumar([facturado, -pagado, -cargos.pendiente]),
  };
}

/** Los meses (`AAAA-MM`) con algún movimiento, del más reciente al más antiguo. */
export function mesesConMovimientos(
  movimientos: readonly Pick<MovimientoDeCuenta, "fecha">[],
): string[] {
  return [...new Set(movimientos.map((m) => mesDe(m.fecha)))].sort().reverse();
}

/** Los movimientos de un mes, con el saldo corrido de toda la cuenta. */
export function movimientosDelMes<T extends Pick<MovimientoDeCuenta, "fecha">>(
  movimientos: readonly T[],
  mes: string,
): T[] {
  return movimientos.filter((m) => mesDe(m.fecha) === mes);
}
