import { describe, expect, it } from "vitest";

import type { ArchivoAdjunto } from "@/nucleo/archivos";

import { unaOrden } from "./fixtures-abasto";
import {
  estadoDeLlegada,
  llegadasSinGuia,
  ordenesPendientesDeLlegar,
  pasoActual,
  puedeConfirmar,
  textoDeLlegada,
  type LlegadaDeOrden,
} from "./llegadas";

const HOY = "2026-12-07";

const FOTO: ArchivoAdjunto = {
  id: "arc-1",
  nombre: "guia.jpg",
  tipo: "image/jpeg",
  tamano: 1000,
  origen: "SUBIDO",
  creadoEn: "2026-12-07T10:00:00-06:00",
};

function unaLlegada(parcial: Partial<LlegadaDeOrden> = {}): LlegadaDeOrden {
  return {
    id: "lle-1",
    ordenId: "ord-1",
    llegoEn: "2026-12-07T17:40:00-06:00",
    registradaPor: "usr-1",
    fotosGuia: [],
    fotosPermisos: [],
    permisosNoAplican: false,
    sucursalId: "suc-001",
    creadoEn: "2026-12-07T17:40:00-06:00",
    actualizadoEn: "2026-12-07T17:40:00-06:00",
    ...parcial,
  };
}

describe("llegadas", () => {
  it("una orden abierta sin llegada es EN_RUTA y una recibida completa no es pendiente de llegar", () => {
    const recibida = unaOrden({
      id: "ord-2",
      partidas: [{ ...unaOrden().partidas[0], cantidadRecibida: 10 }],
    });
    const pendientes = ordenesPendientesDeLlegar([unaOrden(), recibida], []);
    expect(pendientes.map((p) => [p.orden.id, p.estado])).toEqual([["ord-1", "EN_RUTA"]]);
    expect(estadoDeLlegada(unaLlegada())).toBe("LLEGO");
    expect(textoDeLlegada(unaLlegada())).toBe("Llegó · 17:40");
    expect(textoDeLlegada(undefined)).toBe("En ruta");
  });

  it("confirmar sin foto de guía se rechaza; con guía y «permisos no aplican» se puede", () => {
    expect(puedeConfirmar(unaLlegada())).toBe(false);
    expect(pasoActual(unaLlegada())).toBe(2);
    expect(puedeConfirmar(unaLlegada({ fotosGuia: [FOTO] }))).toBe(false);
    expect(pasoActual(unaLlegada({ fotosGuia: [FOTO] }))).toBe(3);
    const lista = unaLlegada({ fotosGuia: [FOTO], permisosNoAplican: true });
    expect(puedeConfirmar(lista)).toBe(true);
    expect(pasoActual(lista)).toBe(4);
    expect(pasoActual(undefined)).toBe(1);
    expect(puedeConfirmar(undefined)).toBe(false);
  });

  it("una llegada de hace 2 días sin guía sale en llegadasSinGuia con 1 día y una de hoy no", () => {
    const vieja = unaLlegada({ id: "lle-2", llegoEn: "2026-12-05T09:00:00-06:00" });
    expect(llegadasSinGuia([vieja, unaLlegada()], HOY, 1).map((l) => l.id)).toEqual([
      "lle-2",
    ]);
    expect(llegadasSinGuia([{ ...vieja, fotosGuia: [FOTO] }], HOY, 1)).toEqual([]);
  });
});
