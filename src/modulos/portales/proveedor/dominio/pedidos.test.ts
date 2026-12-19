import { describe, expect, it } from "vitest";

import { retrasoEnDias, seguimientoDe } from "@/modulos/compras";

import {
  OTRO_PROVEEDOR,
  PROVEEDOR,
  unaCuenta,
  unaOrden,
  unSeguimiento,
} from "./fixtures";
import {
  detalleDePedido,
  etapasQuePuedeAvisar,
  filaDePedido,
  pedidosDeProveedor,
} from "./pedidos";

const HOY = "2026-12-07";

/** La orden `ord-1` recibida por completo. */
const recibida = unaOrden({
  cuentaPorPagarId: "cxp-1",
  partidas: [{ ...unaOrden().partidas[0], cantidadRecibida: 10 }],
});

describe("pedidos del proveedor", () => {
  it("con órdenes de dos proveedores solo salen las suyas", () => {
    const ordenes = [
      unaOrden(),
      unaOrden({ id: "ord-2", proveedorId: OTRO_PROVEEDOR }),
      unaOrden({ id: "ord-3", fecha: "2026-12-05" }),
    ];
    expect(pedidosDeProveedor(ordenes, PROVEEDOR).map((o) => o.id)).toEqual([
      "ord-3",
      "ord-1",
    ]);
  });

  it("una orden recibida con la cuenta pagada da «Pagado» y sin cuenta «Sin factura»", () => {
    const pagada = unaCuenta({ pagado: 1160, saldo: 0 });
    expect(filaDePedido(recibida, [pagada], undefined, HOY).estadoDePago).toBe("PAGADO");
    expect(filaDePedido(recibida, [], undefined, HOY).estadoDePago).toBe("SIN_FACTURA");
    expect(
      filaDePedido(recibida, [unaCuenta({ cancelada: true })], undefined, HOY)
        .estadoDePago,
    ).toBe("SIN_FACTURA");
    expect(filaDePedido(recibida, [unaCuenta()], undefined, HOY).estadoDePago).toBe(
      "PENDIENTE",
    );
  });

  it("una orden sin seguimiento ni fecha de entrega sale «Sin fecha»", () => {
    const fila = filaDePedido(unaOrden({ fechaEntrega: undefined }), [], undefined, HOY);
    expect(fila.entrega).toEqual({ tipo: "SIN_FECHA", fecha: null });
    expect(fila.seguimiento).toBeUndefined();
  });

  it("una orden abierta sin seguimiento sale en CONFIRMADO con su fecha de entrega como comprometida; con la solución apagada, sin etapa y con entrega estimada", () => {
    const orden = unaOrden();
    const conSolucion = filaDePedido(orden, [], seguimientoDe(orden, []), HOY);
    expect(conSolucion.seguimiento?.etapa).toBe("CONFIRMADO");
    expect(conSolucion.entrega).toEqual({ tipo: "COMPROMETIDA", fecha: "2026-12-10" });

    const apagada = filaDePedido(orden, [], undefined, HOY);
    expect(apagada.seguimiento).toBeUndefined();
    expect(apagada.entrega).toEqual({ tipo: "ESTIMADA", fecha: "2026-12-10" });
  });

  it("con ETA pasada de hoy el retraso es el de retrasoEnDias", () => {
    const orden = unaOrden();
    const seguimiento = unSeguimiento({
      eta: "2026-12-15",
      fechaComprometida: "2026-12-05",
    });
    const fila = filaDePedido(orden, [], seguimiento, HOY);
    expect(fila.seguimiento?.retraso).toBe(retrasoEnDias(seguimiento, orden, HOY));
    expect(fila.seguimiento?.retraso).toBe(10);
  });

  it("un aviso ENTREGADO en una orden abierta se rotula «Entregado, por recibir»", () => {
    const fila = filaDePedido(unaOrden(), [], unSeguimiento({ etapa: "ENTREGADO" }), HOY);
    expect(fila.seguimiento?.etiqueta).toBe("Entregado, por recibir");
    expect(fila.abierto).toBe(true);
  });

  it("una orden recibida con el seguimiento guardado en EN_TRANSITO sale en ENTREGADO, como en Compras", () => {
    const fila = filaDePedido(recibida, [], unSeguimiento({ etapa: "EN_TRANSITO" }), HOY);
    expect(fila.seguimiento?.etapa).toBe("ENTREGADO");
    expect(fila.seguimiento?.etiqueta).toBe("Entregado");
    expect(fila.abierto).toBe(false);
  });

  it("piezas, total con IVA y estado de una orden recibida en parte", () => {
    const parcial = unaOrden({
      partidas: [{ ...unaOrden().partidas[0], cantidadRecibida: 4 }],
    });
    expect(filaDePedido(parcial, [], undefined, HOY)).toMatchObject({
      piezasPedidas: 10,
      piezasRecibidas: 4,
      piezasPendientes: 6,
      total: 1160,
      estado: "RECIBIDA_PARCIAL",
      abierto: true,
    });
    expect(filaDePedido(recibida, [], undefined, HOY).abierto).toBe(false);
  });

  it("una orden ajena no da detalle", () => {
    const ajena = unaOrden({ proveedorId: OTRO_PROVEEDOR });
    expect(detalleDePedido(ajena, PROVEEDOR, [], undefined, HOY)).toBeUndefined();
  });

  it("el detalle trae partidas con pendiente e importe y la bitácora sin usuarioId", () => {
    const seguimiento = unSeguimiento({
      bitacora: [
        {
          momento: "2026-12-02T09:00:00-06:00",
          fuente: "MANUAL",
          texto: "Confirmado",
          usuarioId: "usr-6",
        },
        {
          momento: "2026-12-04T09:00:00-06:00",
          fuente: "CORREO_PROVEEDOR",
          texto: "Salió de planta",
          etapa: "EN_TRANSITO",
          usuarioId: "usr-6",
        },
      ],
    });
    const detalle = detalleDePedido(unaOrden(), PROVEEDOR, [], seguimiento, HOY);
    expect(detalle?.partidas).toEqual([
      {
        id: "p1",
        descripcion: "Varilla corrugada",
        unidad: "PZA",
        cantidad: 10,
        recibida: 0,
        pendiente: 10,
        costoUnitario: 100,
        importe: 1000,
        importePendiente: 1000,
      },
    ]);
    expect(detalle?.bitacora.map((e) => e.texto)).toEqual([
      "Salió de planta",
      "Confirmado",
    ]);
    expect(detalle?.bitacora.some((e) => "usuarioId" in e)).toBe(false);
    expect(detalle?.avisable).toBe(true);
    expect(detalle?.etapasAvisables).toEqual(["ADUANA", "EN_REPARTO"]);
  });

  it("ningún campo de la fila ni del detalle es proyecto, quién emitió, notas ni sucursal", () => {
    const orden = unaOrden();
    const fila = filaDePedido(orden, [], seguimientoDe(orden, []), HOY);
    const detalle = detalleDePedido(orden, PROVEEDOR, [], seguimientoDe(orden, []), HOY);
    for (const objeto of [fila, detalle]) {
      for (const prohibido of ["proyectoId", "emitidaPor", "notas", "sucursalId"]) {
        expect(objeto, prohibido).not.toHaveProperty(prohibido);
      }
    }
  });

  it("las etapas que el proveedor puede avisar son las posteriores, nunca ENTREGADO", () => {
    expect(etapasQuePuedeAvisar("EN_TRANSITO")).toEqual(["ADUANA", "EN_REPARTO"]);
    expect(etapasQuePuedeAvisar("CONFIRMADO")).toEqual([
      "EN_PREPARACION",
      "EN_TRANSITO",
      "ADUANA",
      "EN_REPARTO",
    ]);
    expect(etapasQuePuedeAvisar("EN_REPARTO")).toEqual([]);
    expect(etapasQuePuedeAvisar("ENTREGADO")).toEqual([]);
  });

  it("un pedido recibido o sin seguimiento no es avisable", () => {
    expect(detalleDePedido(recibida, PROVEEDOR, [], unSeguimiento(), HOY)?.avisable).toBe(
      false,
    );
    expect(detalleDePedido(unaOrden(), PROVEEDOR, [], undefined, HOY)).toMatchObject({
      avisable: false,
      etapasAvisables: [],
      bitacora: [],
    });
  });
});
