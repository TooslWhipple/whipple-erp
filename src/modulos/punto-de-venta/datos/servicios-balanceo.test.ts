import { beforeEach, describe, expect, it } from "vitest";

import {
  existenciaDe,
  repoAlmacenes,
  repoMovimientosInventario,
} from "@/modulos/inventario";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { almacenDeMostrador } from "../dominio/venta";
import { catalogoDeMostrador, sugerenciasActuales } from "./lectura";
import { enviarTraspaso, recibirTraspaso } from "./servicios-balanceo";

const HOY = "2026-12-07";
const MATRIZ = "suc-001";
const GUADALAJARA = "suc-002";

beforeEach(() => {
  prepararDatosDePrueba({ usuarioId: "usr-009", sucursalActivaId: MATRIZ });
});

async function existenciaEn(sucursalId: string, productoId: string): Promise<number> {
  const almacen = almacenDeMostrador(await repoAlmacenes.listarTodas(), sucursalId);
  if (!almacen) throw new Error("Sin almacén de mostrador.");
  return existenciaDe(
    await repoMovimientosInventario.listarTodas(),
    productoId,
    almacen.id,
  ).cantidad;
}

async function conExistencia(minimo: number) {
  const articulo = (await catalogoDeMostrador()).find((a) => a.existencia >= minimo);
  if (!articulo) throw new Error("La semilla no trae existencias en la Matriz.");
  return articulo;
}

describe("traspasos entre sucursales", () => {
  it("enviar 5 de la Matriz a Guadalajara deja el traspaso en tránsito y solo baja el origen", async () => {
    const { producto, existencia } = await conExistencia(5);
    const destinoAntes = await existenciaEn(GUADALAJARA, producto.id);
    const traspaso = await enviarTraspaso({
      productoId: producto.id,
      sucursalDestinoId: GUADALAJARA,
      cantidad: 5,
    });
    expect(traspaso).toMatchObject({
      folio: "TSU-2026-0001",
      estado: "EN_TRANSITO",
      sucursalOrigenId: MATRIZ,
      sucursalDestinoId: GUADALAJARA,
      cantidad: 5,
      enviadoPor: "usr-009",
    });
    expect(await existenciaEn(MATRIZ, producto.id)).toBe(existencia - 5);
    expect(await existenciaEn(GUADALAJARA, producto.id)).toBe(destinoAntes);

    await expect(recibirTraspaso(traspaso.id)).rejects.toThrow(
      "Solo lo recibe la sucursal de destino.",
    );
    const recibido = await conContextoDatos(
      { sucursalActivaId: GUADALAJARA, usuarioId: "usr-001" },
      () => recibirTraspaso(traspaso.id),
    );
    expect(recibido.estado).toBe("RECIBIDO");
    expect(recibido.recibidoEn).toBeDefined();
    expect(await existenciaEn(GUADALAJARA, producto.id)).toBe(destinoAntes + 5);
    await conContextoDatos({ sucursalActivaId: GUADALAJARA }, () =>
      expect(recibirTraspaso(traspaso.id)).rejects.toThrow("El traspaso ya se recibió."),
    );
  });

  it("enviar a la propia sucursal, más de lo que hay o con «Todas» se rechaza", async () => {
    const { producto, existencia } = await conExistencia(1);
    await expect(
      enviarTraspaso({ productoId: producto.id, sucursalDestinoId: MATRIZ, cantidad: 1 }),
    ).rejects.toThrow("El destino debe ser otra sucursal.");
    await expect(
      enviarTraspaso({
        productoId: producto.id,
        sucursalDestinoId: GUADALAJARA,
        cantidad: existencia + 1,
      }),
    ).rejects.toThrow(/disponibles/);
    await conContextoDatos({ sucursalActivaId: null }, () =>
      expect(
        enviarTraspaso({
          productoId: producto.id,
          sucursalDestinoId: GUADALAJARA,
          cantidad: 1,
        }),
      ).rejects.toThrow(/sucursal de origen/),
    );
  });
});

describe("sugerencias con las semillas", () => {
  it("hay una de la Matriz a Guadalajara y, tras enviar lo sugerido, el tránsito la cubre", async () => {
    const sugerencias = await sugerenciasActuales(HOY);
    const sugerencia = sugerencias.find(
      (s) => s.origenSucursalId === MATRIZ && s.destinoSucursalId === GUADALAJARA,
    );
    expect(sugerencia).toBeDefined();
    if (!sugerencia) return;
    await enviarTraspaso({
      productoId: sugerencia.productoId,
      sucursalDestinoId: GUADALAJARA,
      cantidad: sugerencia.cantidad,
    });
    expect(
      (await sugerenciasActuales(HOY)).some(
        (s) =>
          s.productoId === sugerencia.productoId && s.destinoSucursalId === GUADALAJARA,
      ),
    ).toBe(false);
  });
});
