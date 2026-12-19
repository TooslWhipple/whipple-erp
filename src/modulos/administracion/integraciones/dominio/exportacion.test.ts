import { describe, expect, it } from "vitest";

import type { Cliente, Proveedor } from "@/modulos/catalogos";
import type { CuentaContable, Poliza } from "@/modulos/contabilidad";

import {
  armarExportacion,
  errorDeConfiguracion,
  errorDePeriodo,
  estadoDeLote,
  motivoDeRechazoDePoliza,
} from "./exportacion";

const BASE = {
  creadoEn: "2026-12-07T10:00:00-06:00",
  actualizadoEn: "2026-12-07T10:00:00-06:00",
};

function cuenta(id: string, codigo: string, activa = true): CuentaContable {
  return {
    id,
    codigo,
    nombre: `Cuenta ${codigo}`,
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    rubro: "ACTIVO_CIRCULANTE",
    padreId: "cue-0",
    activa,
    ...BASE,
  };
}

const AGRUPADORA: CuentaContable = {
  ...cuenta("cue-0", "1000"),
  padreId: undefined,
};

const CUENTAS = [
  AGRUPADORA,
  cuenta("cue-1", "1102"),
  cuenta("cue-2", "4101"),
  cuenta("cue-3", "9999", false),
];

function poliza(
  folio: string,
  cargo: number,
  abono: number,
  cuentaAbono = "cue-2",
): Poliza {
  return {
    id: `pol-${folio}`,
    sucursalId: "suc-001",
    folio,
    tipo: "INGRESO",
    fecha: "2026-11-15",
    concepto: "Venta de mostrador",
    estado: "APLICADA",
    origen: "MANUAL",
    movimientos: [
      { cuentaId: "cue-1", cargo, abono: 0 },
      { cuentaId: cuentaAbono, cargo: 0, abono },
    ],
    ...BASE,
  };
}

function cliente(nombre: string, rfc: string, extra: Partial<Cliente> = {}): Cliente {
  return {
    id: `cli-${nombre}`,
    nombre,
    rfc,
    tipoPersona: "MORAL",
    diasCredito: 0,
    activo: true,
    ...extra,
    ...BASE,
  };
}

function proveedor(nombre: string, rfc: string): Proveedor {
  return {
    id: `pro-${nombre}`,
    nombre,
    rfc,
    diasCredito: 0,
    esContratista: false,
    partidasObra: [],
    activo: true,
    ...BASE,
  };
}

describe("pólizas", () => {
  it("una póliza aplicada de dos movimientos da dos filas con los encabezados de Odoo", () => {
    const resultado = armarExportacion("ODOO", {
      entidad: "POLIZAS",
      registros: [poliza("I-2026-0001", 1234.5, 1234.5)],
      cuentas: CUENTAS,
    });
    expect(resultado.encabezados).toEqual([
      "journal_id",
      "date",
      "ref",
      "account_id",
      "name",
      "debit",
      "credit",
    ]);
    expect(resultado.filas).toEqual([
      [
        "INGRESO",
        "2026-11-15",
        "I-2026-0001",
        "1102",
        "Venta de mostrador",
        "1234.50",
        "0.00",
      ],
      [
        "INGRESO",
        "2026-11-15",
        "I-2026-0001",
        "4101",
        "Venta de mostrador",
        "0.00",
        "1234.50",
      ],
    ]);
    expect(resultado.rechazados).toEqual([]);
  });

  it("una descuadrada se rechaza con el motivo de la regla de la póliza", () => {
    const descuadrada = poliza("I-2026-0002", 100, 90);
    expect(motivoDeRechazoDePoliza(descuadrada, CUENTAS)).toBe(
      "Los cargos y los abonos no suman lo mismo.",
    );
    const resultado = armarExportacion("DYNAMICS_365", {
      entidad: "POLIZAS",
      registros: [descuadrada],
      cuentas: CUENTAS,
    });
    expect(resultado.filas).toEqual([]);
    expect(resultado.rechazados).toEqual([
      { referencia: "I-2026-0002", motivo: "Los cargos y los abonos no suman lo mismo." },
    ]);
  });

  it("una con cuenta inactiva también se rechaza", () => {
    const resultado = armarExportacion("SAP_BUSINESS_ONE", {
      entidad: "POLIZAS",
      registros: [poliza("I-2026-0003", 50, 50, "cue-3")],
      cuentas: CUENTAS,
    });
    expect(resultado.filas).toEqual([]);
    expect(resultado.rechazados[0]?.motivo).toMatch(/inactiva/);
  });

  it("SAP pone el folio en JdtNum y en Ref1, y la cuenta por su código", () => {
    const resultado = armarExportacion("SAP_BUSINESS_ONE", {
      entidad: "POLIZAS",
      registros: [poliza("I-2026-0004", 10, 10)],
      cuentas: CUENTAS,
    });
    expect(resultado.encabezados[0]).toBe("JdtNum");
    expect(resultado.filas[0]).toEqual([
      "I-2026-0004",
      "2026-11-15",
      "Venta de mostrador",
      "1102",
      "10.00",
      "0.00",
      "I-2026-0004",
    ]);
  });
});

describe("clientes y proveedores", () => {
  it("un cliente con RFC inválido se rechaza y uno sin correo ni teléfono sale con celdas vacías", () => {
    const resultado = armarExportacion("DYNAMICS_365", {
      entidad: "CLIENTES",
      registros: [cliente("Ferretera", "FER010101AB1"), cliente("Mala", "INVALIDO")],
    });
    expect(resultado.encabezados).toEqual([
      "No.",
      "Name",
      "VAT Registration No.",
      "E-Mail",
      "Phone No.",
    ]);
    expect(resultado.filas).toEqual([
      ["cli-Ferretera", "Ferretera", "FER010101AB1", "", ""],
    ]);
    expect(resultado.rechazados).toEqual([
      { referencia: "Mala", motivo: "El RFC no es válido." },
    ]);
  });

  it("SAP marca C a clientes y S a proveedores y pone el id en CardCode", () => {
    const clientes = armarExportacion("SAP_BUSINESS_ONE", {
      entidad: "CLIENTES",
      registros: [
        cliente("Ferretera", "FER010101AB1", { correo: "a@b.mx", telefono: "81" }),
      ],
    });
    const proveedores = armarExportacion("SAP_BUSINESS_ONE", {
      entidad: "PROVEEDORES",
      registros: [proveedor("Aceros", "ACE010101AB1")],
    });
    expect(clientes.encabezados).toEqual([
      "CardCode",
      "CardName",
      "CardType",
      "FederalTaxID",
      "EmailAddress",
      "Phone1",
    ]);
    expect(clientes.filas[0]).toEqual([
      "cli-Ferretera",
      "Ferretera",
      "C",
      "FER010101AB1",
      "a@b.mx",
      "81",
    ]);
    expect(proveedores.filas[0]?.slice(0, 3)).toEqual(["pro-Aceros", "Aceros", "S"]);
  });

  it("Odoo trae customer_rank en clientes y supplier_rank en proveedores", () => {
    const clientes = armarExportacion("ODOO", {
      entidad: "CLIENTES",
      registros: [cliente("Ferretera", "FER010101AB1")],
    });
    const proveedores = armarExportacion("ODOO", {
      entidad: "PROVEEDORES",
      registros: [proveedor("Aceros", "ACE010101AB1")],
    });
    expect(clientes.encabezados.at(-1)).toBe("customer_rank");
    expect(proveedores.encabezados.at(-1)).toBe("supplier_rank");
    expect(clientes.filas[0]?.at(-1)).toBe("1");
  });
});

describe("estado, configuración y periodo", () => {
  it("sin registros el estado es SIN_DATOS y con rechazos CON_RECHAZOS", () => {
    expect(estadoDeLote(0, 0)).toBe("SIN_DATOS");
    expect(estadoDeLote(3, 0)).toBe("ENVIADO");
    expect(estadoDeLote(3, 1)).toBe("CON_RECHAZOS");
    expect(estadoDeLote(0, 2)).toBe("CON_RECHAZOS");
  });

  it("la configuración sin entidades o con un destino ajeno da su motivo", () => {
    expect(errorDeConfiguracion({ destino: "ODOO", entidadesActivas: [] })).toBe(
      "Marca al menos una entidad para sincronizar.",
    );
    expect(errorDeConfiguracion({ destino: "OTRO", entidadesActivas: ["POLIZAS"] })).toBe(
      "Elige el ERP al que se manda la información.",
    );
    expect(
      errorDeConfiguracion({ destino: "ODOO", entidadesActivas: ["POLIZAS"] }),
    ).toBeUndefined();
  });

  it("las pólizas exigen el mes y los clientes no", () => {
    expect(errorDePeriodo("POLIZAS", undefined)).toBe("Elige el mes de las pólizas.");
    expect(errorDePeriodo("POLIZAS", "2026-13")).toBe("Elige el mes de las pólizas.");
    expect(errorDePeriodo("POLIZAS", "2026-11")).toBeUndefined();
    expect(errorDePeriodo("CLIENTES", undefined)).toBeUndefined();
  });
});
