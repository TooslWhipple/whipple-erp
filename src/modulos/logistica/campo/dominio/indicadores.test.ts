import { describe, expect, it } from "vitest";

import { crearParada, crearRuta } from "../../dominio/fixtures";
import { TOLERANCIA_ETA_MINUTOS } from "../../dominio/monitor";
import { entregasATiempo } from "./indicadores";

describe("entregasATiempo", () => {
  const llegadas = ["09:30", "10:00", "10:30", "11:00"];

  it("cuenta las entregadas y las que llegaron dentro de la tolerancia", () => {
    const ruta = crearRuta({
      tipo: "REPARTO",
      paradas: [
        crearParada(1, { estado: "ENTREGADA", llegadaReal: "09:30" }),
        crearParada(2, { estado: "ENTREGADA", llegadaReal: "10:25" }),
        crearParada(3, {
          estado: "ENTREGADA",
          llegadaReal: `10:${30 + TOLERANCIA_ETA_MINUTOS}`,
        }),
        crearParada(4, { estado: "NO_ENTREGADA", llegadaReal: "11:00" }),
      ],
    });
    expect(entregasATiempo(ruta, llegadas)).toEqual({ entregas: 3, aTiempo: 2 });
  });

  it("una ruta sin entregas da cero y cero", () => {
    expect(entregasATiempo(crearRuta({ tipo: "REPARTO" }), llegadas)).toEqual({
      entregas: 0,
      aTiempo: 0,
    });
  });
});
