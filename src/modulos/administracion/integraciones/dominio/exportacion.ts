import type { TonoChip } from "@/components/shared";
import type { Cliente, Proveedor } from "@/modulos/catalogos";
import {
  erroresDePoliza,
  type CuentaContable,
  type MovimientoPoliza,
  type Poliza,
} from "@/modulos/contabilidad";
import type { Celda } from "@/nucleo/csv";
import { esRfcValido } from "@/nucleo/rfc";

import type {
  DestinoErp,
  EntidadSincronizable,
  EstadoDeLote,
  RechazoDeSincronizacion,
} from "./tipos";

/*
 * Reglas puras de la sincronización con un ERP externo (20c). Las columnas de
 * cada destino aproximan las plantillas de importación de su producto: diseño
 * propio, por validar con Allan (decisión 3).
 */

export const DESTINOS_ERP: readonly DestinoErp[] = [
  "DYNAMICS_365",
  "SAP_BUSINESS_ONE",
  "ODOO",
];

export const ENTIDADES_SINCRONIZABLES: readonly EntidadSincronizable[] = [
  "POLIZAS",
  "CLIENTES",
  "PROVEEDORES",
];

export const ETIQUETA_DESTINO: Record<DestinoErp, string> = {
  DYNAMICS_365: "Dynamics 365 Business Central",
  SAP_BUSINESS_ONE: "SAP Business One",
  ODOO: "Odoo",
};

export const ETIQUETA_ENTIDAD: Record<EntidadSincronizable, string> = {
  POLIZAS: "Pólizas",
  CLIENTES: "Clientes",
  PROVEEDORES: "Proveedores",
};

export const ETIQUETA_ESTADO_LOTE: Record<EstadoDeLote, string> = {
  ENVIADO: "Enviado",
  CON_RECHAZOS: "Con rechazos",
  SIN_DATOS: "Sin datos",
};

export const TONO_ESTADO_LOTE: Record<EstadoDeLote, TonoChip> = {
  ENVIADO: "verde",
  CON_RECHAZOS: "ambar",
  SIN_DATOS: "neutro",
};

/** Una columna del CSV de un destino: su encabezado y cómo sale de la fila. */
export interface ColumnaDeExportacion<F> {
  encabezado: string;
  valor: (fila: F) => Celda;
}

/** Una póliza aplicada, un renglón por movimiento, con su cuenta ya resuelta. */
export interface FilaDePoliza {
  poliza: Poliza;
  movimiento: MovimientoPoliza;
  cuenta: CuentaContable;
}

/** Lo que cliente y proveedor comparten al exportarse. */
type Tercero = Pick<Cliente, "id" | "nombre" | "rfc" | "correo" | "telefono">;

/** Importe sin separador de miles ni símbolo: «1234.50». */
function importe(valor: number): string {
  return valor.toFixed(2);
}

function columna<F>(
  encabezado: string,
  valor: (fila: F) => Celda,
): ColumnaDeExportacion<F> {
  return { encabezado, valor };
}

const correoDe = (tercero: Tercero) => tercero.correo ?? "";
const telefonoDe = (tercero: Tercero) => tercero.telefono ?? "";

/* Dynamics 365 Business Central */

const POLIZAS_DYNAMICS: readonly ColumnaDeExportacion<FilaDePoliza>[] = [
  columna("Journal Batch", (f) => f.poliza.tipo),
  columna("Posting Date", (f) => f.poliza.fecha),
  columna("Document No.", (f) => f.poliza.folio),
  columna("Account No.", (f) => f.cuenta.codigo),
  columna("Description", (f) => f.poliza.concepto),
  columna("Debit Amount", (f) => importe(f.movimiento.cargo)),
  columna("Credit Amount", (f) => importe(f.movimiento.abono)),
];

const TERCEROS_DYNAMICS: readonly ColumnaDeExportacion<Tercero>[] = [
  columna("No.", (t) => t.id),
  columna("Name", (t) => t.nombre),
  columna("VAT Registration No.", (t) => t.rfc),
  columna("E-Mail", correoDe),
  columna("Phone No.", telefonoDe),
];

/* SAP Business One: «CardType» (C o S) va entre el nombre y el RFC. */

const POLIZAS_SAP: readonly ColumnaDeExportacion<FilaDePoliza>[] = [
  columna("JdtNum", (f) => f.poliza.folio),
  columna("RefDate", (f) => f.poliza.fecha),
  columna("Memo", (f) => f.poliza.concepto),
  columna("AccountCode", (f) => f.cuenta.codigo),
  columna("Debit", (f) => importe(f.movimiento.cargo)),
  columna("Credit", (f) => importe(f.movimiento.abono)),
  columna("Ref1", (f) => f.poliza.folio),
];

const TERCEROS_SAP_ANTES: readonly ColumnaDeExportacion<Tercero>[] = [
  columna("CardCode", (t) => t.id),
  columna("CardName", (t) => t.nombre),
];

const TERCEROS_SAP_DESPUES: readonly ColumnaDeExportacion<Tercero>[] = [
  columna("FederalTaxID", (t) => t.rfc),
  columna("EmailAddress", correoDe),
  columna("Phone1", telefonoDe),
];

/* Odoo: «customer_rank» o «supplier_rank» cierra la fila según la entidad. */

const POLIZAS_ODOO: readonly ColumnaDeExportacion<FilaDePoliza>[] = [
  columna("journal_id", (f) => f.poliza.tipo),
  columna("date", (f) => f.poliza.fecha),
  columna("ref", (f) => f.poliza.folio),
  columna("account_id", (f) => f.cuenta.codigo),
  columna("name", (f) => f.poliza.concepto),
  columna("debit", (f) => importe(f.movimiento.cargo)),
  columna("credit", (f) => importe(f.movimiento.abono)),
];

const TERCEROS_ODOO: readonly ColumnaDeExportacion<Tercero>[] = [
  columna("name", (t) => t.nombre),
  columna("vat", (t) => t.rfc),
  columna("email", correoDe),
  columna("phone", telefonoDe),
];

/** Una columna con un valor fijo para toda la entidad («C», «S» o «1»). */
function fija(encabezado: string, valor: string): ColumnaDeExportacion<Tercero> {
  return columna(encabezado, () => valor);
}

/** Las columnas de cada destino y entidad: datos en una sola tabla, no una función por destino. */
export const COLUMNAS_POR_DESTINO: Record<
  DestinoErp,
  {
    polizas: readonly ColumnaDeExportacion<FilaDePoliza>[];
    clientes: readonly ColumnaDeExportacion<Cliente>[];
    proveedores: readonly ColumnaDeExportacion<Proveedor>[];
  }
> = {
  DYNAMICS_365: {
    polizas: POLIZAS_DYNAMICS,
    clientes: TERCEROS_DYNAMICS,
    proveedores: TERCEROS_DYNAMICS,
  },
  SAP_BUSINESS_ONE: {
    polizas: POLIZAS_SAP,
    clientes: [...TERCEROS_SAP_ANTES, fija("CardType", "C"), ...TERCEROS_SAP_DESPUES],
    proveedores: [...TERCEROS_SAP_ANTES, fija("CardType", "S"), ...TERCEROS_SAP_DESPUES],
  },
  ODOO: {
    polizas: POLIZAS_ODOO,
    clientes: [...TERCEROS_ODOO, fija("customer_rank", "1")],
    proveedores: [...TERCEROS_ODOO, fija("supplier_rank", "1")],
  },
};

/** El primer error de la regla de la póliza aplicada, o `undefined` si se puede exportar. */
export function motivoDeRechazoDePoliza(
  poliza: Pick<Poliza, "movimientos">,
  cuentas: readonly CuentaContable[],
): string | undefined {
  return erroresDePoliza(poliza, cuentas)[0];
}

/** Un cliente o proveedor se rechaza si su RFC no es válido. */
export function motivoDeRechazoDeTercero(
  tercero: Pick<Tercero, "rfc">,
): string | undefined {
  return esRfcValido(tercero.rfc) ? undefined : "El RFC no es válido.";
}

/** Lo que se exporta, discriminado por entidad. */
export type DatosAExportar =
  | {
      entidad: "POLIZAS";
      registros: readonly Poliza[];
      cuentas: readonly CuentaContable[];
    }
  | { entidad: "CLIENTES"; registros: readonly Cliente[] }
  | { entidad: "PROVEEDORES"; registros: readonly Proveedor[] };

export interface Exportacion {
  encabezados: string[];
  filas: Celda[][];
  rechazados: RechazoDeSincronizacion[];
}

function tabular<F>(
  columnas: readonly ColumnaDeExportacion<F>[],
  filas: readonly F[],
  rechazados: RechazoDeSincronizacion[],
): Exportacion {
  return {
    encabezados: columnas.map((c) => c.encabezado),
    filas: filas.map((fila) => columnas.map((c) => c.valor(fila))),
    rechazados,
  };
}

function terceros<T extends Tercero>(
  columnas: readonly ColumnaDeExportacion<T>[],
  registros: readonly T[],
): Exportacion {
  const aceptados: T[] = [];
  const rechazados: RechazoDeSincronizacion[] = [];
  for (const tercero of registros) {
    const motivo = motivoDeRechazoDeTercero(tercero);
    if (motivo) {
      rechazados.push({ referencia: tercero.nombre, motivo });
    } else {
      aceptados.push(tercero);
    }
  }
  return tabular(columnas, aceptados, rechazados);
}

function polizas(
  columnas: readonly ColumnaDeExportacion<FilaDePoliza>[],
  registros: readonly Poliza[],
  cuentas: readonly CuentaContable[],
): Exportacion {
  const cuentaPorId = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta]));
  const filas: FilaDePoliza[] = [];
  const rechazados: RechazoDeSincronizacion[] = [];
  for (const poliza of registros) {
    const motivo = motivoDeRechazoDePoliza(poliza, cuentas);
    if (motivo) {
      rechazados.push({ referencia: poliza.folio, motivo });
      continue;
    }
    for (const movimiento of poliza.movimientos) {
      const cuenta = cuentaPorId.get(movimiento.cuentaId);
      if (cuenta) filas.push({ poliza, movimiento, cuenta });
    }
  }
  return tabular(columnas, filas, rechazados);
}

/** Arma las filas del CSV del destino y separa lo rechazado con su motivo. */
export function armarExportacion(
  destino: DestinoErp,
  datos: DatosAExportar,
): Exportacion {
  const columnas = COLUMNAS_POR_DESTINO[destino];
  switch (datos.entidad) {
    case "POLIZAS":
      return polizas(columnas.polizas, datos.registros, datos.cuentas);
    case "CLIENTES":
      return terceros(columnas.clientes, datos.registros);
    case "PROVEEDORES":
      return terceros(columnas.proveedores, datos.registros);
  }
}

/** Sin registros, `SIN_DATOS`; con algún rechazo, `CON_RECHAZOS`; si no, `ENVIADO`. */
export function estadoDeLote(enviados: number, rechazados: number): EstadoDeLote {
  if (enviados === 0 && rechazados === 0) return "SIN_DATOS";
  return rechazados > 0 ? "CON_RECHAZOS" : "ENVIADO";
}

/** La configuración exige un destino válido y al menos una entidad. */
export function errorDeConfiguracion(entrada: {
  destino: string;
  entidadesActivas: readonly string[];
}): string | undefined {
  if (!DESTINOS_ERP.some((destino) => destino === entrada.destino)) {
    return "Elige el ERP al que se manda la información.";
  }
  if (entrada.entidadesActivas.length === 0) {
    return "Marca al menos una entidad para sincronizar.";
  }
  return undefined;
}

const PATRON_PERIODO = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Las pólizas se mandan por mes: exigen un periodo «AAAA-MM». */
export function errorDePeriodo(
  entidad: EntidadSincronizable,
  periodo: string | undefined,
): string | undefined {
  if (entidad !== "POLIZAS") return undefined;
  return periodo !== undefined && PATRON_PERIODO.test(periodo)
    ? undefined
    : "Elige el mes de las pólizas.";
}
