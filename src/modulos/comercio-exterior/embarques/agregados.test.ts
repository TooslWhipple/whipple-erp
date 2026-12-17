import { describe, expect, it } from "vitest";

import { sumarDias } from "@/nucleo/fechas";

import { unEmbarque } from "../dominio/fixtures";
import {
  contadorDeEmbarques,
  filasDeEmbarques,
  mensajeDeAvance,
  textoDeRuta,
} from "./agregados";

const HOY = "2026-12-07";

describe("presentación de embarques", () => {
  it("la ruta se muestra «Guangzhou → Manzanillo»", () => {
    expect(textoDeRuta(unEmbarque())).toBe("Guangzhou → Manzanillo");
  });

  it("la fila lleva el primer contenedor y el booking, en orden de referencia descendente", () => {
    const filas = filasDeEmbarques(
      [
        unEmbarque({ id: "a", referencia: "SHP-2026-0001" }),
        unEmbarque({
          id: "b",
          referencia: "SHP-2026-0002",
          booking: "HLCU-BK-1",
          contenedores: [
            { numero: "HLCU1111111", tipo: "20" },
            { numero: "HLCU2222222", tipo: "40" },
          ],
        }),
      ],
      HOY,
    );
    expect(filas.map((f) => f.embarque.id)).toEqual(["b", "a"]);
    expect(filas[0].contenedor).toBe("HLCU1111111");
    expect(filas[0].booking).toBe("HLCU-BK-1");
  });

  it("un embarque sin alerta no trae texto de advertencia y uno con ETA vencida sí", () => {
    const [conAlerta, sinAlerta] = filasDeEmbarques(
      [
        unEmbarque({ id: "a", referencia: "SHP-2026-0001" }),
        unEmbarque({ id: "b", referencia: "SHP-2026-0002", eta: sumarDias(HOY, -2) }),
      ],
      HOY,
    );
    expect(sinAlerta.alerta).toBeUndefined();
    expect(conAlerta.alerta).toContain("Embarques con ETA vencida");
  });

  it("el contador dice cuántos de cuántos embarques", () => {
    expect(contadorDeEmbarques(8, 36)).toBe("8 de 36 embarques");
    expect(contadorDeEmbarques(1, 1)).toBe("1 de 1 embarque");
  });

  it("el mensaje de avance dice si se avisó al pedido y, si no, por qué", () => {
    const embarque = unEmbarque({ referencia: "SHP-2026-0007", estado: "EN_ADUANA" });
    expect(mensajeDeAvance({ embarque })).toBe("SHP-2026-0007 pasó a «En aduana».");
    expect(mensajeDeAvance({ embarque, aviso: { avisado: true } })).toContain(
      "Se avisó al seguimiento del pedido",
    );
    expect(
      mensajeDeAvance({
        embarque,
        aviso: { avisado: false, motivo: "la orden ya no está abierta." },
      }),
    ).toBe(
      "SHP-2026-0007 pasó a «En aduana». No se avisó al seguimiento del pedido: la orden ya no está abierta.",
    );
  });
});
