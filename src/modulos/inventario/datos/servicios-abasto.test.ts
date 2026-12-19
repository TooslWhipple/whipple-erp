import { beforeEach, describe, expect, it } from "vitest";

import { repoClientes } from "@/modulos/catalogos";
import { repoAutorizaciones, resolverPaso } from "@/nucleo/autorizaciones";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { autorizacionDeReposicion, estadoDeReposicion } from "../dominio/reposicion";
import { SOLICITANTE_REPOSICION_MATRIZ } from "./demo";
import { repoAlmacenes, repoReposiciones } from "./repositorios";
import {
  cancelarReposicion,
  ligarOrdenDeReposicion,
  registrarMovimientoDeCascos,
  solicitarReposicion,
} from "./servicios-abasto";

/** El Director general: autoriza lo que pide Compras. */
const DIRECTOR = "usr-001";

beforeEach(() => {
  prepararDatosDePrueba({ usuarioId: SOLICITANTE_REPOSICION_MATRIZ });
});

async function almacenGeneral(): Promise<string> {
  const general = (await repoAlmacenes.listar()).find((a) => !a.proyectoId);
  if (!general) throw new Error("La semilla no trae almacén general en la matriz.");
  return general.id;
}

async function solicitar() {
  return solicitarReposicion({
    almacenId: await almacenGeneral(),
    partidas: [
      { productoId: "prod-0003", cantidad: 10, costoUnitario: 185 },
      { productoId: "prod-0005", cantidad: 25, costoUnitario: 38 },
    ],
    motivo: "No alcanza para el colado",
  });
}

describe("solicitud de reposición", () => {
  it("crea una autorización pendiente con el importe de las partidas y la ruta de la solicitud", async () => {
    const solicitud = await solicitar();
    expect(solicitud.folio).toMatch(/^REP-2026-\d{4}$/);
    const autorizacion = autorizacionDeReposicion(
      solicitud,
      await repoAutorizaciones.listarTodas(),
    );
    expect(autorizacion).toMatchObject({
      estado: "PENDIENTE",
      importe: 2_800,
      solicitadaPor: SOLICITANTE_REPOSICION_MATRIZ,
      origen: {
        id: solicitud.id,
        ruta: `/inventario/cobertura?reposicion=${solicitud.id}`,
      },
    });
    expect(autorizacion?.pasos.map((p) => p.permiso)).toEqual([
      "inventario.reposicion.autorizar",
    ]);
  });

  it("con motivo vacío se rechaza y no deja ninguna solicitud nueva", async () => {
    const antes = (await repoReposiciones.listarTodas()).length;
    await expect(
      solicitarReposicion({
        almacenId: await almacenGeneral(),
        partidas: [{ productoId: "prod-0003", cantidad: 1, costoUnitario: 185 }],
        motivo: "  ",
      }),
    ).rejects.toThrow(/motivo/);
    expect(await repoReposiciones.listarTodas()).toHaveLength(antes);
  });

  it("con la vista en todas las sucursales no se solicita", async () => {
    const almacenId = await almacenGeneral();
    await expect(
      conContextoDatos({ sucursalActivaId: null }, () =>
        solicitarReposicion({
          almacenId,
          partidas: [{ productoId: "prod-0003", cantidad: 1, costoUnitario: 185 }],
          motivo: "x",
        }),
      ),
    ).rejects.toThrow(/sucursal/);
  });

  it("ligar una orden a una solicitud pendiente se rechaza; tras autorizarla queda ordenada", async () => {
    const solicitud = await solicitar();
    await expect(ligarOrdenDeReposicion(solicitud.id, "oc-9")).rejects.toThrow(
      /pendiente/i,
    );
    const autorizacion = autorizacionDeReposicion(
      solicitud,
      await repoAutorizaciones.listarTodas(),
    );
    if (!autorizacion) throw new Error("La solicitud no pidió su autorización.");
    await expect(resolverPaso(autorizacion.id, "AUTORIZAR")).rejects.toThrow();
    await conContextoDatos({ usuarioId: DIRECTOR }, () =>
      resolverPaso(autorizacion.id, "AUTORIZAR"),
    );
    const ligada = await ligarOrdenDeReposicion(solicitud.id, "oc-9");
    expect(ligada.ordenId).toBe("oc-9");
    expect(estadoDeReposicion(ligada, await repoAutorizaciones.listarTodas())).toBe(
      "ORDENADA",
    );
    await expect(ligarOrdenDeReposicion(solicitud.id, "oc-10")).rejects.toThrow(
      /ya tiene/,
    );
  });

  it("cancelar una pendiente cancela su autorización", async () => {
    const solicitud = await solicitar();
    await cancelarReposicion(solicitud.id);
    expect(estadoDeReposicion(solicitud, await repoAutorizaciones.listarTodas())).toBe(
      "CANCELADA",
    );
    await expect(cancelarReposicion(solicitud.id)).rejects.toThrow(/pendiente/);
  });
});

describe("movimientos de cascos", () => {
  it("registrar la entrada de 7 cascos con saldo de 6 se rechaza", async () => {
    const cliente = (await repoClientes.listar()).find((c) => c.activo);
    if (!cliente) throw new Error("La semilla no trae clientes.");
    const base = {
      clienteId: cliente.id,
      tipo: "TIPO_65" as const,
      fecha: "2026-12-07",
      referencia: "Pedido 77",
    };
    const previos = await registrarMovimientoDeCascos({
      ...base,
      sentido: "SALIDA",
      cantidad: 6,
    });
    expect(previos).toMatchObject({
      sucursalId: "suc-001",
      registradoPor: SOLICITANTE_REPOSICION_MATRIZ,
    });
    await expect(
      registrarMovimientoDeCascos({ ...base, sentido: "ENTRADA", cantidad: 7 }),
    ).rejects.toThrow(/solo debe 6/);
    await expect(
      registrarMovimientoDeCascos({ ...base, sentido: "ENTRADA", cantidad: 6 }),
    ).resolves.toMatchObject({ sentido: "ENTRADA" });
  });

  it("no acepta fechas futuras ni referencia vacía", async () => {
    const cliente = (await repoClientes.listar()).find((c) => c.activo);
    if (!cliente) throw new Error("La semilla no trae clientes.");
    const base = {
      clienteId: cliente.id,
      tipo: "TIPO_24" as const,
      sentido: "SALIDA" as const,
      cantidad: 1,
    };
    await expect(
      registrarMovimientoDeCascos({ ...base, fecha: "2026-12-08", referencia: "x" }),
    ).rejects.toThrow(/posterior/);
    await expect(
      registrarMovimientoDeCascos({ ...base, fecha: "2026-12-07", referencia: " " }),
    ).rejects.toThrow(/referencia/);
  });
});
