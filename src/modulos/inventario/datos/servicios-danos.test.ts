import { beforeEach, describe, expect, it } from "vitest";

import { repoProveedores } from "@/modulos/catalogos";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { repoMensajes } from "@/nucleo/mensajeria";

import { existenciaDe, existencias } from "../dominio/existencias";
import { PROVEEDOR_DEL_PORTAL } from "./demo";
import { repoAlmacenes, repoDanos, repoMovimientosInventario } from "./repositorios";
import { registrarAjuste } from "./servicios";
import {
  avisarAlProveedor,
  cancelarDano,
  descontarCargo,
  editarDano,
  finalizarDano,
  iniciarDano,
  registrarDano,
} from "./servicios-danos";

beforeEach(() => {
  prepararDatosDePrueba();
});

/** Un producto con al menos 6 piezas en el almacén general de la matriz. */
async function conExistencia(): Promise<{
  productoId: string;
  almacenId: string;
  cantidad: number;
}> {
  const general = (await repoAlmacenes.listar()).find((a) => !a.proyectoId);
  if (!general) throw new Error("La semilla no trae almacén general en la matriz.");
  const vigente = existencias(await repoMovimientosInventario.listarTodas()).find(
    (e) => e.almacenId === general.id && e.cantidad >= 6,
  );
  if (!vigente) throw new Error("La semilla no trae existencias en la matriz.");
  return {
    productoId: vigente.productoId,
    almacenId: general.id,
    cantidad: vigente.cantidad,
  };
}

async function existenciaActual(productoId: string, almacenId: string): Promise<number> {
  return existenciaDe(
    await repoMovimientosInventario.listarTodas(),
    productoId,
    almacenId,
  ).cantidad;
}

/** Registra un daño de 4 piezas, lo evalúa como devolución al proveedor y lo inicia. */
async function devolucionEnCurso() {
  const { productoId, almacenId } = await conExistencia();
  const dano = await registrarDano({
    productoId,
    almacenId,
    cantidad: 4,
    tipoDano: "ROTO",
    descripcion: "Llegó roto",
  });
  await editarDano(dano.id, {
    disposicion: "DEVOLUCION_A_PROVEEDOR",
    proveedorId: PROVEEDOR_DEL_PORTAL,
    cantidad: 4,
    descripcion: "Llegó roto",
  });
  return iniciarDano(dano.id);
}

describe("registro de un daño", () => {
  it("nace por realizar y pendiente de evaluar, con folio, costo del producto y sin mover el inventario", async () => {
    const { productoId, almacenId } = await conExistencia();
    const antes = await existenciaActual(productoId, almacenId);
    const dano = await registrarDano({
      productoId,
      almacenId,
      cantidad: 2,
      tipoDano: "GOLPEADO",
      descripcion: "  Abollado  ",
    });
    expect(dano).toMatchObject({
      estatus: "POR_REALIZAR",
      disposicion: "PENDIENTE_DE_EVALUAR",
      fecha: "2026-12-07",
      descripcion: "Abollado",
      registradoPor: "usr-001",
      sucursalId: "suc-001",
      adjuntos: [],
    });
    expect(dano.folio).toMatch(/^DAN-2026-\d{4}$/);
    expect(dano.costoUnitario).toBeGreaterThan(0);
    expect(await existenciaActual(productoId, almacenId)).toBe(antes);
  });

  it("rechaza más piezas que la existencia del almacén", async () => {
    const { productoId, almacenId, cantidad } = await conExistencia();
    await expect(
      registrarDano({
        productoId,
        almacenId,
        cantidad: Math.ceil(cantidad) + 1,
        tipoDano: "ROTO",
        descripcion: "x",
      }),
    ).rejects.toThrow(/Solo hay/);
  });
});

describe("finalizar un daño", () => {
  it("una devolución al proveedor de 4 piezas baja 4 de la existencia con un ajuste de origen AJUSTE", async () => {
    const dano = await devolucionEnCurso();
    const antes = await existenciaActual(dano.productoId, dano.almacenId);
    const finalizado = await finalizarDano(dano.id);
    expect(finalizado.estatus).toBe("FINALIZADA");
    expect(finalizado.cerradoEn).toBe("2026-12-07T10:00:00-06:00");
    expect(await existenciaActual(dano.productoId, dano.almacenId)).toBe(antes - 4);
    const ajuste = (await repoMovimientosInventario.listarTodas()).at(-1);
    expect(ajuste).toMatchObject({
      tipo: "SALIDA",
      origen: "AJUSTE",
      cantidad: 4,
      motivo: `Mercancía dañada ${dano.folio}`,
      referencia: dano.folio,
    });
  });

  it("sin existencia suficiente se rechaza y el daño sigue en realizando", async () => {
    const dano = await devolucionEnCurso();
    const hay = await existenciaActual(dano.productoId, dano.almacenId);
    await registrarAjuste({
      productoId: dano.productoId,
      almacenId: dano.almacenId,
      sentido: "DISMINUCION",
      cantidad: hay - 1,
      motivo: "Merma por manejo",
    });
    await expect(finalizarDano(dano.id)).rejects.toThrow(/disponibles|existencia/);
    const despues = await repoDanos.obtener(dano.id);
    expect(despues?.estatus).toBe("REALIZANDO");
    expect(despues?.cerradoEn).toBeUndefined();
  });

  it("una reparación interna no mueve el inventario", async () => {
    const { productoId, almacenId } = await conExistencia();
    const antes = await existenciaActual(productoId, almacenId);
    const dano = await registrarDano({
      productoId,
      almacenId,
      cantidad: 1,
      tipoDano: "RAYON",
      descripcion: "Rayado",
    });
    await editarDano(dano.id, {
      disposicion: "REPARACION_INTERNA",
      cantidad: 1,
      descripcion: "Rayado",
    });
    await iniciarDano(dano.id);
    await finalizarDano(dano.id);
    expect(await existenciaActual(productoId, almacenId)).toBe(antes);
  });
});

describe("cargo, cancelación y aviso", () => {
  it("el descuento del cargo se registra una sola vez y luego no se cancela el daño", async () => {
    const dano = await devolucionEnCurso();
    const descontado = await descontarCargo(dano.id);
    expect(descontado.cargoDescontadoEn).toBe("2026-12-07");
    expect(descontado.estatus).toBe("REALIZANDO");
    await expect(descontarCargo(dano.id)).rejects.toThrow(/ya se descontó/);
    await expect(cancelarDano(dano.id, "Ya no aplica")).rejects.toThrow(/descontó/);
  });

  it("cancelar exige motivo", async () => {
    const { productoId, almacenId } = await conExistencia();
    const dano = await registrarDano({
      productoId,
      almacenId,
      cantidad: 1,
      tipoDano: "HUMEDAD",
      descripcion: "Mojado",
    });
    await expect(cancelarDano(dano.id, " ")).rejects.toThrow(/motivo/);
    expect((await cancelarDano(dano.id, "Duplicado")).estatus).toBe("CANCELADA");
  });

  it("avisar a un proveedor sin correo deja el mensaje FALLIDO; con correo, ENVIADO", async () => {
    const dano = await devolucionEnCurso();
    const enviado = await avisarAlProveedor(dano.id);
    expect(enviado.estado).toBe("ENVIADO");
    expect(enviado.origen).toMatchObject({ modulo: "inventario", id: dano.id });
    await repoProveedores.actualizar(PROVEEDOR_DEL_PORTAL, { correo: undefined });
    const fallido = await avisarAlProveedor(dano.id);
    expect(fallido.estado).toBe("FALLIDO");
    expect(
      (await repoMensajes.listar()).filter((m) => m.origen.id === dano.id),
    ).toHaveLength(2);
  });
});
