import { beforeEach, describe, expect, it } from "vitest";

import { repoClientes, type Cliente } from "@/modulos/catalogos";
import { conContextoDatos, USUARIO_SISTEMA } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { clabeVirtual } from "../dominio/clabe";
import { estadoDeLiga } from "../dominio/liga";
import type { CuentaPorCobrar } from "../dominio/tipos";
import {
  repoCuentasBancarias,
  repoCuentasPorCobrar,
  repoMovimientosBancarios,
  repoPagos,
} from "./repositorios";
import { repoDepositos, repoLigasDePago } from "./repositorios-pagos";
import { crearCuentaPorCobrar, registrarPago } from "./servicios";
import {
  aplicarDeposito,
  cancelarLigaDePago,
  clabeDeCliente,
  conciliarDepositos,
  crearLigaDePago,
  enviarLigaDePago,
  identificarDeposito,
  pagarLigaDeDemostracion,
  registrarDeposito,
} from "./servicios-pagos";

const HOY = "2026-12-07";

beforeEach(() => {
  prepararDatosDePrueba();
});

async function clienteNuevo(
  contacto: Partial<Pick<Cliente, "telefono" | "correo">> = { telefono: "8112345678" },
): Promise<Cliente> {
  return repoClientes.crear({
    nombre: "Ferretera La Prueba, S.A. de C.V.",
    rfc: "FPR010101AB1",
    tipoPersona: "MORAL",
    diasCredito: 30,
    activo: true,
    ...contacto,
  });
}

async function cuentaDe(
  cliente: Cliente,
  total: number,
  vence: string,
  moneda: "MXN" | "USD" = "MXN",
): Promise<CuentaPorCobrar> {
  const existentes = (await repoCuentasPorCobrar.listarTodas()).length;
  return crearCuentaPorCobrar({
    clienteId: cliente.id,
    folio: `PR-${existentes + 1}`,
    descripcion: "Venta de prueba",
    fechaEmision: "2026-11-20",
    fechaVencimiento: vence,
    subtotal: total,
    iva: 0,
    origen: "MANUAL",
    moneda,
  });
}

async function bancoEnPesos(sucursalId = "suc-001") {
  const banco = (await repoCuentasBancarias.listarTodas()).find(
    (candidato) =>
      candidato.sucursalId === sucursalId &&
      candidato.moneda === "MXN" &&
      candidato.activa,
  );
  if (!banco) throw new Error("La semilla no trae un banco en pesos en esa sucursal.");
  return banco;
}

async function saldoDe(cuentaId: string): Promise<number> {
  return (await repoCuentasPorCobrar.obtener(cuentaId))?.saldo ?? Number.NaN;
}

describe("aplicarDeposito", () => {
  it("reparte por la CLABE del cliente la más antigua primero, concilia sus movimientos y no aplica dos veces", async () => {
    const cliente = await clienteNuevo();
    const primera = await cuentaDe(cliente, 1_000, "2026-12-10");
    const segunda = await cuentaDe(cliente, 500, "2026-12-20");
    const banco = await bancoEnPesos();
    const { clabe } = await clabeDeCliente(cliente.id, banco.id);

    const recibido = await registrarDeposito({
      cuentaBancariaId: banco.id,
      monto: 1_200,
      ordenante: "FERRETERA LA PRUEBA SA DE CV",
      origen: "SPEI_STP",
      clabe,
    });
    const aplicado = await aplicarDeposito(recibido.id);

    expect(aplicado.estado).toBe("APLICADO");
    expect(aplicado.metodoIdentificacion).toBe("CLABE");
    expect(await saldoDe(primera.id)).toBe(0);
    expect(await saldoDe(segunda.id)).toBe(300);
    const pagos = (await repoPagos.listarTodas()).filter((pago) =>
      aplicado.aplicaciones.some((aplicacion) => aplicacion.pagoId === pago.id),
    );
    expect(pagos).toHaveLength(2);
    expect(pagos.every((pago) => pago.registradoPor === USUARIO_SISTEMA)).toBe(true);
    expect(pagos.every((pago) => pago.metodo === "TRANSFERENCIA")).toBe(true);
    const movimientos = await repoMovimientosBancarios.listarTodas();
    for (const pago of pagos) {
      expect(movimientos.find((m) => m.pagoId === pago.id)?.conciliado).toBe(true);
    }

    const totalPagos = (await repoPagos.listarTodas()).length;
    await aplicarDeposito(recibido.id);
    expect(await repoPagos.listarTodas()).toHaveLength(totalPagos);
  });

  it("un reintento tras un fallo a medias salta las cuentas ya aplicadas", async () => {
    const cliente = await clienteNuevo();
    const primera = await cuentaDe(cliente, 1_000, "2026-12-10");
    const segunda = await cuentaDe(cliente, 500, "2026-12-20");
    const banco = await bancoEnPesos();
    const { clabe } = await clabeDeCliente(cliente.id, banco.id);
    const recibido = await registrarDeposito({
      cuentaBancariaId: banco.id,
      monto: 1_200,
      ordenante: "FERRETERA LA PRUEBA",
      origen: "SPEI_STP",
      clabe,
    });
    // Lo que queda si la aplicación se corta tras el primer pago.
    const primerPago = await conContextoDatos({ usuarioId: USUARIO_SISTEMA }, () =>
      registrarPago({
        tipo: "COBRO",
        cuentaId: primera.id,
        monto: 1_000,
        fecha: HOY,
        metodo: "TRANSFERENCIA",
        cuentaBancariaId: banco.id,
      }),
    );
    await repoDepositos.actualizar(recibido.id, {
      clienteId: cliente.id,
      metodoIdentificacion: "CLABE",
      aplicaciones: [{ cuentaId: primera.id, pagoId: primerPago.id, monto: 1_000 }],
    });

    const aplicado = await aplicarDeposito(recibido.id);
    expect(aplicado.estado).toBe("APLICADO");
    expect(aplicado.aplicaciones.map((a) => [a.cuentaId, a.monto])).toEqual([
      [primera.id, 1_000],
      [segunda.id, 200],
    ]);
    expect(await saldoDe(primera.id)).toBe(0);
    expect(await saldoDe(segunda.id)).toBe(300);
  });

  it("un depósito mayor que la deuda queda identificado con excedente", async () => {
    const cliente = await clienteNuevo();
    await cuentaDe(cliente, 600, "2026-12-10");
    const banco = await bancoEnPesos();
    const { clabe } = await clabeDeCliente(cliente.id, banco.id);
    const recibido = await registrarDeposito({
      cuentaBancariaId: banco.id,
      monto: 1_000,
      ordenante: "FERRETERA LA PRUEBA",
      origen: "SPEI_STP",
      clabe,
    });
    const deposito = await aplicarDeposito(recibido.id);
    expect(deposito.estado).toBe("IDENTIFICADO");
    expect(deposito.excedente).toBe(400);
  });

  it("identificarDeposito aplica a mano y guarda quién lo identificó", async () => {
    const cliente = await clienteNuevo();
    const cuenta = await cuentaDe(cliente, 800, "2026-12-10");
    const banco = await bancoEnPesos();
    const recibido = await registrarDeposito({
      cuentaBancariaId: banco.id,
      monto: 800,
      ordenante: "NOMBRE QUE NO ES CLIENTE",
      origen: "SPEI_STP",
      clabe: clabeVirtual(95_000),
    });
    const sinIdentificar = await aplicarDeposito(recibido.id);
    expect(sinIdentificar.estado).toBe("SIN_IDENTIFICAR");
    expect(sinIdentificar.motivoSinIdentificar).toBeTruthy();

    const identificado = await identificarDeposito(recibido.id, cliente.id);
    expect(identificado.estado).toBe("APLICADO");
    expect(identificado.metodoIdentificacion).toBe("MANUAL");
    expect(identificado.identificadoPor).toBe("usr-001");
    expect(identificado.motivoSinIdentificar).toBeUndefined();
    expect(await saldoDe(cuenta.id)).toBe(0);
    const pago = await repoPagos.obtener(identificado.aplicaciones[0].pagoId);
    expect(pago?.metodo).toBe("TRANSFERENCIA");
  });

  it("conciliarDepositos no toca un recibido de otra sucursal", async () => {
    const bancoGuadalajara = await bancoEnPesos("suc-002");
    const deGuadalajara = await conContextoDatos({ sucursalActivaId: "suc-002" }, () =>
      registrarDeposito({
        cuentaBancariaId: bancoGuadalajara.id,
        monto: 1_500,
        ordenante: "ALGUIEN",
        origen: "SPEI_STP",
      }),
    );
    const resumen = await conciliarDepositos();
    expect(resumen.revisados).toBeGreaterThan(0);
    const despues = (await repoDepositos.listarTodas()).find(
      (deposito) => deposito.id === deGuadalajara.id,
    );
    expect(despues?.estado).toBe("RECIBIDO");
    const deMatriz = (await repoDepositos.listar()).filter(
      (deposito) => deposito.estado === "RECIBIDO",
    );
    expect(deMatriz).toHaveLength(0);
  });
});

describe("ligas de pago", () => {
  it("no se crea sobre una cuenta saldada, en dólares o con otra liga activa", async () => {
    const cliente = await clienteNuevo();
    const saldada = await cuentaDe(cliente, 300, "2026-12-10");
    await registrarPago({
      tipo: "COBRO",
      cuentaId: saldada.id,
      monto: 300,
      fecha: HOY,
      metodo: "EFECTIVO",
    });
    await expect(crearLigaDePago(saldada.id)).rejects.toThrow("ya no tiene saldo");

    const enDolares = await cuentaDe(cliente, 300, "2026-12-10", "USD");
    await expect(crearLigaDePago(enDolares.id)).rejects.toThrow("en pesos");

    const abierta = await cuentaDe(cliente, 300, "2026-12-10");
    await crearLigaDePago(abierta.id);
    await expect(crearLigaDePago(abierta.id)).rejects.toThrow("liga de pago activa");
  });

  it("«Pagar ahora» tras un abono parcial cobra el saldo y deja la liga pagada", async () => {
    const cliente = await clienteNuevo();
    const cuenta = await cuentaDe(cliente, 1_000, "2026-12-20");
    const liga = await crearLigaDePago(cuenta.id);
    expect(liga.monto).toBe(1_000);
    await registrarPago({
      tipo: "COBRO",
      cuentaId: cuenta.id,
      monto: 400,
      fecha: HOY,
      metodo: "EFECTIVO",
    });

    const deposito = await pagarLigaDeDemostracion(liga.id, "TARJETA");
    expect(deposito.monto).toBe(600);
    expect(deposito.clabe).toBeUndefined();
    expect(deposito.metodoIdentificacion).toBe("LIGA");
    expect(deposito.estado).toBe("APLICADO");
    expect(await saldoDe(cuenta.id)).toBe(0);
    const pagada = await repoLigasDePago.obtener(liga.id);
    expect(pagada && estadoDeLiga(pagada, HOY, 0)).toBe("PAGADA");
    const pago = await repoPagos.obtener(deposito.aplicaciones[0].pagoId);
    expect(pago?.metodo).toBe("TARJETA");
    await expect(pagarLigaDeDemostracion(liga.id, "TRANSFERENCIA")).rejects.toThrow();
  });

  it("por transferencia usa la CLABE del cliente y la liga manda", async () => {
    const cliente = await clienteNuevo();
    const cuenta = await cuentaDe(cliente, 700, "2026-12-20");
    const liga = await crearLigaDePago(cuenta.id);
    const deposito = await pagarLigaDeDemostracion(liga.id, "TRANSFERENCIA");
    expect(deposito.clabe).toMatch(/^646180/);
    expect(deposito.ligaId).toBe(liga.id);
    expect(deposito.metodoIdentificacion).toBe("LIGA");
  });

  it("enviar a un cliente sin teléfono ni correo deja el mensaje fallido", async () => {
    const cliente = await clienteNuevo({});
    const cuenta = await cuentaDe(cliente, 500, "2026-12-20");
    const liga = await crearLigaDePago(cuenta.id);
    const mensaje = await enviarLigaDePago(liga.id);
    expect(mensaje.estado).toBe("FALLIDO");
    expect((await repoLigasDePago.obtener(liga.id))?.enviadaEn).toBeUndefined();
  });

  it("enviar por WhatsApp marca la liga como enviada; sin teléfono va por correo", async () => {
    const conTelefono = await clienteNuevo();
    const liga = await crearLigaDePago(
      (await cuentaDe(conTelefono, 500, "2026-12-20")).id,
    );
    const whatsapp = await enviarLigaDePago(liga.id);
    expect(whatsapp.canal).toBe("WHATSAPP");
    expect(whatsapp.estado).toBe("ENVIADO");
    expect(whatsapp.cuerpo).toContain(liga.token);
    expect((await repoLigasDePago.obtener(liga.id))?.enviadaEn).toBeDefined();

    const conCorreo = await clienteNuevo({ correo: "pagos@laprueba.mx" });
    const otra = await crearLigaDePago((await cuentaDe(conCorreo, 500, "2026-12-20")).id);
    const correo = await enviarLigaDePago(otra.id);
    expect(correo.canal).toBe("CORREO");
    expect(correo.estado).toBe("ENVIADO");
  });

  it("cancelar solo una liga activa", async () => {
    const cliente = await clienteNuevo();
    const cuenta = await cuentaDe(cliente, 500, "2026-12-20");
    const liga = await crearLigaDePago(cuenta.id);
    const cancelada = await cancelarLigaDePago(liga.id);
    expect(cancelada.cancelada).toBe(true);
    await expect(cancelarLigaDePago(liga.id)).rejects.toThrow("activa");
  });
});
