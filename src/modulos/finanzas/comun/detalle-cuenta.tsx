"use client";

import { MoneyAmount } from "@/components/shared";
import { diasEntre } from "@/nucleo/fechas";
import { formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { ETIQUETA_ORIGEN_CUENTA, seCancelaDesdeFinanzas } from "../dominio/cuentas";
import type { CuentaBase, OrigenCuenta } from "../dominio/tipos";
import { Dato, RenglonImporte } from "./piezas";

/** Desde dónde se cancela una cuenta que nació en otro módulo (decisión 13). */
const DONDE_SE_CANCELA: Partial<Record<OrigenCuenta, string>> = {
  FACTURA_VENTA: "Se cancela desde la factura, en Ventas.",
  ORDEN_COMPRA: "Se cancela desde la orden de compra, en Compras.",
  ESTIMACION: "Se cancela desde la estimación, en Control de obra.",
  RENTA: "Una renta no se cancela aquí: se corrige en su contrato, en Inmuebles.",
};

/** "Vencida hace 12 días", "Vence hoy", "Vence en 5 días"; nada si ya no debe. */
export function textoVencimiento(cuenta: CuentaBase, hoy: FechaISO): string | undefined {
  if (cuenta.fechaVencimiento === undefined || cuenta.cancelada || cuenta.saldo <= 0) {
    return undefined;
  }
  const dias = diasEntre(hoy, cuenta.fechaVencimiento);
  if (dias < 0) return `Vencida hace ${-dias} ${dias === -1 ? "día" : "días"}`;
  if (dias === 0) return "Vence hoy";
  return `Vence en ${dias} ${dias === 1 ? "día" : "días"}`;
}

export function DatoVencimiento({ cuenta, hoy }: { cuenta: CuentaBase; hoy: FechaISO }) {
  const texto = textoVencimiento(cuenta, hoy);
  return (
    <Dato etiqueta="Vencimiento">
      {cuenta.fechaVencimiento ? (
        <span>
          {formatFecha(cuenta.fechaVencimiento)}
          {texto ? (
            <span className="ml-1.5 text-xs text-texto-secundario">· {texto}</span>
          ) : null}
        </span>
      ) : (
        "Sin vencimiento"
      )}
    </Dato>
  );
}

/** Subtotal, IVA, total, lo abonado y el saldo, cada uno con su moneda. */
export function ImportesDeCuenta({
  cuenta,
  etiquetaAbonado,
}: {
  cuenta: CuentaBase;
  /** "Cobrado" o "Pagado". */
  etiquetaAbonado: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <RenglonImporte etiqueta="Subtotal">
        <MoneyAmount valor={cuenta.subtotal} moneda={cuenta.moneda} />
      </RenglonImporte>
      <RenglonImporte etiqueta="IVA">
        <MoneyAmount valor={cuenta.iva} moneda={cuenta.moneda} />
      </RenglonImporte>
      <RenglonImporte etiqueta="Total">
        <MoneyAmount valor={cuenta.total} moneda={cuenta.moneda} />
      </RenglonImporte>
      <RenglonImporte etiqueta={etiquetaAbonado}>
        <MoneyAmount valor={cuenta.pagado} moneda={cuenta.moneda} />
      </RenglonImporte>
      <RenglonImporte etiqueta="Saldo" fuerte>
        <MoneyAmount valor={cuenta.saldo} moneda={cuenta.moneda} />
      </RenglonImporte>
    </div>
  );
}

/** Origen de la cuenta (decisión 15): manual, Buzón SAT con su UUID o el documento que la generó. */
export function OrigenDeCuenta({ cuenta }: { cuenta: CuentaBase }) {
  const dondeSeCancela = DONDE_SE_CANCELA[cuenta.origen];
  return (
    <dl>
      <Dato etiqueta="Origen">{ETIQUETA_ORIGEN_CUENTA[cuenta.origen]}</Dato>
      {cuenta.uuidFiscal ? (
        <Dato etiqueta="UUID">
          <span className="font-mono text-xs break-all">{cuenta.uuidFiscal}</span>
        </Dato>
      ) : null}
      {!seCancelaDesdeFinanzas(cuenta.origen) && dondeSeCancela ? (
        <p className="pt-1.5 text-xs text-texto-secundario">
          {dondeSeCancela} Aquí solo se editan la descripción, el vencimiento, la
          categoría y las notas.
        </p>
      ) : null}
    </dl>
  );
}
