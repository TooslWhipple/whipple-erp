import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { repoClientes, type Cliente } from "@/modulos/catalogos";
import {
  TIPO_EXCEPCION_DE_CREDITO,
  crearCuentaPorCobrar,
  registrarPago,
  repoCuentasPorCobrar,
  repoLineasDeCredito,
} from "@/modulos/finanzas";
import {
  autorizacionVigente,
  repoAutorizaciones,
  resolverPaso,
} from "@/nucleo/autorizaciones";
import { TASA_IVA } from "@/nucleo/dinero";
import {
  conContextoDatos,
  configurarContextoDatos,
  contextoDatos,
} from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { siguienteFolio } from "@/nucleo/folios";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";

import { totalesDeDocumento } from "../dominio/documentos";
import type { PartidaVenta, Pedido } from "../dominio/tipos";
import {
  repoCotizaciones,
  repoCotizacionesSolicitud,
  repoFacturasVenta,
  repoMetas,
  repoPedidos,
  repoProspectos,
  repoSolicitudes,
} from "./repositorios";
import { repoAvisos } from "./repositorios-comercial";
import {
  MENSAJE_COTIZACION_SIN_CLIENTE,
  MENSAJE_SUCURSAL_DEL_PEDIDO,
  aceptarCotizacion,
  cancelarFactura,
  cancelarPedido,
  cotizarSolicitud,
  crearPedido,
  crearPedidoDeCotizacion,
  emitirFactura,
  enviarCotizacion,
  fijarMeta,
  ganarProspecto,
  guardarCotizacion,
  simularSolicitudes,
} from "./servicios";

const HOY = "2026-12-07";

beforeEach(() => {
  prepararDatosDePrueba();
});

const PARTIDA_CON_DESCUENTO: PartidaVenta = {
  descripcion: "Block de concreto 15 × 20 × 40",
  cantidad: 120,
  unidad: "PZA",
  precioUnitario: 18.75,
  descuento: 7.5,
};

async function clienteDeLaMatriz(): Promise<string> {
  const clientes = await repoClientes.listar();
  const cliente = clientes.find((c) => c.activo && c.vendedorId === "usr-010");
  if (!cliente) throw new Error("La semilla no trae un cliente de usr-010.");
  return cliente.id;
}

async function pedidoNuevo(cambios: Partial<Pedido> = {}): Promise<Pedido> {
  const pedido = await crearPedido({
    clienteId: await clienteDeLaMatriz(),
    vendedorId: "usr-010",
    fecha: HOY,
    partidas: [PARTIDA_CON_DESCUENTO],
    tasaIva: TASA_IVA,
  });
  return Object.keys(cambios).length > 0
    ? repoPedidos.actualizar(pedido.id, cambios)
    : pedido;
}

/** Folios que usa la serie A en facturas y cuentas por cobrar de todo el ERP. */
async function foliosSerieA(): Promise<string[]> {
  return [
    ...(await repoFacturasVenta.listarTodas()).map((f) => f.folio),
    ...(await repoCuentasPorCobrar.listarTodas()).map((c) => c.folio),
  ];
}

describe("emitirFactura", () => {
  it("con una partida con descuento crea la factura y su cuenta por cobrar, y factura el pedido", async () => {
    const pedido = await pedidoNuevo();
    const { factura, cuenta } = await emitirFactura(pedido.id);
    const totales = totalesDeDocumento([PARTIDA_CON_DESCUENTO], TASA_IVA);
    expect(totales.descuento).toBeGreaterThan(0);
    expect(factura.total).toBe(totales.total);
    expect(factura.estado).toBe("VIGENTE");
    expect(cuenta.origen).toBe("FACTURA_VENTA");
    expect(cuenta.origenId).toBe(factura.id);
    expect(cuenta.folio).toBe(factura.folio);
    expect(cuenta.total).toBe(factura.total);
    expect(cuenta.subtotal).toBe(totales.subtotal - totales.descuento);
    expect(cuenta.sucursalId).toBe(pedido.sucursalId);
    expect((await repoPedidos.obtener(pedido.id))?.estado).toBe("FACTURADO");
  });

  it("si crearCuentaPorCobrar falla no queda factura y el pedido sigue abierto", async () => {
    const pedido = await pedidoNuevo({ clienteId: "cli-9999" });
    const antes = (await repoFacturasVenta.listarTodas()).length;
    await expect(emitirFactura(pedido.id)).rejects.toThrow("No se encontró el cliente.");
    expect(await repoFacturasVenta.listarTodas()).toHaveLength(antes);
    expect((await repoPedidos.obtener(pedido.id))?.estado).toBe("ABIERTO");
  });

  it("dos emisiones seguidas dan folios consecutivos y ids sin choque", async () => {
    const esperado = siguienteFolio("A", await foliosSerieA(), 2026);
    const primera = await emitirFactura((await pedidoNuevo()).id);
    const segunda = await emitirFactura((await pedidoNuevo()).id);
    expect(primera.factura.folio).toBe(esperado);
    expect(segunda.factura.folio).toBe(siguienteFolio("A", [esperado], 2026));
    const ids = (await repoFacturasVenta.listarTodas()).map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("una cuenta manual con el siguiente folio no bloquea la emisión", async () => {
    const ocupado = siguienteFolio("A", await foliosSerieA(), 2026);
    await crearCuentaPorCobrar({
      clienteId: await clienteDeLaMatriz(),
      folio: ocupado,
      descripcion: "Cuenta capturada a mano",
      fechaEmision: HOY,
      subtotal: 1_000,
      iva: 160,
      origen: "MANUAL",
    });
    const { factura } = await emitirFactura((await pedidoNuevo()).id);
    expect(factura.folio).toBe(siguienteFolio("A", [ocupado], 2026));
  });

  it("con otra sucursal activa se rechaza", async () => {
    const pedido = await pedidoNuevo();
    cambiarSucursalActiva("suc-002");
    await expect(emitirFactura(pedido.id)).rejects.toThrow();
    cambiarSucursalActiva(null);
    await expect(emitirFactura(pedido.id)).rejects.toThrow(MENSAJE_SUCURSAL_DEL_PEDIDO);
  });
});

describe("cancelarFactura", () => {
  it("cancela la cuenta y reabre el pedido", async () => {
    const pedido = await pedidoNuevo();
    const { factura, cuenta } = await emitirFactura(pedido.id);
    await cancelarFactura(factura.id);
    expect((await repoFacturasVenta.obtener(factura.id))?.estado).toBe("CANCELADA");
    expect((await repoCuentasPorCobrar.obtener(cuenta.id))?.cancelada).toBe(true);
    expect((await repoPedidos.obtener(pedido.id))?.estado).toBe("ABIERTO");
  });

  it("se rechaza si la cuenta tiene cobros", async () => {
    const { factura, cuenta } = await emitirFactura((await pedidoNuevo()).id);
    await registrarPago({
      tipo: "COBRO",
      cuentaId: cuenta.id,
      monto: 100,
      fecha: HOY,
      metodo: "TRANSFERENCIA",
    });
    await expect(cancelarFactura(factura.id)).rejects.toThrow("tiene pagos registrados");
    expect((await repoFacturasVenta.obtener(factura.id))?.estado).toBe("VIGENTE");
  });
});

describe("semilla enlazada con finanzas", () => {
  it("hay exactamente una factura por cada cuenta FACTURA_VENTA, con el mismo total e id igual al origenId", async () => {
    const cuentas = (await repoCuentasPorCobrar.listarTodas()).filter(
      (c) => c.origen === "FACTURA_VENTA",
    );
    const facturas = await repoFacturasVenta.listarTodas();
    expect(facturas).toHaveLength(cuentas.length);
    for (const cuenta of cuentas) {
      const deLaCuenta = facturas.filter((f) => f.id === cuenta.origenId);
      expect(deLaCuenta).toHaveLength(1);
      expect(deLaCuenta[0].total).toBe(cuenta.total);
    }
  });
});

describe("cotizaciones a pedido", () => {
  async function cotizacionAceptada(conCliente: boolean) {
    const prospecto = (await repoProspectos.listar())[0];
    const borrador = await guardarCotizacion({
      ...(conCliente
        ? { clienteId: await clienteDeLaMatriz() }
        : { prospectoId: prospecto.id }),
      vendedorId: "usr-010",
      fecha: HOY,
      vigencia: "2026-12-22",
      partidas: [PARTIDA_CON_DESCUENTO],
      tasaIva: TASA_IVA,
    });
    expect(borrador.folio).toMatch(/^COT-2026-\d{4}$/);
    await enviarCotizacion(borrador.id);
    return aceptarCotizacion(borrador.id);
  }

  it("crea el pedido con la cotización y no da un segundo", async () => {
    const cotizacion = await cotizacionAceptada(true);
    const pedido = await crearPedidoDeCotizacion(cotizacion.id);
    expect(pedido.cotizacionId).toBe(cotizacion.id);
    expect(pedido.total).toBe(cotizacion.total);
    await expect(crearPedidoDeCotizacion(cotizacion.id)).rejects.toThrow(
      "ya tiene un pedido",
    );
  });

  it("rechaza una cotización sin cliente", async () => {
    const cotizacion = await cotizacionAceptada(false);
    await expect(crearPedidoDeCotizacion(cotizacion.id)).rejects.toThrow(
      MENSAJE_COTIZACION_SIN_CLIENTE,
    );
  });

  it("una cotización vencida no se acepta", async () => {
    const vencida = (await repoCotizaciones.listar()).find(
      (c) => c.estado === "ENVIADA" && c.vigencia < HOY,
    );
    if (!vencida) throw new Error("La semilla no trae una enviada vencida en la matriz.");
    await expect(aceptarCotizacion(vencida.id)).rejects.toThrow("venció");
  });
});

describe("metas", () => {
  it("fijarMeta rechaza una meta menor o igual a 0", async () => {
    await expect(
      fijarMeta({ vendedorId: "usr-010", anio: 2026, metaMensual: 0 }),
    ).rejects.toThrow("mayor que cero");
    await expect(
      fijarMeta({ vendedorId: "usr-010", anio: 2026, metaMensual: -10 }),
    ).rejects.toThrow();
  });

  it("actualiza la meta existente en lugar de duplicarla", async () => {
    const antes = (await repoMetas.listarTodas()).length;
    const meta = await fijarMeta({
      vendedorId: "usr-010",
      anio: 2026,
      metaMensual: 999_000,
    });
    expect(meta.metaMensual).toBe(999_000);
    expect(await repoMetas.listarTodas()).toHaveLength(antes);
  });
});

describe("prospectos", () => {
  it("ganar con RFC crea el cliente con el vendedor del prospecto", async () => {
    const prospecto = (await repoProspectos.listar()).find(
      (p) => p.etapa === "NEGOCIACION",
    );
    if (!prospecto) throw new Error("La semilla no trae un prospecto en negociación.");
    const { cliente, prospecto: ganado } = await ganarProspecto(prospecto.id, {
      crearCliente: { rfc: "xyz-010101-ab1" },
    });
    expect(cliente?.rfc).toBe("XYZ010101AB1");
    expect(cliente?.tipoPersona).toBe("MORAL");
    expect(cliente?.vendedorId).toBe(prospecto.vendedorId);
    expect(ganado.etapa).toBe("GANADO");
    expect(ganado.clienteId).toBe(cliente?.id);
  });
});

describe("solicitudes", () => {
  const ENTRADA_LINEA = {
    marca: "SKF",
    modelo: "6205-2RS",
    proveedor: "Rodamientos",
    tiempoEntrega: "1 semana",
    costoUnitario: 100,
    impuestoImportacion: 0,
    impuestoProducto: 0,
    costoEnvio: 0,
  };

  it("rechaza una solicitud vencida o ya cotizada y cotiza una vigente", async () => {
    const solicitudes = await repoSolicitudes.listar();
    const cotizadas = new Set(
      (await repoCotizacionesSolicitud.listarTodas()).map((c) => c.solicitudId),
    );
    const entradaDe = (id: string) => {
      const solicitud = solicitudes.find((s) => s.id === id);
      return {
        solicitudId: id,
        moneda: "MXN" as const,
        tipoCambio: 1,
        margen: 0.25,
        tasaIva: TASA_IVA,
        lineas: (solicitud?.partidas ?? []).map((p) => ({
          ...ENTRADA_LINEA,
          numeroPartida: p.numero,
        })),
      };
    };
    const vencida = solicitudes.find((s) => s.vigencia < HOY && !cotizadas.has(s.id));
    const cotizada = solicitudes.find((s) => cotizadas.has(s.id));
    const vigente = solicitudes.find((s) => s.vigencia >= HOY && !cotizadas.has(s.id));
    if (!vencida || !cotizada || !vigente)
      throw new Error("Faltan solicitudes en la semilla.");
    await expect(cotizarSolicitud(entradaDe(vencida.id))).rejects.toThrow("venció");
    await expect(cotizarSolicitud(entradaDe(cotizada.id))).rejects.toThrow(
      "ya se cotizó",
    );
    const nueva = await cotizarSolicitud(entradaDe(vigente.id));
    expect(nueva.lineas).toHaveLength(vigente.partidas.length);
    await expect(cotizarSolicitud({ ...entradaDe(vigente.id) })).rejects.toThrow(
      "ya se cotizó",
    );
  });

  it("simular crea tres solicitudes vigentes en la sucursal activa", async () => {
    const creadas = await simularSolicitudes();
    expect(creadas).toHaveLength(3);
    expect(creadas.every((s) => s.sucursalId === "suc-001" && s.vigencia > HOY)).toBe(
      true,
    );
    expect(creadas.some((s) => s.partidas.some((p) => p.urgente))).toBe(true);
    expect(new Set((await repoSolicitudes.listarTodas()).map((s) => s.folio)).size).toBe(
      23,
    );
  });
});

/** Cambia la sucursal activa sin perder los datos del almacén de la prueba. */
function cambiarSucursalActiva(sucursalActivaId: string | null): void {
  const contexto = { ...contextoDatos(), sucursalActivaId };
  configurarContextoDatos(() => contexto);
}

describe("candado de crédito", () => {
  const solucionesOriginales = storeConfiguracion.getState().solucionesActivas;
  const conCredito = () =>
    storeConfiguracion.setState({
      solucionesActivas: [
        ...solucionesOriginales.filter((id) => id !== "credito-y-estado-de-cuenta"),
        "credito-y-estado-de-cuenta",
      ],
    });
  const sinCredito = () =>
    storeConfiguracion.setState({
      solucionesActivas: solucionesOriginales.filter(
        (id) => id !== "credito-y-estado-de-cuenta",
      ),
    });
  afterEach(() =>
    storeConfiguracion.setState({ solucionesActivas: solucionesOriginales }),
  );

  /** Cliente a 30 días con 40 000 usados de una línea de 50 000. */
  async function clienteConLinea(): Promise<Cliente> {
    const cliente = await repoClientes.crear({
      nombre: "Obras del Candado",
      rfc: "OCA200101AB1",
      tipoPersona: "MORAL",
      diasCredito: 30,
      activo: true,
    });
    await crearCuentaPorCobrar({
      clienteId: cliente.id,
      folio: "CAND-1",
      descripcion: "Saldo previo",
      fechaEmision: HOY,
      subtotal: 40_000,
      iva: 0,
      origen: "MANUAL",
    });
    await repoLineasDeCredito.crear({
      clienteId: cliente.id,
      limite: 50_000,
      plazoDias: 30,
      estado: "ACTIVA",
      vigenteDesde: HOY,
    });
    return cliente;
  }

  const pedidoDe = (clienteId: string) =>
    crearPedido({
      clienteId,
      vendedorId: "usr-010",
      fecha: HOY,
      partidas: [
        {
          descripcion: "Varilla corrugada",
          cantidad: 1,
          unidad: "PZA",
          precioUnitario: 20_000,
          descuento: 0,
        },
      ],
      tasaIva: 0,
    });

  async function excepcionDe(clienteId: string) {
    const excepcion = autorizacionVigente(
      TIPO_EXCEPCION_DE_CREDITO,
      clienteId,
      await repoAutorizaciones.listarTodas(),
    );
    if (!excepcion) throw new Error("El candado debió pedir la excepción");
    return excepcion;
  }

  it("un pedido que rebasa la línea pide la excepción y no se crea; autorizada, pasa", async () => {
    conCredito();
    const cliente = await clienteConLinea();
    const antes = (await repoPedidos.listarTodas()).length;
    await expect(pedidoDe(cliente.id)).rejects.toThrow(/AUT-2026-\d{4}/);
    expect(await repoPedidos.listarTodas()).toHaveLength(antes);
    const excepcion = await excepcionDe(cliente.id);
    expect(excepcion).toMatchObject({ estado: "PENDIENTE", importe: 10_000 });
    await expect(pedidoDe(cliente.id)).rejects.toThrow("Ya hay una excepción pendiente");

    await repoAutorizaciones.actualizar(excepcion.id, {
      estado: "AUTORIZADA",
      pasos: excepcion.pasos.map((paso) => ({
        ...paso,
        decision: "AUTORIZAR" as const,
        resueltoPor: "usr-003",
        resueltoEn: `${HOY}T11:00:00`,
      })),
    });
    expect((await pedidoDe(cliente.id)).total).toBe(20_000);
  });

  it("Finanzas autoriza la excepción en la bandeja y el pedido pasa; vencida a los 8 días, no", async () => {
    conCredito();
    const cliente = await clienteConLinea();
    await expect(pedidoDe(cliente.id)).rejects.toThrow("Se pidió la autorización");
    const excepcion = await excepcionDe(cliente.id);
    await conContextoDatos({ usuarioId: "usr-003" }, () =>
      resolverPaso(excepcion.id, "AUTORIZAR"),
    );
    expect((await pedidoDe(cliente.id)).total).toBe(20_000);

    const otro = await repoClientes.crear({
      nombre: "Obras de Hace Ocho Días",
      rfc: "OHO200101AB1",
      tipoPersona: "MORAL",
      diasCredito: 30,
      activo: true,
    });
    await crearCuentaPorCobrar({
      clienteId: otro.id,
      folio: "CAND-2",
      descripcion: "Saldo previo",
      fechaEmision: HOY,
      subtotal: 40_000,
      iva: 0,
      origen: "MANUAL",
    });
    await repoLineasDeCredito.crear({
      clienteId: otro.id,
      limite: 50_000,
      plazoDias: 30,
      estado: "ACTIVA",
      vigenteDesde: HOY,
    });
    await expect(pedidoDe(otro.id)).rejects.toThrow("Se pidió la autorización");
    const vieja = await excepcionDe(otro.id);
    await conContextoDatos(
      { usuarioId: "usr-003", hoy: "2026-11-29", ahora: "2026-11-29T10:00:00" },
      () => resolverPaso(vieja.id, "AUTORIZAR"),
    );
    await expect(pedidoDe(otro.id)).rejects.toThrow("Se pidió la autorización");
  });

  it("con la solución apagada, sin línea o de contado, el pedido pasa", async () => {
    sinCredito();
    const cliente = await clienteConLinea();
    expect((await pedidoDe(cliente.id)).estado).toBe("ABIERTO");
    conCredito();
    const sinLinea = await repoClientes.crear({
      nombre: "Cliente sin línea",
      rfc: "CSL200101AB1",
      tipoPersona: "MORAL",
      diasCredito: 30,
      activo: true,
    });
    expect((await pedidoDe(sinLinea.id)).estado).toBe("ABIERTO");
    await repoClientes.actualizar(cliente.id, { diasCredito: 0 });
    expect((await pedidoDe(cliente.id)).estado).toBe("ABIERTO");
  });

  it("emitirFactura aplica el mismo candado", async () => {
    sinCredito();
    const cliente = await clienteConLinea();
    const pedido = await pedidoDe(cliente.id);
    conCredito();
    await expect(emitirFactura(pedido.id)).rejects.toThrow("rebasa la línea de crédito");
    expect((await repoPedidos.obtener(pedido.id))?.estado).toBe("ABIERTO");
  });
});

describe("avisos de pedidos", () => {
  const solucionesOriginales = storeConfiguracion.getState().solucionesActivas;
  const fijar = (avisos: boolean, ventas: boolean) =>
    storeConfiguracion.setState({
      solucionesActivas: [
        ...solucionesOriginales.filter(
          (id) => id !== "avisos-por-whatsapp" && id !== "ventas-y-crm",
        ),
        ...(avisos ? (["avisos-por-whatsapp"] as const) : []),
        ...(ventas ? (["ventas-y-crm"] as const) : []),
      ],
    });
  afterEach(() =>
    storeConfiguracion.setState({ solucionesActivas: solucionesOriginales }),
  );

  async function avisosDe(pedidoId: string) {
    return (await repoAvisos.listarTodas()).filter((a) => a.origen.id === pedidoId);
  }

  it("crear, facturar y cancelar dejan su borrador con el folio", async () => {
    fijar(true, true);
    const facturado = await pedidoNuevo();
    expect(await avisosDe(facturado.id)).toMatchObject([
      { evento: "PEDIDO_CREADO", estado: "BORRADOR", origen: { folio: facturado.folio } },
    ]);
    const { factura } = await emitirFactura(facturado.id);
    const deFactura = (await avisosDe(facturado.id)).find(
      (a) => a.evento === "PEDIDO_FACTURADO",
    );
    expect(deFactura?.cuerpo).toContain(factura.folio);
    const cancelado = await pedidoNuevo();
    await cancelarPedido(cancelado.id);
    expect((await avisosDe(cancelado.id)).map((a) => a.evento)).toEqual([
      "PEDIDO_CREADO",
      "PEDIDO_CANCELADO",
    ]);
  });

  it("con avisos-por-whatsapp o ventas-y-crm apagada no hay aviso y el pedido se guarda igual", async () => {
    for (const [avisos, ventas] of [
      [false, true],
      [true, false],
    ] as const) {
      fijar(avisos, ventas);
      const pedido = await pedidoNuevo();
      expect((await repoPedidos.obtener(pedido.id))?.estado).toBe("ABIERTO");
      await emitirFactura(pedido.id);
      expect(await avisosDe(pedido.id)).toEqual([]);
    }
  });
});
