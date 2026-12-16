import { describe, expect, it } from "vitest";

import { unaOrden } from "../dominio/fixtures-abasto";
import { pasoActual, type LlegadaDeOrden } from "../dominio/llegadas";
import { filasDeLlegadas, tarjetasDeLlegadas } from "./agregados";

const GUIA = {
  id: "arc-1",
  nombre: "guia.jpg",
  tipo: "image/jpeg",
  tamano: 10,
  origen: "SUBIDO" as const,
  creadoEn: "2026-12-07T10:00:00",
};

function unaLlegada(parcial: Partial<LlegadaDeOrden>): LlegadaDeOrden {
  return {
    id: "lle-1",
    ordenId: "ord-1",
    llegoEn: "2026-12-07T17:40:00",
    registradaPor: "usr-1",
    fotosGuia: [],
    fotosPermisos: [],
    permisosNoAplican: false,
    sucursalId: "suc-001",
    creadoEn: "2026-12-07T17:40:00",
    actualizadoEn: "2026-12-07T17:40:00",
    ...parcial,
  };
}

const recibida = unaOrden({
  id: "ord-9",
  partidas: [{ ...unaOrden().partidas[0], cantidadRecibida: 10 }],
});
const ordenes = [
  unaOrden({ id: "ord-1" }),
  unaOrden({ id: "ord-2", folio: "OC-2026-0002" }),
  unaOrden({ id: "ord-3", folio: "OC-2026-0003" }),
  recibida,
];
const llegadas = [
  unaLlegada({}),
  unaLlegada({
    id: "lle-2",
    ordenId: "ord-2",
    fotosGuia: [GUIA],
    permisosNoAplican: true,
    confirmadaEn: "2026-12-07T18:00:00",
  }),
];
const filas = filasDeLlegadas(ordenes, llegadas, [], new Map([["prov-1", "Aceros"]]));

describe("recepción con documentos", () => {
  it("las tarjetas cuentan órdenes en ruta, llegadas sin confirmar y confirmadas", () => {
    expect(tarjetasDeLlegadas(filas)).toEqual({
      enRuta: 1,
      sinConfirmar: 1,
      confirmadas: 1,
    });
  });

  it("la tabla trae solo órdenes abiertas con «Llegó · hora» o «En ruta»", () => {
    expect(filas.map((f) => [f.orden.id, f.texto])).toEqual([
      ["ord-1", "Llegó · 17:40"],
      ["ord-2", "Llegó · 17:40"],
      ["ord-3", "En ruta"],
    ]);
    expect(filas.find((f) => f.orden.id === "ord-9")).toBeUndefined();
  });

  it("el paso habilitado de una llegada sin guía es el 2", () => {
    expect(pasoActual(filas[0].llegada)).toBe(2);
    expect(pasoActual(filas[2].llegada)).toBe(1);
  });
});
