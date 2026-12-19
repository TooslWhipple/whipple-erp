import { describe, expect, it } from "vitest";

import { crearParada, crearRuta } from "../../dominio/fixtures";
import type { EstadoParada, RutaDeReparto } from "../../dominio/tipos";
import { ETIQUETA_SIGUIENTE_PASO, modeloDeReparto } from "./agregados";

const PEDIDO = {
  id: "ped-2",
  folio: "PED-2026-0002",
  partidas: [
    {
      descripcion: "Varilla corrugada 3/8",
      cantidad: 4,
      unidad: "PZA" as const,
      precioUnitario: 150,
      descuento: 0,
    },
  ],
};

function reparto(estados: readonly EstadoParada[], parcial: Partial<RutaDeReparto> = {}) {
  return crearRuta({
    tipo: "REPARTO",
    estado: "EN_CURSO",
    paradas: estados.map((estado, i) =>
      crearParada(i + 1, { estado, pedidoId: `ped-${i + 1}` }),
    ),
    ...parcial,
  });
}

function modelo(ruta: RutaDeReparto | undefined) {
  return modeloDeReparto({
    ruta,
    nombreDeCliente: (id) => `Cliente ${id}`,
    pedidos: [PEDIDO],
    entregas: [],
    mensajes: [],
  });
}

describe("modeloDeReparto", () => {
  it("con la primera entregada la tarjeta dice «2 de 3» y sigue «Llegué»", () => {
    const vista = modelo(reparto(["ENTREGADA", "PENDIENTE", "PENDIENTE"]));
    expect(vista?.tarjeta?.titulo).toBe("Siguiente entrega · 2 de 3");
    expect(vista?.tarjeta?.cliente).toBe("Cliente cli-2");
    expect(vista?.tarjeta?.pedido).toBe("PED-2026-0002");
    expect(vista?.tarjeta?.materiales).toEqual([
      { descripcion: "Varilla corrugada 3/8", cantidad: "4 pza" },
    ]);
    expect(vista?.tarjeta?.minutos).toEqual(expect.any(Number));
    expect(vista?.tarjeta?.avisoDeSalida).toBe("PENDIENTE");
    expect(vista?.siguiente).toBe("LLEGAR");
    expect(ETIQUETA_SIGUIENTE_PASO[vista?.siguiente ?? "LLEGAR"]).toBe("Llegué");
    expect(vista?.avance).toBe("1 de 3 entregas");
    expect(vista?.paradas.map((p) => p.actual)).toEqual([false, true, false]);
  });

  it("con la parada en curso sin foto el botón de entregar está bloqueado con su motivo", () => {
    const vista = modelo(reparto(["ENTREGADA", "EN_CURSO", "PENDIENTE"]));
    expect(vista?.siguiente).toBe("ENTREGAR");
    expect(vista?.tarjeta?.entregar).toEqual({
      puede: false,
      motivo: "Faltan la foto de evidencia y la firma de recibido.",
    });
  });

  it("una ruta programada sigue con «Iniciar ruta»", () => {
    expect(modelo(reparto(["PENDIENTE"], { estado: "PROGRAMADA" }))?.siguiente).toBe(
      "INICIAR",
    );
  });

  it("con todas resueltas el botón es «Terminar ruta» y no hay tarjeta", () => {
    const vista = modelo(reparto(["ENTREGADA", "NO_ENTREGADA", "ENTREGADA"]));
    expect(vista?.siguiente).toBe("TERMINAR");
    expect(vista?.tarjeta).toBeNull();
  });

  it("sin ruta devuelve vacío", () => {
    expect(modelo(undefined)).toBeNull();
  });
});
