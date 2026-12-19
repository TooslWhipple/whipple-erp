import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { repoRutas } from "./repositorios";
import {
  cancelarRuta,
  cerrarRuta,
  iniciarRuta,
  llegarAParada,
  programarRuta,
  resolverParada,
  type EntradaDeRuta,
} from "./servicios";

/** U-05 de la Matriz; la semilla le deja una ruta el día de la siembra. */
const UNIDAD = "uni-0002";
const OTRO_DIA = "2026-12-09";

function reparto(parcial: Partial<EntradaDeRuta> = {}): EntradaDeRuta {
  return {
    tipo: "REPARTO",
    fecha: OTRO_DIA,
    salida: "10:00",
    unidadId: UNIDAD,
    paradas: [
      { clienteId: "cli-0002", pedidoId: "ped-x1", motivo: "Entrega del pedido PED-X1" },
      { clienteId: "cli-0002", pedidoId: "ped-x2", motivo: "Entrega del pedido PED-X2" },
    ],
    ...parcial,
  };
}

function visitas(parcial: Partial<EntradaDeRuta> = {}): EntradaDeRuta {
  return {
    tipo: "VISITAS",
    fecha: OTRO_DIA,
    salida: "09:00",
    operadorId: "usr-010",
    paradas: [
      { clienteId: "cli-0002", motivo: "Visita de seguimiento" },
      { clienteId: "cli-0006", motivo: "Visita de seguimiento" },
    ],
    ...parcial,
  };
}

describe("servicios de ruta", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("programa una ruta con folio, sucursal y paradas numeradas", async () => {
    const ruta = await programarRuta(reparto());
    expect(ruta).toMatchObject({
      estado: "PROGRAMADA",
      sucursalId: "suc-001",
      nombre: "Reparto U-05",
      folio: expect.stringMatching(/^RUT-2026-\d{4}$/),
    });
    expect(ruta.paradas.map((p) => [p.id, p.orden, p.estado])).toEqual([
      ["p-1", 1, "PENDIENTE"],
      ["p-2", 2, "PENDIENTE"],
    ]);
  });

  it("rechaza reparto sin unidad, pedido repetido, unidad ocupada y sin paradas", async () => {
    await expect(programarRuta(reparto({ unidadId: undefined }))).rejects.toThrow(
      /unidad/,
    );
    await expect(
      programarRuta(
        reparto({
          paradas: [
            { clienteId: "cli-0002", pedidoId: "ped-x1", motivo: "a" },
            { clienteId: "cli-0006", pedidoId: "ped-x1", motivo: "b" },
          ],
        }),
      ),
    ).rejects.toThrow(/repetirse/);
    await programarRuta(reparto());
    await expect(
      programarRuta(
        reparto({
          paradas: [{ clienteId: "cli-0006", pedidoId: "ped-x9", motivo: "c" }],
        }),
      ),
    ).rejects.toThrow(/otra ruta ese día/);
    await expect(programarRuta(visitas({ paradas: [] }))).rejects.toThrow(
      /al menos una parada/,
    );
  });

  it("un cliente repetido en visitas falla y sin sucursal activa no se programa", async () => {
    await expect(
      programarRuta(
        visitas({
          paradas: [
            { clienteId: "cli-0002", motivo: "a" },
            { clienteId: "cli-0002", motivo: "b" },
          ],
        }),
      ),
    ).rejects.toThrow(/cliente no puede repetirse/);
    prepararDatosDePrueba({ sucursalActivaId: null });
    await expect(programarRuta(visitas())).rejects.toThrow(
      "Selecciona una sucursal para operar.",
    );
  });

  it("una ruta programada pasa a EN_CURSO al iniciarla y no se inicia dos veces", async () => {
    const ruta = await programarRuta(reparto());
    const iniciada = await iniciarRuta(ruta.id);
    expect(iniciada).toMatchObject({ estado: "EN_CURSO", salidaReal: "10:00" });
    await expect(iniciarRuta(ruta.id)).rejects.toBeInstanceOf(ErrorDeNegocio);
  });

  it("resolver la primera parada de una ruta de visitas programada la inicia sola", async () => {
    const ruta = await programarRuta(visitas());
    const resuelta = await resolverParada(ruta.id, "p-1", "VISITADA");
    expect(resuelta.estado).toBe("EN_CURSO");
    expect(resuelta.paradas[0]).toMatchObject({
      estado: "VISITADA",
      llegadaReal: "10:00",
    });
  });

  it("valida el resultado de cada tipo y el motivo de la no entrega", async () => {
    const ruta = await programarRuta(reparto());
    await expect(resolverParada(ruta.id, "p-1", "ENTREGADA")).rejects.toThrow(
      /no está en curso/,
    );
    await iniciarRuta(ruta.id);
    await expect(resolverParada(ruta.id, "p-1", "NO_ENTREGADA")).rejects.toThrow(
      /por qué/,
    );
    await expect(resolverParada(ruta.id, "p-1", "VISITADA")).rejects.toThrow(/reparto/);
    const llegada = await llegarAParada(ruta.id, "p-1");
    expect(llegada.paradas[0].estado).toBe("EN_CURSO");
  });

  it("cerrar exige todo resuelto: con una no entregada queda incompleta y con todas entregadas completa", async () => {
    const incompleta = await programarRuta(reparto());
    await iniciarRuta(incompleta.id);
    await resolverParada(incompleta.id, "p-1", "ENTREGADA");
    await expect(cerrarRuta(incompleta.id)).rejects.toThrow(/Resuelve todas/);
    await resolverParada(incompleta.id, "p-2", "NO_ENTREGADA", "Cerrado");
    expect((await cerrarRuta(incompleta.id)).estado).toBe("INCOMPLETA");

    const completa = await programarRuta(
      reparto({
        fecha: "2026-12-10",
        paradas: [{ clienteId: "cli-0006", pedidoId: "ped-x3", motivo: "a" }],
      }),
    );
    await iniciarRuta(completa.id);
    await resolverParada(completa.id, "p-1", "ENTREGADA");
    const cerrada = await cerrarRuta(completa.id);
    expect(cerrada.estado).toBe("COMPLETADA");
    await expect(cancelarRuta(cerrada.id)).rejects.toThrow(/programada o en curso/);
  });

  it("un pedido no entregado puede ir en otra ruta; uno pendiente no", async () => {
    const primera = await programarRuta(reparto());
    await expect(programarRuta(reparto({ fecha: "2026-12-10" }))).rejects.toThrow(
      /ya está en otra ruta/,
    );
    await iniciarRuta(primera.id);
    await resolverParada(primera.id, "p-1", "NO_ENTREGADA", "Sin acceso");
    await resolverParada(primera.id, "p-2", "ENTREGADA");
    const segunda = await programarRuta(
      reparto({
        fecha: "2026-12-10",
        paradas: [{ clienteId: "cli-0002", pedidoId: "ped-x1", motivo: "a" }],
      }),
    );
    expect(segunda.paradas).toHaveLength(1);
    expect((await repoRutas.obtener(segunda.id))?.estado).toBe("PROGRAMADA");
  });

  it("un pedido entregado en una ruta que después se canceló no se vuelve a programar", async () => {
    const primera = await programarRuta(reparto());
    await iniciarRuta(primera.id);
    await resolverParada(primera.id, "p-1", "ENTREGADA");
    await cancelarRuta(primera.id);
    await expect(
      programarRuta(
        reparto({
          fecha: "2026-12-10",
          paradas: [{ clienteId: "cli-0002", pedidoId: "ped-x1", motivo: "a" }],
        }),
      ),
    ).rejects.toThrow(/ya está en otra ruta/);
    const libre = await programarRuta(
      reparto({
        fecha: "2026-12-10",
        paradas: [{ clienteId: "cli-0002", pedidoId: "ped-x2", motivo: "b" }],
      }),
    );
    expect(libre.estado).toBe("PROGRAMADA");
  });

  it("sin ubicación de la sucursal activa no se programa", async () => {
    prepararDatosDePrueba({ sucursalActivaId: "suc-sin-mapa" });
    await expect(programarRuta(visitas())).rejects.toThrow(
      "La sucursal no tiene ubicación en el mapa.",
    );
  });

  it("cancela una ruta en curso", async () => {
    const ruta = await programarRuta(reparto());
    await iniciarRuta(ruta.id);
    expect((await cancelarRuta(ruta.id)).estado).toBe("CANCELADA");
  });
});
