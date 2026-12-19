import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { repoContratosDeOficina, repoReservasDeSala, repoVisitas } from "./repositorios";
import {
  cancelarReservaDeSala,
  checkInDeReserva,
  checkOutDeReserva,
  registrarSalidaDeVisita,
  registrarVisita,
  reservarSala,
} from "./servicios-reservas";

const HOY = "2026-12-07";
const SALA_GUADALAJARA = "esp-0018";

async function titularEnGuadalajara(): Promise<string> {
  const contrato = (await repoContratosDeOficina.listarTodas()).find(
    (c) => c.id === "cof-0006",
  );
  if (!contrato) throw new Error("Falta la semilla");
  return contrato.clienteId;
}

describe("reservas de sala", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("reserva una sala de otra sucursal en la sucursal de la sala", async () => {
    const reserva = await reservarSala({
      espacioId: SALA_GUADALAJARA,
      clienteId: await titularEnGuadalajara(),
      fecha: HOY,
      horaInicio: 13,
      horaFin: 15,
    });
    expect(reserva).toMatchObject({ sucursalId: "suc-002", estado: "RESERVADA" });
  });

  it("rechaza a un cliente sin contrato vigente o con contrato de otra sede", async () => {
    const entrada = {
      espacioId: SALA_GUADALAJARA,
      fecha: HOY,
      horaInicio: 13,
      horaFin: 14,
    };
    const motivo = "Solo reservan la sala los clientes con contrato de oficina vigente";
    await expect(reservarSala({ ...entrada, clienteId: "cli-9999" })).rejects.toThrow(
      motivo,
    );
    await expect(reservarSala({ ...entrada, clienteId: "cli-0002" })).rejects.toThrow(
      motivo,
    );
  });

  it("rechaza con el motivo de puedeReservar", async () => {
    await expect(
      reservarSala({
        espacioId: SALA_GUADALAJARA,
        clienteId: await titularEnGuadalajara(),
        fecha: HOY,
        horaInicio: 11,
        horaFin: 13,
      }),
    ).rejects.toThrow("La sala ya está reservada de 10:00 a 12:00.");
  });

  it("cancela una reserva de otra sucursal que no ha empezado, y no una que ya empezó", async () => {
    const reserva = await reservarSala({
      espacioId: SALA_GUADALAJARA,
      clienteId: await titularEnGuadalajara(),
      fecha: HOY,
      horaInicio: 16,
      horaFin: 17,
    });
    expect((await cancelarReservaDeSala(reserva.id)).estado).toBe("CANCELADA");
    await expect(cancelarReservaDeSala("rsv-0007")).rejects.toThrow("ya empezó");
  });

  it("check-in y check-out con otra sucursal activa", async () => {
    const enCurso = await checkInDeReserva("rsv-0007");
    expect(enCurso).toMatchObject({
      estado: "EN_CURSO",
      checkInEl: "2026-12-07T10:00:00-06:00",
      sucursalId: "suc-002",
    });
    await expect(checkInDeReserva("rsv-0007")).rejects.toThrow("pendiente");
    expect((await checkOutDeReserva("rsv-0007")).estado).toBe("COMPLETADA");
    await expect(checkOutDeReserva("rsv-0007")).rejects.toThrow("en curso");
  });

  it("rechaza un check-in fuera de tiempo", async () => {
    await expect(checkInDeReserva("rsv-0003")).rejects.toThrow(
      "El check-in abre 15 minutos antes de las 16:00.",
    );
  });
});

describe("visitas", () => {
  beforeEach(() => prepararDatosDePrueba({ sucursalActivaId: "suc-002" }));

  it("registra la llegada y la salida con la hora del contexto, aun con otra sucursal activa", async () => {
    const visita = await registrarVisita({
      sedeId: "sed-0001",
      nombre: " Carla Ríos ",
      empresa: "",
      anfitrion: "Oficina 102",
      motivo: "Junta",
    });
    expect(visita).toMatchObject({
      sucursalId: "suc-001",
      nombre: "Carla Ríos",
      llegadaEl: "2026-12-07T10:00:00-06:00",
    });
    expect(visita.empresa).toBeUndefined();
    const salida = await registrarSalidaDeVisita(visita.id);
    expect(salida.salidaEl).toBe("2026-12-07T10:00:00-06:00");
    await expect(registrarSalidaDeVisita(visita.id)).rejects.toThrow("ya registró");
    expect((await repoVisitas.listarTodas()).length).toBeGreaterThan(6);
  });

  it("exige nombre, anfitrión y motivo", async () => {
    await expect(
      registrarVisita({ sedeId: "sed-0001", nombre: "Ana", anfitrion: "", motivo: "x" }),
    ).rejects.toThrow("a quién visita");
  });
});

describe("las reservas sembradas siguen visibles", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("la sucursal activa solo lista las suyas", async () => {
    const propias = await repoReservasDeSala.listar();
    expect(propias.every((r) => r.sucursalId === "suc-001")).toBe(true);
  });
});
