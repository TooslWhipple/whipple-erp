import { describe, expect, it } from "vitest";

import type { Categoria } from "@/modulos/catalogos";
import type { CuentaPorCobrar, CuentaPorPagar, Pago } from "@/modulos/finanzas";

import { esMesGenerable, polizasPorGenerar } from "./automaticas";
import { CUENTAS_DE_SISTEMA, type CuentaDeSistema } from "./cuentas";
import { indicadoresFinancieros } from "./indicadores";
import { estaCuadrada } from "./polizas";
import type { CuentaContable, Poliza } from "./tipos";

const MOMENTO = "2026-12-01T10:00:00-06:00";
const MES = "2026-12";

/** Catálogo mínimo: una agrupadora y las cuentas de sistema, con id = su clave. */
const CUENTAS: CuentaContable[] = [
  {
    id: "grupo",
    codigo: "1",
    nombre: "Grupo",
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    rubro: "ACTIVO_CIRCULANTE",
    activa: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  },
  ...(Object.keys(CUENTAS_DE_SISTEMA) as CuentaDeSistema[]).map(
    (clave): CuentaContable => ({
      id: clave,
      codigo: CUENTAS_DE_SISTEMA[clave],
      nombre: clave,
      tipo: "ACTIVO",
      naturaleza: "DEUDORA",
      rubro: "ACTIVO_CIRCULANTE",
      padreId: "grupo",
      activa: true,
      creadoEn: MOMENTO,
      actualizadoEn: MOMENTO,
    }),
  ),
];

const BASE_CUENTA = {
  sucursalId: "suc-001",
  descripcion: "Prueba",
  fechaEmision: "2026-12-03",
  subtotal: 1000,
  iva: 160,
  total: 1160,
  pagado: 0,
  saldo: 1160,
  moneda: "MXN" as const,
  cancelada: false,
  origen: "MANUAL" as const,
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

function porCobrar(id: string, cambios: Partial<CuentaPorCobrar> = {}): CuentaPorCobrar {
  return { ...BASE_CUENTA, id, folio: id, clienteId: "cli-1", ...cambios };
}

function porPagar(id: string, cambios: Partial<CuentaPorPagar> = {}): CuentaPorPagar {
  return { ...BASE_CUENTA, id, folio: id, proveedorId: "prov-1", ...cambios };
}

function pago(
  id: string,
  tipo: Pago["tipo"],
  cuentaId: string,
  monto: number,
  cambios: Partial<Pago> = {},
): Pago {
  return {
    id,
    sucursalId: "suc-001",
    tipo,
    cuentaId,
    monto,
    fecha: "2026-12-05",
    metodo: "TRANSFERENCIA",
    cuentaBancariaId: "cb-1",
    registradoPor: "usr-003",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...cambios,
  };
}

function polizaDe(
  origenTipo: Poliza["origenTipo"],
  origenId: string,
  estado: Poliza["estado"],
  origen: Poliza["origen"] = "AUTOMATICA",
  fecha = "2026-12-03",
): Poliza {
  return {
    id: `pol-${origenId}`,
    sucursalId: "suc-001",
    folio: "D-2026-0001",
    tipo: "DIARIO",
    fecha,
    concepto: "x",
    estado,
    origen,
    origenTipo,
    origenId,
    movimientos: [],
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

const generar = (
  datos: Partial<{
    cxc: CuentaPorCobrar[];
    cxp: CuentaPorPagar[];
    pagos: Pago[];
    categorias: Categoria[];
    polizas: Poliza[];
  }>,
) =>
  polizasPorGenerar(
    datos.cxc ?? [],
    datos.cxp ?? [],
    datos.pagos ?? [],
    datos.categorias ?? [],
    CUENTAS,
    datos.polizas ?? [],
    MES,
  );

describe("polizasPorGenerar", () => {
  it("una cuenta por pagar de materiales carga a costo de materiales e IVA y abona a proveedores", () => {
    const { polizas } = generar({
      cxp: [porPagar("cxp-1", { clasificacion: "MATERIALES" })],
    });
    expect(polizas).toHaveLength(1);
    expect(polizas[0]).toMatchObject({
      tipo: "DIARIO",
      origenTipo: "CXP",
      origenId: "cxp-1",
    });
    expect(polizas[0].movimientos).toEqual([
      { cuentaId: "COSTO_MATERIALES", cargo: 1000, abono: 0 },
      { cuentaId: "IVA_ACREDITABLE", cargo: 160, abono: 0 },
      { cuentaId: "PROVEEDORES", cargo: 0, abono: 1160 },
    ]);
    expect(estaCuadrada(polizas[0])).toBe(true);
  });

  it("una cuenta cancelada no genera póliza", () => {
    expect(generar({ cxc: [porCobrar("cxc-1", { cancelada: true })] }).polizas).toEqual(
      [],
    );
  });

  it("una operación con póliza vigente no genera otra, pero sí si esa póliza está cancelada", () => {
    const cxc = [porCobrar("cxc-1")];
    expect(
      generar({ cxc, polizas: [polizaDe("CXC", "cxc-1", "APLICADA")] }).polizas,
    ).toEqual([]);
    expect(
      generar({ cxc, polizas: [polizaDe("CXC", "cxc-1", "CANCELADA")] }).polizas,
    ).toHaveLength(1);
  });

  it("un cobro y un pago generan pólizas cuadradas contra bancos", () => {
    const { polizas } = generar({
      cxc: [porCobrar("cxc-1", { fechaEmision: "2026-11-02" })],
      cxp: [porPagar("cxp-1", { fechaEmision: "2026-10-02" })],
      pagos: [pago("pag-1", "COBRO", "cxc-1", 500), pago("pag-2", "PAGO", "cxp-1", 300)],
    });
    expect(polizas.map((poliza) => [poliza.tipo, poliza.origenTipo])).toEqual([
      ["INGRESO", "COBRO"],
      ["EGRESO", "PAGO"],
    ]);
    expect(polizas[0].movimientos).toEqual([
      { cuentaId: "BANCOS", cargo: 500, abono: 0 },
      { cuentaId: "CLIENTES", cargo: 0, abono: 500 },
    ]);
    expect(polizas[1].movimientos).toEqual([
      { cuentaId: "PROVEEDORES", cargo: 300, abono: 0 },
      { cuentaId: "BANCOS", cargo: 0, abono: 300 },
    ]);
    expect(polizas.every(estaCuadrada)).toBe(true);
  });

  it("un cobro y un pago sin cuenta bancaria van contra caja", () => {
    const efectivo = { metodo: "EFECTIVO" as const, cuentaBancariaId: undefined };
    const { polizas } = generar({
      cxc: [porCobrar("cxc-1", { fechaEmision: "2026-11-02" })],
      cxp: [porPagar("cxp-1", { fechaEmision: "2026-10-02" })],
      pagos: [
        pago("pag-1", "COBRO", "cxc-1", 500, efectivo),
        pago("pag-2", "PAGO", "cxp-1", 300, efectivo),
      ],
    });
    expect(polizas[0].movimientos).toEqual([
      { cuentaId: "CAJA", cargo: 500, abono: 0 },
      { cuentaId: "CLIENTES", cargo: 0, abono: 500 },
    ]);
    expect(polizas[1].movimientos).toEqual([
      { cuentaId: "PROVEEDORES", cargo: 300, abono: 0 },
      { cuentaId: "CAJA", cargo: 0, abono: 300 },
    ]);
  });

  it("una cuenta por cobrar con IVA cero genera dos movimientos", () => {
    const { polizas } = generar({
      cxc: [porCobrar("cxc-1", { iva: 0, total: 1000, saldo: 1000 })],
    });
    expect(polizas[0].movimientos).toEqual([
      { cuentaId: "CLIENTES", cargo: 1000, abono: 0 },
      { cuentaId: "VENTAS", cargo: 0, abono: 1000 },
    ]);
  });

  it("sin clasificación toma la de la categoría y, sin categoría, carga a gastos generales", () => {
    const categoria: Categoria = {
      id: "cat-1",
      nombre: "Mano de obra",
      tipo: "EGRESO",
      clasificacion: "MANO_DE_OBRA",
      activa: true,
      creadoEn: MOMENTO,
      actualizadoEn: MOMENTO,
    };
    const { polizas } = generar({
      cxp: [porPagar("cxp-1", { categoriaId: "cat-1" }), porPagar("cxp-2")],
      categorias: [categoria],
    });
    expect(polizas[0].movimientos[0].cuentaId).toBe("COSTO_MANO_DE_OBRA");
    expect(polizas[1].movimientos[0].cuentaId).toBe("GASTOS_GENERALES");
  });

  it("una operación en dólares no genera póliza y se cuenta como fuera", () => {
    const usd = porCobrar("cxc-usd", { moneda: "USD" });
    const resultado = generar({
      cxc: [usd],
      pagos: [pago("pag-1", "COBRO", "cxc-usd", 100)],
    });
    expect(resultado.polizas).toEqual([]);
    expect(resultado.fueraPorMoneda).toBe(2);
  });

  it("solo toma las operaciones del mes", () => {
    expect(
      generar({ cxc: [porCobrar("cxc-1", { fechaEmision: "2026-11-30" })] }).polizas,
    ).toEqual([]);
  });
});

describe("esMesGenerable", () => {
  const sembradas = [polizaDe(undefined, "s", "APLICADA", "SEMILLA", "2026-11-28")];

  it("rechaza un mes sembrado y uno posterior al mes en curso", () => {
    expect(esMesGenerable("2026-11", sembradas, "2026-12-07")).toBe(false);
    expect(esMesGenerable("2027-01", sembradas, "2026-12-07")).toBe(false);
  });

  it("con semilla acepta el mes siguiente al último sembrado", () => {
    expect(esMesGenerable("2026-12", sembradas, "2026-12-07")).toBe(true);
  });

  it("en blanco acepta cualquier mes hasta el actual", () => {
    expect(esMesGenerable("2025-03", [], "2026-12-07")).toBe(true);
    expect(esMesGenerable("2026-12", [], "2026-12-07")).toBe(true);
    expect(esMesGenerable("2027-01", [], "2026-12-07")).toBe(false);
  });
});

describe("indicadoresFinancieros sin datos", () => {
  it("con todo en cero devuelve solo números finitos y cero", () => {
    const ceros = {
      ingresos: 0,
      costos: 0,
      gastos: 0,
      utilidad: 0,
      productosFinancieros: 0,
      gastosFinancieros: 0,
    };
    const indicadores = indicadoresFinancieros(ceros, ceros, {
      activoCirculante: 0,
      activoNoCirculante: 0,
      pasivoCortoPlazo: 0,
      pasivoLargoPlazo: 0,
      capital: 0,
      bancos: 0,
      clientes: 0,
      inventario: 0,
      anticiposProveedores: 0,
      pagosAnticipados: 0,
    });
    for (const valor of Object.values(indicadores)) {
      expect(Number.isFinite(valor)).toBe(true);
      expect(valor).toBe(0);
    }
  });
});
