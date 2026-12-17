import { describe, expect, it } from "vitest";

import { esquemaEncuesta, esquemaFirma, esquemaNoEntrega } from "./esquemas";

describe("formularios de la app de reparto", () => {
  it("la firma sin nombre se rechaza", () => {
    expect(esquemaFirma.safeParse({ nombre: "  " }).success).toBe(false);
    expect(esquemaFirma.safeParse({ nombre: "Juan Pérez" }).success).toBe(true);
  });

  it("la calificación 0 o 6 se rechaza en su campo", () => {
    for (const calificacion of [0, 6]) {
      const resultado = esquemaEncuesta.safeParse({ calificacion, comentario: "" });
      expect(resultado.success).toBe(false);
      expect(resultado.error?.issues[0].path).toEqual(["calificacion"]);
    }
    expect(esquemaEncuesta.safeParse({ calificacion: 4, comentario: "" }).success).toBe(
      true,
    );
  });

  it("un comentario de más de 280 caracteres se rechaza en su campo", () => {
    const resultado = esquemaEncuesta.safeParse({
      calificacion: 5,
      comentario: "a".repeat(281),
    });
    expect(resultado.error?.issues[0].path).toEqual(["comentario"]);
  });

  it("«otro» sin texto se rechaza", () => {
    const resultado = esquemaNoEntrega.safeParse({ clave: "OTRO", detalle: "" });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0].path).toEqual(["detalle"]);
    expect(esquemaNoEntrega.safeParse({ clave: "RECHAZO", detalle: "" }).success).toBe(
      true,
    );
  });
});
