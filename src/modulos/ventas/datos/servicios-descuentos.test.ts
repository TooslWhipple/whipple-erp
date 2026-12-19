import { beforeEach, describe, expect, it } from "vitest";

import { repoAutorizaciones, resolverPaso } from "@/nucleo/autorizaciones";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { autorizacionDeDescuento } from "../dominio/descuentos";
import { GERENTE_COMERCIAL, VENDEDOR_MATRIZ } from "./demo";
import { repoPedidos } from "./repositorios";
import { repoSolicitudesDeDescuento } from "./repositorios-aprobaciones";
import { cancelarPedido } from "./servicios";
import {
  aplicarDescuentoAutorizado,
  invalidarSolicitudDeDescuento,
  solicitarDescuento,
} from "./servicios-descuentos";

/** Pedido abierto del vendedor en la Matriz, sin solicitud sembrada. */
const PEDIDO = "ped-0065";

/** Otro pedido abierto del vendedor en la Matriz, sin solicitud sembrada. */
async function otroPedidoPropio(): Promise<string> {
  const conSolicitud = new Set(
    (await repoSolicitudesDeDescuento.listarTodas()).map((s) => s.pedidoId),
  );
  const pedido = (await repoPedidos.listar()).find(
    (p) =>
      p.estado === "ABIERTO" &&
      p.vendedorId === VENDEDOR_MATRIZ &&
      p.id !== PEDIDO &&
      !conSolicitud.has(p.id),
  );
  if (!pedido) throw new Error("La semilla no trae otro pedido abierto del vendedor.");
  return pedido.id;
}

beforeEach(() => {
  prepararDatosDePrueba({ usuarioId: VENDEDOR_MATRIZ });
});

function pedir(pedidoId = PEDIDO) {
  return solicitarDescuento({
    pedidoId,
    partidas: [{ indice: 0, piezas: 2, porcentaje: 10 }],
    motivo: "ULTIMA_PIEZA",
  });
}

async function autorizacionDe(solicitudId: string) {
  const autorizacion = autorizacionDeDescuento(
    { id: solicitudId },
    await repoAutorizaciones.listarTodas(),
  );
  if (!autorizacion) throw new Error("La solicitud no tiene autorización.");
  return autorizacion;
}

async function autorizar(solicitudId: string): Promise<void> {
  const { id } = await autorizacionDe(solicitudId);
  await conContextoDatos({ usuarioId: GERENTE_COMERCIAL }, () =>
    resolverPaso(id, "AUTORIZAR"),
  );
}

describe("solicitar un descuento", () => {
  it("10% sobre dos piezas crea la solicitud y su autorización pendiente", async () => {
    const solicitud = await pedir();
    expect(solicitud.folio).toMatch(/^SDD-2026-\d{4}$/);
    expect(solicitud.tipoDeVenta).toBe("CREDITO");
    const autorizacion = await autorizacionDe(solicitud.id);
    expect(autorizacion).toMatchObject({
      estado: "PENDIENTE",
      importe: solicitud.monto,
      solicitadaPor: VENDEDOR_MATRIZ,
      origen: { id: solicitud.id, ruta: `/ventas/descuentos?id=${solicitud.id}` },
    });
  });

  it("una segunda sobre el mismo pedido falla", async () => {
    const primera = await pedir();
    await expect(pedir()).rejects.toThrow(primera.folio);
  });

  it("un vendedor no pide sobre el pedido abierto de otro; quien ve al equipo sí", async () => {
    const ajeno = (await repoPedidos.listar()).find(
      (p) => p.estado === "ABIERTO" && p.vendedorId !== VENDEDOR_MATRIZ,
    );
    if (!ajeno) throw new Error("La semilla no trae un pedido abierto de otro vendedor.");
    await expect(pedir(ajeno.id)).rejects.toThrow(/es de otro vendedor/);
    expect(await repoSolicitudesDeDescuento.listarTodas()).not.toContainEqual(
      expect.objectContaining({ pedidoId: ajeno.id }),
    );

    const solicitud = await conContextoDatos({ usuarioId: GERENTE_COMERCIAL }, () =>
      pedir(ajeno.id),
    );
    expect(solicitud.pedidoId).toBe(ajeno.id);
  });
});

describe("aplicar al pedido", () => {
  it("sin autorización falla; autorizada cambia el total del pedido y no se aplica dos veces", async () => {
    const solicitud = await pedir();
    await expect(aplicarDescuentoAutorizado(solicitud.id)).rejects.toThrow(/aceptada/);
    await autorizar(solicitud.id);

    const antes = await repoPedidos.obtener(PEDIDO);
    const despues = await aplicarDescuentoAutorizado(solicitud.id);
    expect(antes).toBeDefined();
    expect(despues.total).toBeLessThan(antes?.total ?? 0);
    expect(despues.descuento).toBeCloseTo((antes?.descuento ?? 0) + solicitud.monto, 2);
    await expect(aplicarDescuentoAutorizado(solicitud.id)).rejects.toThrow(
      /ya se aplicó/,
    );
  });

  it("otro usuario no aplica una aceptada ajena; quien la pidió sí", async () => {
    const solicitud = await pedir();
    await autorizar(solicitud.id);
    const antes = await repoPedidos.obtener(PEDIDO);

    await expect(
      conContextoDatos({ usuarioId: GERENTE_COMERCIAL }, () =>
        aplicarDescuentoAutorizado(solicitud.id),
      ),
    ).rejects.toThrow(/Solo quien pidió el descuento puede aplicarlo/);
    expect(await repoPedidos.obtener(PEDIDO)).toEqual(antes);
    expect((await repoSolicitudesDeDescuento.obtener(solicitud.id))?.aplicadaEn).toBe(
      undefined,
    );

    const aplicado = await aplicarDescuentoAutorizado(solicitud.id);
    expect(aplicado.total).toBeLessThan(antes?.total ?? 0);
  });

  it("con el pedido cancelado falla con su motivo", async () => {
    const pedidoId = await otroPedidoPropio();
    const solicitud = await pedir(pedidoId);
    await autorizar(solicitud.id);
    await cancelarPedido(pedidoId);
    await expect(aplicarDescuentoAutorizado(solicitud.id)).rejects.toThrow(
      /ya no está abierto/,
    );
  });
});

describe("invalidar", () => {
  it("otro usuario no puede; quien la pidió cancela la autorización", async () => {
    const solicitud = await pedir();
    await expect(
      conContextoDatos({ usuarioId: GERENTE_COMERCIAL }, () =>
        invalidarSolicitudDeDescuento(solicitud.id, "Ya no aplica"),
      ),
    ).rejects.toThrow(/Solo quien pidió/);

    const invalidada = await invalidarSolicitudDeDescuento(solicitud.id, "Ya no aplica");
    expect(invalidada.motivoDeInvalidacion).toBe("Ya no aplica");
    expect((await autorizacionDe(solicitud.id)).estado).toBe("CANCELADA");
    await expect(invalidarSolicitudDeDescuento(solicitud.id, "Otra vez")).rejects.toThrow(
      /pendiente/,
    );
  });
});
