import { describe, expect, it } from "vitest";

import type { CuentaContable, Poliza } from "@/modulos/contabilidad";
import { kpisCartera, type CuentaPorCobrar, type Pago } from "@/modulos/finanzas";
import type { MetaVendedor } from "@/modulos/ventas";
import type { IdModulo } from "@/nucleo/modulos/tipos";
import type { Usuario } from "@/nucleo/sesion/tipos";

import {
  flujoPorMes,
  hayAlgunaSeccion,
  motivoSinSecciones,
  porcentajeEjercido,
  resumenContabilidad,
  resumenFinanzas,
  resumenVentas,
  seccionesDelTablero,
  textoSemaforo,
  ultimosMeses,
} from "./agregados";

const MOMENTO = "2026-01-01T09:00:00-06:00";
const HOY = "2026-12-07";

const TODOS: readonly IdModulo[] = [
  "tablero",
  "proyectos",
  "obra",
  "finanzas",
  "ventas",
  "compras",
  "inventario",
  "contabilidad",
  "catalogos",
  "administracion",
];

const PERMISOS_DIRECTOR = [
  "finanzas.cuentas-por-cobrar.ver",
  "finanzas.cuentas-por-pagar.ver",
  "finanzas.pagos.ver",
  "proyectos.proyectos.ver",
  "obra.control.ver",
  "ventas.vendedores.ver",
  "ventas.vendedores.ver-equipo",
  "compras.ordenes.ver",
  "inventario.existencias.ver",
  "contabilidad.estados-financieros.ver",
];

function cuentaPorCobrar(id: string, parcial: Partial<CuentaPorCobrar>): CuentaPorCobrar {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    folio: `A-2026-${id}`,
    descripcion: "Venta",
    fechaEmision: "2026-11-01",
    fechaVencimiento: "2026-12-31",
    subtotal: 1000,
    iva: 160,
    total: 1160,
    pagado: 0,
    saldo: 1160,
    moneda: "MXN",
    cancelada: false,
    origen: "MANUAL",
    clienteId: "cli-1",
    ...parcial,
  };
}

function pago(id: string, parcial: Partial<Pago>): Pago {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    tipo: "COBRO",
    cuentaId: "cxc-1",
    monto: 100,
    fecha: HOY,
    metodo: "TRANSFERENCIA",
    registradoPor: "usr-003",
    ...parcial,
  };
}

function vendedor(id: string, sucursalId: string): Usuario {
  return {
    id,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    nombre: `Vendedor ${id}`,
    correo: `${id}@demo.mx`,
    cargo: "Vendedor",
    rolId: "rol-vendedor",
    sucursalId,
    activo: true,
    esVendedor: true,
  };
}

function meta(vendedorId: string, metaMensual: number): MetaVendedor {
  return {
    id: `meta-${vendedorId}`,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    vendedorId,
    anio: 2026,
    metaMensual,
  };
}

function cuentaContable(id: string, tipo: CuentaContable["tipo"]): CuentaContable {
  return {
    id,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    codigo: id,
    nombre: `Cuenta ${id}`,
    tipo,
    naturaleza: tipo === "INGRESO" ? "ACREEDORA" : "DEUDORA",
    rubro: "RESULTADOS",
    padreId: "raiz",
    activa: true,
  };
}

/** Póliza aplicada de una venta (ingreso contra bancos) y su costo. */
function poliza(id: string, fecha: string, ingreso: number, costo: number): Poliza {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    folio: `D-2026-${id}`,
    tipo: "DIARIO",
    fecha,
    concepto: "Operación del mes",
    estado: "APLICADA",
    origen: "MANUAL",
    movimientos: [
      { cuentaId: "1102", cargo: ingreso, abono: 0 },
      { cuentaId: "4101", cargo: 0, abono: ingreso },
      { cuentaId: "5101", cargo: costo, abono: 0 },
      { cuentaId: "1102", cargo: 0, abono: costo },
    ],
  };
}

describe("seccionesDelTablero", () => {
  it("con todo encendido y todos los permisos pinta las cinco secciones completas", () => {
    expect(seccionesDelTablero(TODOS, { permisos: PERMISOS_DIRECTOR })).toEqual({
      finanzas: { porPagar: true, flujo: true },
      proyectos: { obra: true, ejercido: true },
      ventas: true,
      operacion: { compras: true, inventario: true },
      contabilidad: true,
    });
  });

  it("omite la sección de un módulo apagado", () => {
    const sinProyectos = TODOS.filter((id) => id !== "proyectos" && id !== "obra");
    const secciones = seccionesDelTablero(sinProyectos, { permisos: PERMISOS_DIRECTOR });
    expect(secciones.proyectos).toBeNull();
    expect(secciones.finanzas).not.toBeNull();
  });

  it("omite la sección de una pantalla sin permiso", () => {
    const permisos = PERMISOS_DIRECTOR.filter(
      (codigo) => codigo !== "contabilidad.estados-financieros.ver",
    );
    const secciones = seccionesDelTablero(TODOS, { permisos });
    expect(secciones.contabilidad).toBe(false);
    expect(secciones.ventas).toBe(true);
  });

  it("con cuentas por cobrar pero sin pagos, Finanzas sale sin flujo", () => {
    const secciones = seccionesDelTablero(TODOS, {
      permisos: ["finanzas.cuentas-por-cobrar.ver"],
    });
    expect(secciones.finanzas).toEqual({ porPagar: false, flujo: false });
  });

  it("Operación se pinta con una sola de sus tarjetas", () => {
    const sinCompras = TODOS.filter((id) => id !== "compras");
    expect(
      seccionesDelTablero(sinCompras, { permisos: PERMISOS_DIRECTOR }).operacion,
    ).toEqual({ compras: false, inventario: true });
  });

  it("un vendedor sin ver-equipo no ve ventas y el vacío habla de permisos", () => {
    const rol = { permisos: ["ventas.vendedores.ver", "ventas.pedidos.ver"] };
    expect(hayAlgunaSeccion(seccionesDelTablero(TODOS, rol))).toBe(false);
    expect(motivoSinSecciones(rol)).toBe("permisos");
  });

  it("con Ventas activo solo por Avisos por WhatsApp no hay sección de Ventas", () => {
    const rol = { permisos: PERMISOS_DIRECTOR };
    const soloAvisos = seccionesDelTablero(TODOS, rol, ["avisos-por-whatsapp"]);
    expect(soloAvisos.ventas).toBe(false);
    const conVentas = seccionesDelTablero(TODOS, rol, [
      "avisos-por-whatsapp",
      "ventas-y-crm",
    ]);
    expect(conVentas).toEqual(seccionesDelTablero(TODOS, rol));
    expect(conVentas.ventas).toBe(true);
  });

  it("si faltan secciones por módulos apagados, el vacío habla de módulos", () => {
    const rol = { permisos: PERMISOS_DIRECTOR };
    const esenciales: IdModulo[] = ["tablero", "catalogos", "administracion"];
    expect(hayAlgunaSeccion(seccionesDelTablero(esenciales, rol))).toBe(false);
    expect(motivoSinSecciones(rol)).toBe("modulos");
  });
});

describe("finanzas del tablero", () => {
  it("el flujo del mes es cobrado menos pagado, solo en pesos", () => {
    const meses = ultimosMeses(HOY, 2);
    expect(meses).toEqual(["2026-11", "2026-12"]);
    const flujo = flujoPorMes(
      [
        { tipo: "COBRO", monto: 1000, fecha: "2026-12-02", moneda: "MXN" },
        { tipo: "COBRO", monto: 250.5, fecha: "2026-12-05", moneda: "MXN" },
        { tipo: "PAGO", monto: 400.25, fecha: "2026-12-03", moneda: "MXN" },
        { tipo: "PAGO", monto: 999, fecha: "2026-12-04", moneda: "USD" },
        { tipo: "COBRO", monto: 70, fecha: "2026-11-30", moneda: "MXN" },
      ],
      meses,
    );
    expect(flujo).toEqual([
      { mes: "2026-11", cobrado: 70, pagado: 0, neto: 70 },
      { mes: "2026-12", cobrado: 1250.5, pagado: 400.25, neto: 850.25 },
    ]);
  });

  it("el flujo del mes del resumen toma la moneda de la cuenta de cada pago", () => {
    const cobrar = [
      cuentaPorCobrar("cxc-1", {}),
      cuentaPorCobrar("cxc-usd", { moneda: "USD" }),
    ];
    const resumen = resumenFinanzas({
      cobrar,
      pagar: [],
      pagos: [
        pago("p-1", { cuentaId: "cxc-1", monto: 300 }),
        pago("p-2", { cuentaId: "cxc-usd", monto: 500 }),
      ],
      hoy: HOY,
    });
    expect(resumen.flujo).toHaveLength(6);
    expect(resumen.flujoDelMes).toEqual({
      mes: "2026-12",
      cobrado: 300,
      pagado: 0,
      neto: 300,
    });
  });

  it("el total por cobrar es el saldo de kpisCartera, sin canceladas ni cuentas en USD", () => {
    const cobrar = [
      cuentaPorCobrar("cxc-1", { saldo: 1160 }),
      cuentaPorCobrar("cxc-2", { saldo: 580, pagado: 580 }),
      cuentaPorCobrar("cxc-cancelada", { cancelada: true }),
      cuentaPorCobrar("cxc-usd", { moneda: "USD" }),
    ];
    const resumen = resumenFinanzas({ cobrar, pagar: [], pagos: [], hoy: HOY });
    expect(resumen.porCobrar.saldo).toBe(1740);
    expect(resumen.porCobrar.saldo).toBe(kpisCartera(cobrar, HOY).saldo);
    expect(resumen.porCobrar.fueraDeMoneda).toBe(1);
  });
});

describe("proyectos del tablero", () => {
  it("el semáforo distingue sin contratos de sin datos, como Control de obra", () => {
    expect(textoSemaforo({ semaforo: "ROJO", contratos: 2 })).toBe("Crítica");
    expect(textoSemaforo({ semaforo: null, contratos: 0 })).toBe("Sin contratos de obra");
    expect(textoSemaforo({ semaforo: null, contratos: 3 })).toBe("Sin datos aún");
  });

  it("el porcentaje ejercido es ejercido entre presupuesto, cero sin presupuesto", () => {
    expect(porcentajeEjercido(250, 1000)).toBe(0.25);
    expect(porcentajeEjercido(100, 0)).toBe(0);
    expect(porcentajeEjercido(null, 1000)).toBeNull();
  });
});

describe("ventas del tablero", () => {
  const usuarios = [
    vendedor("usr-009", "suc-001"),
    vendedor("usr-010", "suc-001"),
    vendedor("usr-012", "suc-002"),
  ];
  const metas = [
    meta("usr-009", 100_000),
    meta("usr-010", 50_000),
    meta("usr-012", 80_000),
  ];
  const base = { facturas: [], historicas: [], pedidos: [], usuarios, hoy: HOY };

  it("con una sucursal activa la meta suma solo a sus vendedores", () => {
    expect(resumenVentas({ ...base, metas, sucursalId: "suc-001" }).meta).toBe(150_000);
    expect(resumenVentas({ ...base, metas, sucursalId: "suc-002" }).meta).toBe(80_000);
    expect(resumenVentas({ ...base, metas, sucursalId: null }).meta).toBe(230_000);
  });

  it("con meta hay ritmo y sin meta no", () => {
    expect(resumenVentas({ ...base, metas, sucursalId: "suc-002" }).ritmo).toBe(-1);
    const sinMeta = resumenVentas({ ...base, metas: [], sucursalId: "suc-001" });
    expect(sinMeta.meta).toBe(0);
    expect(sinMeta.ritmo).toBeNull();
  });

  it("la serie trae los doce meses que terminan en el mes en curso", () => {
    const serie = resumenVentas({ ...base, metas, sucursalId: null }).serie;
    expect(serie).toHaveLength(12);
    expect(serie[0].mes).toBe("2026-01");
    expect(serie[11].mes).toBe("2026-12");
  });
});

describe("contabilidad del tablero", () => {
  const cuentas = [
    cuentaContable("1102", "ACTIVO"),
    cuentaContable("4101", "INGRESO"),
    cuentaContable("5101", "COSTO"),
  ];

  it("la utilidad cae al último mes con pólizas cuando el mes en curso no tiene", () => {
    const polizas = [
      poliza("1", "2026-09-15", 10_000, 6_000),
      poliza("2", "2026-10-20", 20_000, 15_000),
      { ...poliza("3", "2026-12-02", 99_000, 0), estado: "BORRADOR" as const },
    ];
    const resumen = resumenContabilidad({ polizas, cuentas, hoy: HOY });
    expect(resumen.mes).toBe("2026-10");
    expect(resumen.esMesEnCurso).toBe(false);
    expect(resumen.delMes.utilidad).toBe(5_000);
    expect(resumen.margen).toBe(0.25);
    expect(resumen.acumulado.utilidad).toBe(9_000);
  });

  it("con pólizas en el mes en curso muestra ese mes", () => {
    const polizas = [
      poliza("1", "2026-10-20", 20_000, 15_000),
      poliza("2", "2026-12-03", 8_000, 2_000),
    ];
    const resumen = resumenContabilidad({ polizas, cuentas, hoy: HOY });
    expect(resumen.mes).toBe("2026-12");
    expect(resumen.esMesEnCurso).toBe(true);
    expect(resumen.delMes.utilidad).toBe(6_000);
  });

  it("sin pólizas no hay mes y el margen es cero", () => {
    const resumen = resumenContabilidad({ polizas: [], cuentas, hoy: HOY });
    expect(resumen.mes).toBeNull();
    expect(resumen.margen).toBe(0);
  });
});
