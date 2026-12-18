import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  admiteSeguimiento,
  tipoDeRespuesta,
  type EncuestaDeSatisfaccion,
} from "../dominio/encuestas";
import { repoEncuestas } from "./repositorios";
import { darSeguimiento } from "./servicios";

const NOTA = "Se habló con el cliente";

async function laPrimera(
  cumple: (encuesta: EncuestaDeSatisfaccion) => boolean,
): Promise<EncuestaDeSatisfaccion> {
  const encuesta = (await repoEncuestas.listarTodas()).find(cumple);
  if (!encuesta) throw new Error("La semilla no trae una encuesta así.");
  return encuesta;
}

beforeEach(() => prepararDatosDePrueba({ usuarioId: "usr-009" }));

describe("darSeguimiento", () => {
  it("con «Todas» lo guarda con el usuario y el momento del contexto, en su sucursal", async () => {
    prepararDatosDePrueba({ usuarioId: "usr-009", sucursalActivaId: null });
    const pendiente = await laPrimera(
      (e) => admiteSeguimiento(e) && e.sucursalId === "suc-002",
    );
    await darSeguimiento(pendiente.id, `  ${NOTA}  `);
    expect(await repoEncuestas.obtener(pendiente.id)).toMatchObject({
      sucursalId: "suc-002",
      calificacion: pendiente.calificacion,
      seguimiento: {
        nota: NOTA,
        usuarioId: "usr-009",
        momento: "2026-12-07T10:00:00-06:00",
      },
    });
  });

  it("rechaza a un promotor, a uno ya atendido y a una encuesta que no existe", async () => {
    const promotor = await laPrimera(
      (e) => e.sucursalId === "suc-001" && tipoDeRespuesta(e.calificacion) === "PROMOTOR",
    );
    const atendido = await laPrimera(
      (e) => e.sucursalId === "suc-001" && e.seguimiento !== undefined,
    );
    for (const id of [promotor.id, atendido.id, "enc-9999"]) {
      await expect(darSeguimiento(id, NOTA), id).rejects.toThrow(ErrorDeNegocio);
    }
  });

  it("rechaza una encuesta de otra sucursal que la activa", async () => {
    const ajena = await laPrimera(
      (e) => admiteSeguimiento(e) && e.sucursalId === "suc-002",
    );
    await expect(darSeguimiento(ajena.id, NOTA)).rejects.toThrow(ErrorDeNegocio);
  });

  it("rechaza una nota de tres letras y no escribe nada", async () => {
    const pendiente = await laPrimera(
      (e) => admiteSeguimiento(e) && e.sucursalId === "suc-001",
    );
    await expect(darSeguimiento(pendiente.id, " abc ")).rejects.toThrow("5 letras");
    expect(await repoEncuestas.obtener(pendiente.id)).toEqual(pendiente);
  });
});
