import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  ETAPAS_DE_PEDIDO,
  pedidoAbierto,
  repoOrdenesCompra,
  repoSeguimientosDePedido,
} from "@/modulos/compras";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";

import { unEmbarque } from "../dominio/fixtures";
import { avisarAlSeguimiento } from "./seguimiento";

const HOY = "2026-12-07";

/** Una orden abierta de Guadalajara con su seguimiento aún antes de aduana. */
async function ordenAbiertaDeGuadalajara() {
  const seguimientos = await repoSeguimientosDePedido.listarTodas();
  const limite = ETAPAS_DE_PEDIDO.indexOf("ADUANA");
  const orden = (await repoOrdenesCompra.listarTodas()).find((o) => {
    const seguimiento = seguimientos.find((s) => s.ordenId === o.id);
    return (
      o.sucursalId === "suc-002" &&
      pedidoAbierto(o) &&
      seguimiento !== undefined &&
      ETAPAS_DE_PEDIDO.indexOf(seguimiento.etapa) < limite
    );
  });
  if (!orden)
    throw new Error(
      "La semilla no trae una orden abierta de Guadalajara antes de aduana.",
    );
  return orden;
}

describe("aviso al seguimiento de pedidos", () => {
  const original = storeConfiguracion.getState().solucionesActivas;
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));
  afterEach(() => storeConfiguracion.setState({ solucionesActivas: original }));

  it("con una orden abierta de otra sucursal, el aviso entra a su bitácora con etapa aduana y la fecha comprometida intacta", async () => {
    const orden = await ordenAbiertaDeGuadalajara();
    const antes = (await repoSeguimientosDePedido.listarTodas()).find(
      (s) => s.ordenId === orden.id,
    );
    const resultado = await avisarAlSeguimiento(
      unEmbarque({
        referencia: "SHP-2026-0042",
        estado: "EN_ADUANA",
        eta: "2026-12-10",
        ordenCompraId: orden.id,
      }),
    );
    expect(resultado).toEqual({ avisado: true });
    const despues = (await repoSeguimientosDePedido.listarTodas()).find(
      (s) => s.ordenId === orden.id,
    );
    expect(despues?.etapa).toBe("ADUANA");
    expect(despues?.fechaComprometida).toBe(antes?.fechaComprometida);
    const ultimo = despues?.bitacora.at(-1);
    expect(ultimo?.fuente).toBe("MANUAL");
    expect(ultimo?.etapa).toBe("ADUANA");
    expect(ultimo?.texto).toContain("SHP-2026-0042");
  });

  it("sin orden ligada no avisa y lo dice", async () => {
    const resultado = await avisarAlSeguimiento(unEmbarque({ estado: "EN_ADUANA" }));
    expect(resultado).toEqual({
      avisado: false,
      motivo: "el embarque no está ligado a una orden de compra.",
    });
  });

  it("con la orden recibida por completo no avisa y lo dice", async () => {
    const recibida = (await repoOrdenesCompra.listarTodas()).find(
      (o) => !o.cancelada && !pedidoAbierto(o),
    );
    expect(recibida).toBeDefined();
    const resultado = await avisarAlSeguimiento(
      unEmbarque({ estado: "EN_ADUANA", ordenCompraId: recibida?.id }),
    );
    expect(resultado.avisado).toBe(false);
    expect(resultado.avisado === false && resultado.motivo).toContain(
      "ya no está abierta",
    );
  });

  it("un estado que no avisa no toca el seguimiento", async () => {
    const orden = await ordenAbiertaDeGuadalajara();
    const antes = await repoSeguimientosDePedido.listarTodas();
    const resultado = await avisarAlSeguimiento(
      unEmbarque({ estado: "TERRESTRE", ordenCompraId: orden.id }),
    );
    expect(resultado.avisado).toBe(false);
    expect(await repoSeguimientosDePedido.listarTodas()).toEqual(antes);
  });

  it("con Pedidos y backorder apagada no avisa y nombra la solución", async () => {
    const orden = await ordenAbiertaDeGuadalajara();
    storeConfiguracion.setState({
      solucionesActivas: original.filter((id) => id !== "pedidos-y-backorder"),
    });
    const resultado = await avisarAlSeguimiento(
      unEmbarque({ estado: "ENTREGADO", ordenCompraId: orden.id }),
    );
    expect(resultado.avisado === false && resultado.motivo).toContain("está apagada");
  });
});
