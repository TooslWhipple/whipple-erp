import { describe, expect, it } from "vitest";

import {
  PASO_DIRECCION_COTIZADOR,
  PASO_GERENTE_COTIZADOR,
  pasosDeAprobacion,
} from "../dominio/cotizador";
import { unProducto, unaAutorizacion, unaLinea } from "../dominio/fixtures";
import {
  TONO_NIVEL_DE_MARGEN,
  disponibilidadDeLineas,
  estadoDeAprobacionVisible,
  textoDeAprobacion,
  textoDeDisponibilidad,
  tonoDeDisponibilidad,
} from "./agregados";

describe("piezas del cotizador", () => {
  it("el tono del margen: verde en objetivo, ámbar entre piso y objetivo, rojo bajo el piso", () => {
    expect(TONO_NIVEL_DE_MARGEN.OBJETIVO).toBe("verde");
    expect(TONO_NIVEL_DE_MARGEN.ENTRE_PISO_Y_OBJETIVO).toBe("ambar");
    expect(TONO_NIVEL_DE_MARGEN.BAJO_PISO).toBe("rojo");
  });

  it("el texto de aprobación en cada tramo", () => {
    expect(textoDeAprobacion(pasosDeAprobacion(0, 0.3))).toBe("Sin aprobación");
    expect(textoDeAprobacion(pasosDeAprobacion(3, 0.3))).toBe("1 nivel");
    expect(textoDeAprobacion(pasosDeAprobacion(8, 0.3))).toBe("2 niveles");
  });

  it("«necesita 132 · disponibles 220» y un producto que no alcanza va en rojo", () => {
    const { filas, porcentaje } = disponibilidadDeLineas(
      [unaLinea(unProducto({ id: "a" }), 132), unaLinea(unProducto({ id: "b" }), 50)],
      new Map([
        ["a", { enBase: 300, comprometidos: 80 }],
        ["b", { enBase: 40, comprometidos: 0 }],
      ]),
    );
    expect(textoDeDisponibilidad(filas[0])).toBe("necesita 132 · disponibles 220");
    expect(tonoDeDisponibilidad(filas[0])).toBe("verde");
    expect(tonoDeDisponibilidad(filas[1])).toBe("rojo");
    expect(porcentaje).toBe(0.5);
  });

  it("una línea no inventariable no aparece y cuenta como disponible", () => {
    const { filas, porcentaje } = disponibilidadDeLineas(
      [
        unaLinea(unProducto({ id: "a" }), 10),
        unaLinea(unProducto({ id: "srv", inventariable: false }), 1),
      ],
      new Map([["a", { enBase: 0, comprometidos: 0 }]]),
    );
    expect(filas.map((f) => f.productoId)).toEqual(["a"]);
    expect(porcentaje).toBe(0.5);
  });

  it("el estado de la aprobación: sin solicitar, pendiente de cada nivel, rechazada y autorizada", () => {
    const pasos = [{ ...PASO_GERENTE_COTIZADOR }, { ...PASO_DIRECCION_COTIZADOR }];
    expect(estadoDeAprobacionVisible(undefined, true, false).etiqueta).toBe(
      "Sin solicitar",
    );
    const pendiente = unaAutorizacion({ pasos });
    expect(estadoDeAprobacionVisible(pendiente, true, false).etiqueta).toBe(
      "Pendiente del Gerente comercial",
    );
    const segundo = unaAutorizacion({
      pasos: [{ ...pasos[0], decision: "AUTORIZAR" }, pasos[1]],
    });
    expect(estadoDeAprobacionVisible(segundo, true, false).etiqueta).toBe(
      "Pendiente de Dirección comercial",
    );
    const rechazada = unaAutorizacion({
      estado: "RECHAZADA",
      pasos: [{ ...pasos[0], decision: "RECHAZAR", comentario: "Margen muy bajo" }],
    });
    expect(estadoDeAprobacionVisible(rechazada, true, false)).toMatchObject({
      etiqueta: "Rechazada",
      detalle: "Margen muy bajo",
    });
    expect(estadoDeAprobacionVisible(undefined, true, true).etiqueta).toBe("Autorizada");
    expect(estadoDeAprobacionVisible(undefined, false, true).etiqueta).toBe(
      "Sin aprobación",
    );
  });
});
