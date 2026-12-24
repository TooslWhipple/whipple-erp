import { beforeEach, describe, expect, it } from "vitest";

import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { efectivoDisponible } from "../dominio/caja";
import { cortarTurnoSembrado } from "./pruebas";
import { repoMovimientosDeCaja, repoSesiones } from "./repositorios";
import {
  abrirCaja,
  cerrarCaja,
  guardarCaja,
  movimientosDeSesion,
  registrarCorteParcial,
  registrarRetiro,
} from "./servicios-caja";

const CAJERA = "usr-019";

beforeEach(async () => {
  prepararDatosDePrueba({ usuarioId: CAJERA });
  await cortarTurnoSembrado(CAJERA);
});

function abrirLaCaja() {
  return abrirCaja({ cajaId: "caja-0001", fondoInicial: 1_500, tipoCambio: 17.6 });
}

describe("apertura", () => {
  it("abre un turno de la cajera con la fecha de hoy; la misma caja no se abre dos veces", async () => {
    const sesion = await abrirLaCaja();
    expect(sesion).toMatchObject({
      cajaId: "caja-0001",
      cajeroId: CAJERA,
      fecha: "2026-12-07",
      estado: "ABIERTA",
      fondoInicial: 1_500,
      tipoCambio: 17.6,
      sucursalId: "suc-001",
    });
    await expect(abrirLaCaja()).rejects.toThrow("La caja ya tiene un turno abierto.");
  });

  it("exige paridad mayor a cero y fondo no negativo; la caja de otra persona no la abre", async () => {
    await expect(
      abrirCaja({ cajaId: "caja-0001", fondoInicial: 1_500, tipoCambio: 0 }),
    ).rejects.toThrow(/paridad/);
    await expect(
      abrirCaja({ cajaId: "caja-0001", fondoInicial: -1, tipoCambio: 17 }),
    ).rejects.toThrow(/fondo/);
    await conContextoDatos({ usuarioId: "usr-009" }, () =>
      expect(abrirLaCaja()).rejects.toThrow("Esta caja está asignada a otra persona."),
    );
  });

  it("quien ya tiene un turno no abre otra caja, tampoco en otra sucursal", async () => {
    await conContextoDatos({ usuarioId: "usr-002", sucursalActivaId: "suc-002" }, () =>
      expect(
        abrirCaja({ cajaId: "caja-0003", fondoInicial: 1_500, tipoCambio: 17.6 }),
      ).rejects.toThrow("Ya tienes otra caja abierta: córtala primero."),
    );
  });

  it("con «Todas» no se abre una caja", async () => {
    await conContextoDatos({ sucursalActivaId: null }, () =>
      expect(abrirLaCaja()).rejects.toThrow("Selecciona una sucursal para operar."),
    );
  });
});

describe("retiros y cortes", () => {
  it("un retiro de 500 sobre 1 500 deja 1 000; uno mayor al disponible se rechaza sin escribir", async () => {
    const sesion = await abrirLaCaja();
    await registrarRetiro({ sesionId: sesion.id, monto: 500, motivo: "Depósito" });
    expect(efectivoDisponible(sesion, await movimientosDeSesion(sesion.id))).toBe(1_000);
    const antes = (await repoMovimientosDeCaja.listarTodas()).length;
    await expect(
      registrarRetiro({ sesionId: sesion.id, monto: 1_000.01, motivo: "Depósito" }),
    ).rejects.toThrow(/efectivo disponible/);
    await expect(
      registrarRetiro({ sesionId: sesion.id, monto: 10, motivo: "  " }),
    ).rejects.toThrow("Escribe el motivo del retiro.");
    expect((await repoMovimientosDeCaja.listarTodas()).length).toBe(antes);
    const parcial = await registrarCorteParcial({ sesionId: sesion.id, monto: 1_000 });
    expect(parcial).toMatchObject({
      tipo: "CORTE_PARCIAL",
      monto: 1_000,
      registradoPor: CAJERA,
    });
  });

  it("el corte exacto da 0 y con 50 de menos da −50; cerrada no admite retiros ni otro cierre", async () => {
    const sesion = await abrirLaCaja();
    await registrarRetiro({ sesionId: sesion.id, monto: 500, motivo: "Depósito" });
    const cerrada = await cerrarCaja({
      sesionId: sesion.id,
      conteo: { piezas: { "500": 1, "200": 2, "50": 1 }, dolares: 0 },
      notas: "Faltante",
    });
    expect(cerrada.estado).toBe("CERRADA");
    expect(cerrada.cerradaEn).toBeDefined();
    expect(cerrada.corte).toMatchObject({
      esperado: 1_000,
      contado: 950,
      diferencia: -50,
    });
    await expect(
      registrarRetiro({ sesionId: sesion.id, monto: 10, motivo: "Depósito" }),
    ).rejects.toThrow(/cerrado/);
    await expect(
      cerrarCaja({ sesionId: sesion.id, conteo: { piezas: {}, dolares: 0 } }),
    ).rejects.toThrow(/cerrado/);

    const otra = await abrirLaCaja();
    const exacta = await cerrarCaja({
      sesionId: otra.id,
      conteo: { piezas: { "1000": 1 }, dolares: 28.41 },
    });
    expect(exacta.corte?.esperado).toBe(1_500);
    expect(exacta.corte?.contado).toBe(1_500.02);
    expect((await repoSesiones.obtener(otra.id))?.estado).toBe("CERRADA");
  });

  it("el conteo rechaza piezas fraccionarias o negativas", async () => {
    const sesion = await abrirLaCaja();
    await expect(
      cerrarCaja({ sesionId: sesion.id, conteo: { piezas: { "100": 1.5 }, dolares: 0 } }),
    ).rejects.toThrow(/enteras/);
    await expect(
      cerrarCaja({ sesionId: sesion.id, conteo: { piezas: {}, dolares: -1 } }),
    ).rejects.toThrow(/dólares/);
  });
});

describe("alta de cajas", () => {
  it("da de alta una caja y no deja asignar a una segunda caja a quien ya tiene una", async () => {
    const nueva = await guardarCaja({
      nombre: "Caja 4 Matriz",
      limiteDeEfectivo: 15_000,
    });
    expect(nueva).toMatchObject({ id: "caja-0005", sucursalId: "suc-001" });
    await expect(
      guardarCaja(
        { nombre: "Caja 4 Matriz", usuarioId: CAJERA, limiteDeEfectivo: 15_000 },
        nueva.id,
      ),
    ).rejects.toThrow(/ya tiene asignada la Caja 1 Matriz/);
    await expect(
      guardarCaja({ nombre: "caja 2 matriz", limiteDeEfectivo: 15_000 }),
    ).rejects.toThrow(/Ya hay una caja/);
    await expect(guardarCaja({ nombre: "Caja 5", limiteDeEfectivo: 0 })).rejects.toThrow(
      /límite/,
    );
    await expect(
      guardarCaja({ nombre: "Caja 5", usuarioId: "usr-012", limiteDeEfectivo: 100 }),
    ).rejects.toThrow(/otra sucursal/);
    const editada = await guardarCaja(
      { nombre: "Caja 4 Matriz", usuarioId: "usr-009", limiteDeEfectivo: 15_000 },
      nueva.id,
    );
    expect(editada.usuarioId).toBe("usr-009");
  });
});
