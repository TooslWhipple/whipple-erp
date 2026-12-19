import { describe, expect, it } from "vitest";

import { alertasGuiasSinFoto, alertasPedidosRetrasados } from "./alertas-abasto";
import { unaOrden, unSeguimiento } from "./dominio/fixtures-abasto";
import type { LlegadaDeOrden } from "./dominio/llegadas";

const HOY = "2026-12-15";

function unaLlegada(parcial: Partial<LlegadaDeOrden> = {}): LlegadaDeOrden {
  return {
    id: "lle-1",
    ordenId: "ord-1",
    llegoEn: "2026-12-13T17:40:00",
    registradaPor: "usr-1",
    fotosGuia: [],
    fotosPermisos: [],
    permisosNoAplican: false,
    sucursalId: "suc-002",
    creadoEn: "2026-12-13T17:40:00",
    actualizadoEn: "2026-12-13T17:40:00",
    ...parcial,
  };
}

describe("pedidos retrasados", () => {
  it("3 días de retraso dan ATENCION y 8 dan URGENTE, con su ruta y permiso", () => {
    const alertas = alertasPedidosRetrasados(
      [unaOrden({ id: "ord-3" }), unaOrden({ id: "ord-8" })],
      [
        unSeguimiento({
          ordenId: "ord-3",
          fechaComprometida: "2026-12-12",
          eta: "2026-12-14",
        }),
        unSeguimiento({
          ordenId: "ord-8",
          fechaComprometida: "2026-12-07",
          eta: "2026-12-10",
        }),
      ],
      HOY,
    );
    expect(alertas.map((a) => [a.id, a.severidad])).toEqual([
      ["compras.pedido-retrasado:ord-3", "ATENCION"],
      ["compras.pedido-retrasado:ord-8", "URGENTE"],
    ]);
    expect(alertas[0]).toMatchObject({
      ruta: "/compras/pedidos?id=ord-3",
      permiso: "compras.pedidos.ver",
      sucursalId: "suc-001",
    });
  });

  it("un pedido recibido o sin retraso no alerta", () => {
    const recibida = unaOrden({
      id: "ord-r",
      partidas: [{ ...unaOrden().partidas[0], cantidadRecibida: 10 }],
    });
    expect(
      alertasPedidosRetrasados(
        [recibida, unaOrden({ id: "ord-a" })],
        [
          unSeguimiento({ ordenId: "ord-r", fechaComprometida: "2026-12-01" }),
          unSeguimiento({
            ordenId: "ord-a",
            fechaComprometida: "2026-12-20",
            eta: "2026-12-20",
          }),
        ],
        HOY,
      ),
    ).toEqual([]);
  });

  it("una orden sin seguimiento con su fecha de entrega vencida también alerta", () => {
    const alertas = alertasPedidosRetrasados(
      [unaOrden({ id: "ord-s", fechaEntrega: "2026-12-10" })],
      [],
      HOY,
    );
    expect(alertas.map((a) => [a.id, a.severidad])).toEqual([
      ["compras.pedido-retrasado:ord-s", "ATENCION"],
    ]);
  });
});

describe("guía sin foto", () => {
  const ordenes = [unaOrden()];

  it("una llegada sin guía de 2 días alerta; con guía o de hoy no", () => {
    const alertas = alertasGuiasSinFoto(
      [
        unaLlegada(),
        unaLlegada({ id: "lle-hoy", llegoEn: `${HOY}T08:00:00` }),
        unaLlegada({
          id: "lle-guia",
          fotosGuia: [
            {
              id: "arc-1",
              nombre: "guia.jpg",
              tipo: "image/jpeg",
              tamano: 10,
              origen: "SUBIDO",
              creadoEn: "2026-12-13T18:00:00",
            },
          ],
        }),
      ],
      ordenes,
      HOY,
    );
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({
      id: "compras.guia-sin-foto:lle-1",
      severidad: "ATENCION",
      ruta: "/compras/llegadas?id=ord-1",
      permiso: "compras.llegadas.ver",
      sucursalId: "suc-002",
    });
    expect(alertas[0].titulo).toContain("OC-2026-0001");
  });
});
