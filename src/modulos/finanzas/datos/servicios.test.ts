import { beforeEach, describe, expect, it } from "vitest";

import { repoProveedores } from "@/modulos/catalogos";
import { repoBitacora } from "@/nucleo/auditoria/bitacora";
import { sumar } from "@/nucleo/dinero";
import { sumarDias } from "@/nucleo/fechas";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { estadoDeCuenta } from "../dominio/cuentas";
import type { CuentaPorCobrar } from "../dominio/tipos";
import {
  repoCuentasBancarias,
  repoCuentasPorCobrar,
  repoCuentasPorPagar,
  repoFacturasSat,
  repoMovimientosBancarios,
  repoPagos,
  repoSeguimientos,
} from "./repositorios";
import {
  anularPago,
  cancelarCuenta,
  cambiarConciliacion,
  crearCuentaPorCobrar,
  crearCuentaPorPagar,
  editarCuentaPorCobrar,
  editarCuentaPorPagar,
  guardarCuentaBancaria,
  registrarMovimientoManual,
  registrarPago,
  registrarSeguimiento,
} from "./servicios";

const HOY = "2026-12-07";

beforeEach(() => {
  prepararDatosDePrueba();
});

/** Una cuenta por cobrar manual, pendiente y en pesos de la sucursal activa. */
async function cuentaPendiente(): Promise<CuentaPorCobrar> {
  const cuentas = await repoCuentasPorCobrar.listar();
  const cuenta = cuentas.find(
    (c) =>
      c.origen === "MANUAL" &&
      c.moneda === "MXN" &&
      estadoDeCuenta(c, HOY) === "PENDIENTE",
  );
  if (!cuenta) throw new Error("La semilla no trae una cuenta pendiente en la matriz.");
  return cuenta;
}

async function bancoDe(sucursalId: string, moneda: "MXN" | "USD") {
  const banco = (await repoCuentasBancarias.listarTodas()).find(
    (b) => b.sucursalId === sucursalId && b.moneda === moneda,
  );
  if (!banco) throw new Error("La semilla no trae esa cuenta bancaria.");
  return banco;
}

describe("registrarPago y anularPago", () => {
  it("tras registrar el saldo baja y existe el movimiento; tras anular todo vuelve", async () => {
    const cuenta = await cuentaPendiente();
    const banco = await bancoDe("suc-001", "MXN");
    const pagosAntes = (await repoPagos.listarTodas()).length;
    const movimientosAntes = (await repoMovimientosBancarios.listarTodas()).length;

    const pago = await registrarPago({
      tipo: "COBRO",
      cuentaId: cuenta.id,
      monto: 100,
      fecha: HOY,
      metodo: "TRANSFERENCIA",
      referencia: "SPEI 1234567",
      cuentaBancariaId: banco.id,
    });

    const despues = await repoCuentasPorCobrar.obtener(cuenta.id);
    expect(despues).toMatchObject({ pagado: 100, saldo: cuenta.total - 100 });
    expect(estadoDeCuenta(despues ?? cuenta, HOY)).toBe("PARCIAL");
    const movimiento = (await repoMovimientosBancarios.listarTodas()).find(
      (m) => m.pagoId === pago.id,
    );
    expect(movimiento).toMatchObject({ tipo: "INGRESO", monto: 100, conciliado: false });
    const eventos = await repoBitacora.listarTodas();
    expect(eventos.some((e) => e.accion === "PAGO" && e.entidadId === pago.id)).toBe(
      true,
    );

    await anularPago(pago.id);
    expect(await repoCuentasPorCobrar.obtener(cuenta.id)).toMatchObject({
      pagado: cuenta.pagado,
      saldo: cuenta.saldo,
    });
    expect(await repoPagos.listarTodas()).toHaveLength(pagosAntes);
    expect(await repoMovimientosBancarios.listarTodas()).toHaveLength(movimientosAntes);
  });

  it("anular un pago con movimiento conciliado se rechaza", async () => {
    const cuenta = await cuentaPendiente();
    const banco = await bancoDe("suc-001", "MXN");
    const pago = await registrarPago({
      tipo: "COBRO",
      cuentaId: cuenta.id,
      monto: 50,
      fecha: HOY,
      metodo: "TRANSFERENCIA",
      cuentaBancariaId: banco.id,
    });
    const movimiento = (await repoMovimientosBancarios.listarTodas()).find(
      (m) => m.pagoId === pago.id,
    );
    await cambiarConciliacion(movimiento?.id ?? "", true);
    await expect(anularPago(pago.id)).rejects.toThrow(
      "Desmarca la conciliación del movimiento antes de anular el pago",
    );
  });

  it("rechaza un banco inactivo, de otra sucursal o de otra moneda", async () => {
    const cuenta = await cuentaPendiente();
    const pesosMatriz = await bancoDe("suc-001", "MXN");
    const pesosGuadalajara = await bancoDe("suc-002", "MXN");
    const dolares = await bancoDe("suc-001", "USD");
    const entrada = {
      tipo: "COBRO" as const,
      cuentaId: cuenta.id,
      monto: 10,
      fecha: HOY,
      metodo: "TRANSFERENCIA" as const,
    };

    await expect(
      registrarPago({ ...entrada, cuentaBancariaId: pesosGuadalajara.id }),
    ).rejects.toThrow("otra sucursal");
    await expect(
      registrarPago({ ...entrada, cuentaBancariaId: dolares.id }),
    ).rejects.toThrow("maneja USD");
    await repoCuentasBancarias.actualizar(pesosMatriz.id, { activa: false });
    await expect(
      registrarPago({ ...entrada, cuentaBancariaId: pesosMatriz.id }),
    ).rejects.toThrow("inactiva");
    expect((await repoCuentasPorCobrar.obtener(cuenta.id))?.pagado).toBe(cuenta.pagado);
  });

  it("rechaza un pago mayor al saldo", async () => {
    const cuenta = await cuentaPendiente();
    await expect(
      registrarPago({
        tipo: "COBRO",
        cuentaId: cuenta.id,
        monto: cuenta.saldo + 1,
        fecha: HOY,
        metodo: "EFECTIVO",
      }),
    ).rejects.toThrow("pasa del saldo");
  });
});

describe("cancelarCuenta", () => {
  it("se rechaza si la cuenta tiene pagos", async () => {
    const cuenta = await cuentaPendiente();
    await registrarPago({
      tipo: "COBRO",
      cuentaId: cuenta.id,
      monto: 10,
      fecha: HOY,
      metodo: "EFECTIVO",
    });
    await expect(cancelarCuenta("COBRAR", cuenta.id)).rejects.toThrow("tiene pagos");
  });

  it("en una cuenta del buzón devuelve su factura a NUEVA", async () => {
    const factura = (await repoFacturasSat.listarTodas()).find(
      (f) => f.estado === "NUEVA" && f.tipo === "RECIBIDA",
    );
    const proveedor = (await repoProveedores.listarTodas()).find((p) => p.activo);
    if (!factura || !proveedor) throw new Error("Faltan datos en la semilla.");
    const cuenta = await crearCuentaPorPagar({
      folio: factura.folio,
      descripcion: factura.concepto,
      fechaEmision: factura.fecha,
      subtotal: factura.subtotal,
      iva: factura.iva,
      origen: "BUZON_SAT",
      uuidFiscal: factura.uuid,
      origenId: factura.id,
      proveedorId: proveedor.id,
    });
    await repoFacturasSat.actualizar(factura.id, {
      estado: "REGISTRADA",
      cuentaId: cuenta.id,
    });

    await cancelarCuenta("PAGAR", cuenta.id);

    expect((await repoCuentasPorPagar.obtener(cuenta.id))?.cancelada).toBe(true);
    const devuelta = await repoFacturasSat.obtener(factura.id);
    expect(devuelta?.estado).toBe("NUEVA");
    expect(devuelta?.cuentaId).toBeUndefined();
  });
});

describe("edición de cuentas", () => {
  it("editar el subtotal de una cuenta con pagos conserva saldo = total − pagado", async () => {
    const cuenta = await cuentaPendiente();
    await registrarPago({
      tipo: "COBRO",
      cuentaId: cuenta.id,
      monto: 300,
      fecha: HOY,
      metodo: "EFECTIVO",
    });
    const editada = await editarCuentaPorCobrar(cuenta.id, {
      subtotal: cuenta.subtotal + 1000,
      iva: cuenta.iva + 160,
    });
    expect(editada.total).toBe(sumar([cuenta.total, 1160]));
    expect(editada.pagado).toBe(300);
    expect(editada.saldo).toBe(sumar([editada.total, -300]));
    await expect(
      editarCuentaPorCobrar(cuenta.id, { subtotal: 100, iva: 0 }),
    ).rejects.toThrow("por debajo de lo ya pagado");
    await expect(editarCuentaPorCobrar(cuenta.id, { moneda: "USD" })).rejects.toThrow(
      "ya tiene pagos",
    );
  });

  it("editar importes de una cuenta de otro origen se rechaza; su descripción sí se edita", async () => {
    const venta = (await repoCuentasPorCobrar.listar()).find(
      (c) => c.origen === "FACTURA_VENTA" && !c.cancelada,
    );
    if (!venta) throw new Error("La semilla no trae ventas en la matriz.");
    await expect(
      editarCuentaPorCobrar(venta.id, { subtotal: venta.subtotal + 1 }),
    ).rejects.toThrow("no se editan aquí");
    await expect(editarCuentaPorCobrar(venta.id, { folio: "OTRO-1" })).rejects.toThrow(
      "no se editan aquí",
    );
    const editada = await editarCuentaPorCobrar(venta.id, {
      descripcion: "Nueva descripción",
    });
    expect(editada.descripcion).toBe("Nueva descripción");

    const buzon = (await repoCuentasPorPagar.listarTodas()).find(
      (c) => c.origen === "BUZON_SAT",
    );
    if (!buzon) throw new Error("La semilla no trae cuentas del buzón.");
    prepararDatosDePrueba({ sucursalActivaId: buzon.sucursalId });
    await expect(
      editarCuentaPorPagar(buzon.id, { proveedorId: "prov-0002" }),
    ).rejects.toThrow("Buzón SAT");
  });
});

describe("alta de cuentas", () => {
  it("calcula total, saldo y vencimiento por días de crédito, y rechaza un folio repetido", async () => {
    const proveedor = (await repoProveedores.listarTodas()).find((p) => p.activo);
    if (!proveedor) throw new Error("La semilla no trae proveedores.");
    const entrada = {
      folio: "F-900",
      descripcion: "Prueba",
      fechaEmision: HOY,
      subtotal: 1000,
      iva: 160,
      origen: "MANUAL" as const,
      proveedorId: proveedor.id,
    };
    const cuenta = await crearCuentaPorPagar(entrada);
    expect(cuenta).toMatchObject({
      total: 1160,
      pagado: 0,
      saldo: 1160,
      moneda: "MXN",
      sucursalId: "suc-001",
      fechaVencimiento: sumarDias(HOY, proveedor.diasCredito),
    });
    await expect(crearCuentaPorPagar(entrada)).rejects.toThrow("folio F-900");
  });

  it("con «Todas» las sucursales no se crea", async () => {
    prepararDatosDePrueba({ sucursalActivaId: null });
    await expect(
      crearCuentaPorCobrar({
        folio: "X-1",
        descripcion: "Prueba",
        fechaEmision: HOY,
        subtotal: 100,
        iva: 16,
        origen: "MANUAL",
        clienteId: "cli-0001",
      }),
    ).rejects.toThrow("Selecciona una sucursal");
  });
});

describe("registrarSeguimiento", () => {
  it("se rechaza en una cuenta cancelada", async () => {
    const cancelada = (await repoCuentasPorCobrar.listar()).find((c) => c.cancelada);
    const vigente = await cuentaPendiente();
    const entrada = {
      tipo: "LLAMADA" as const,
      resultado: "CONTACTADO" as const,
      descripcion: "Llamada de prueba",
    };
    if (cancelada) {
      await expect(
        registrarSeguimiento({ ...entrada, cuentaId: cancelada.id }),
      ).rejects.toThrow("cancelada");
    }
    await cancelarCuenta("COBRAR", vigente.id);
    await expect(
      registrarSeguimiento({ ...entrada, cuentaId: vigente.id }),
    ).rejects.toThrow("cancelada");
    expect(
      (await repoSeguimientos.listarTodas()).some((s) => s.cuentaId === vigente.id),
    ).toBe(false);
  });
});

describe("bancos", () => {
  it("una cuenta con movimientos no cambia de moneda ni deja el saldo inicial después del primero", async () => {
    const banco = await bancoDe("suc-001", "MXN");
    const datos = {
      banco: banco.banco,
      alias: banco.alias,
      terminacion: banco.terminacion,
      moneda: banco.moneda,
      saldoInicial: banco.saldoInicial,
      fechaSaldoInicial: banco.fechaSaldoInicial,
      activa: true,
    };
    await expect(
      guardarCuentaBancaria({ ...datos, moneda: "USD" }, banco.id),
    ).rejects.toThrow("ya tiene movimientos");
    await expect(
      guardarCuentaBancaria({ ...datos, fechaSaldoInicial: HOY }, banco.id),
    ).rejects.toThrow("anterior al primer movimiento");
    expect(
      (await guardarCuentaBancaria({ ...datos, alias: "Nuevo alias" }, banco.id)).alias,
    ).toBe("Nuevo alias");
  });

  it("un movimiento manual no puede ser futuro ni anterior al saldo inicial", async () => {
    const banco = await bancoDe("suc-001", "MXN");
    const entrada = {
      cuentaBancariaId: banco.id,
      concepto: "Comisión",
      tipo: "EGRESO" as const,
      monto: 100,
    };
    await expect(
      registrarMovimientoManual({ ...entrada, fecha: sumarDias(HOY, 1) }),
    ).rejects.toThrow("futura");
    await expect(
      registrarMovimientoManual({ ...entrada, fecha: banco.fechaSaldoInicial }),
    ).rejects.toThrow("posterior al saldo inicial");
    const movimiento = await registrarMovimientoManual({ ...entrada, fecha: HOY });
    expect(movimiento).toMatchObject({
      monto: 100,
      conciliado: false,
      sucursalId: "suc-001",
    });
  });
});

describe("semilla", () => {
  it("cada cuenta cumple pagado = suma de sus pagos y saldo = total − pagado", async () => {
    const pagos = await repoPagos.listarTodas();
    const cuentas = [
      ...(await repoCuentasPorCobrar.listarTodas()).map((c) => ({ ...c, tipo: "COBRO" })),
      ...(await repoCuentasPorPagar.listarTodas()).map((c) => ({ ...c, tipo: "PAGO" })),
    ];
    for (const cuenta of cuentas) {
      const propios = pagos.filter(
        (p) => p.cuentaId === cuenta.id && p.tipo === cuenta.tipo,
      );
      expect(cuenta.pagado).toBe(sumar(propios.map((p) => p.monto)));
      expect(cuenta.saldo).toBe(sumar([cuenta.total, -cuenta.pagado]));
    }
  });
});
