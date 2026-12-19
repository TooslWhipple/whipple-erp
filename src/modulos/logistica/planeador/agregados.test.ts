import { describe, expect, it } from "vitest";

import { formatMoneda } from "@/nucleo/formato";

import { crearRuta, paradasCon } from "../dominio/fixtures";
import { ETIQUETA_ESTADO_RUTA, TONO_ESTADO_RUTA } from "../dominio/tipos";
import { TEXTO_SIN_SENAL, modeloPlaneador, rutaDePin } from "./agregados";

/** El día de `crearRuta`. */
const HOY = "2026-01-01";

function visitas(id: string, hechas: number, total: number, sinSenal = false) {
  return crearRuta({
    id,
    sinSenal,
    paradas: paradasCon([
      ...Array<"VISITADA">(hechas).fill("VISITADA"),
      ...Array<"PENDIENTE">(total - hechas).fill("PENDIENTE"),
    ]),
  });
}

describe("modeloPlaneador", () => {
  it("una ruta de visitas con 7 de 10 hechas va en verde y una sin señal en rojo", () => {
    const modelo = modeloPlaneador({
      rutas: [visitas("r1", 7, 10), visitas("r2", 10, 10, true)],
      unidades: [],
      nombres: { "usr-010": "Andrés Medina Flores" },
      costos: { r1: 156.6 },
      hoy: HOY,
    });
    const [verde, sinSenal] = modelo.asesores;
    expect(verde).toMatchObject({
      avance: "7/10 visitas",
      tono: "verde",
      vendedor: "Andrés Medina Flores",
      costo: formatMoneda(156.6),
    });
    expect(sinSenal).toMatchObject({
      semaforo: TEXTO_SIN_SENAL,
      tono: "rojo",
      sinSenal: true,
    });
    expect(modelo.trayectos.map((t) => t.punteado)).toEqual([false, false]);
    expect(modelo.indicadores).toMatchObject({ rutas: 2, paradas: 20, costo: 156.6 });
  });

  it("las rutas de reparto van punteadas, la elegida resaltada y fuera del panel de asesores", () => {
    const reparto = crearRuta({
      id: "r3",
      tipo: "REPARTO",
      unidadId: "uni-0001",
      operadorId: undefined,
      paradas: paradasCon(["ENTREGADA", "PENDIENTE"]),
    });
    const modelo = modeloPlaneador({
      rutas: [reparto],
      unidades: [
        {
          id: "uni-0001",
          sucursalId: "suc-001",
          clave: "U-03",
          descripcion: "Camioneta",
          placa: "X",
          creadoEn: "",
          actualizadoEn: "",
        },
      ],
      nombres: {},
      costos: {},
      hoy: HOY,
      seleccionadaId: "r3",
    });
    expect(modelo.asesores).toEqual([]);
    expect(modelo.reparto[0]).toMatchObject({
      unidad: "U-03",
      operador: "Sin operador asignado",
      paradas: "1/2 entregas",
    });
    expect(modelo.trayectos[0]).toMatchObject({ punteado: true, resaltado: true });
    expect(modelo.trayectos[0].puntos).toHaveLength(4);
    const pinDeParada = modelo.pines.find((p) => p.valor === "1");
    expect(pinDeParada && rutaDePin(pinDeParada.id)).toBe("r3");
    expect(rutaDePin("base:suc-001")).toBeNull();
  });

  it("una ruta de visitas de un día posterior a hoy va con su estado y no como atrasada", () => {
    const manana = { ...visitas("r4", 0, 3), fecha: "2026-01-02" };
    const modelo = modeloPlaneador({
      rutas: [manana, visitas("r5", 0, 3)],
      unidades: [],
      nombres: {},
      costos: {},
      hoy: HOY,
    });
    const [programada, deHoy] = modelo.asesores;
    expect(programada).toMatchObject({
      tono: TONO_ESTADO_RUTA.PROGRAMADA,
      semaforo: ETIQUETA_ESTADO_RUTA.PROGRAMADA,
    });
    expect(deHoy).toMatchObject({ tono: "rojo", semaforo: "Muy atrasada" });
    expect(modelo.trayectos.map((t) => t.tono)).toEqual([
      TONO_ESTADO_RUTA.PROGRAMADA,
      "rojo",
    ]);
    expect(
      modelo.pines.filter((p) => rutaDePin(p.id) === "r4").map((p) => p.tono),
    ).toEqual(Array(3).fill(TONO_ESTADO_RUTA.PROGRAMADA));
  });

  it("sin rutas las listas quedan vacías", () => {
    const modelo = modeloPlaneador({
      rutas: [],
      unidades: [],
      nombres: {},
      costos: {},
      hoy: HOY,
    });
    expect(modelo).toMatchObject({ asesores: [], reparto: [], pines: [], trayectos: [] });
    expect(modelo.indicadores).toEqual({ rutas: 0, paradas: 0, km: 0, costo: 0 });
  });
});
