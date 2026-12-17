import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { crearParada } from "../../dominio/fixtures";
import { sumarMinutos } from "../../dominio/horario";
import type { EstadoRuta, RutaDeReparto, TipoDeRuta } from "../../dominio/tipos";
import { repoRutas } from "../../datos/repositorios";
import { llegadasPlaneadasDe } from "../../datos/ubicacion";
import { indicadoresDeReparto } from "./indicadores";

/** Días sin rutas sembradas (la semilla vive en el día de prueba y antes). */
const DESDE = "2026-12-20";
const HASTA = "2026-12-24";

let consecutivo = 0;

/**
 * Ruta con una parada entregada por retraso: cada una llega a su hora planeada más el
 * retraso dado, en minutos.
 */
async function rutaConRetrasos(
  retrasos: readonly number[],
  datos: {
    sucursalId?: string;
    fecha?: string;
    tipo?: TipoDeRuta;
    estado?: EstadoRuta;
  } = {},
): Promise<RutaDeReparto> {
  const base = {
    sucursalId: datos.sucursalId ?? "suc-001",
    salida: "09:00",
    paradas: retrasos.map((_, i) =>
      crearParada(i + 1, { clienteId: `cli-000${i + 1}`, pedidoId: `ped-${i + 1}` }),
    ),
  };
  const llegadas = llegadasPlaneadasDe(base);
  return repoRutas.crear({
    ...base,
    folio: `RUT-PRUEBA-${(consecutivo += 1)}`,
    tipo: datos.tipo ?? "REPARTO",
    fecha: datos.fecha ?? DESDE,
    nombre: "Reparto de prueba",
    estado: datos.estado ?? "COMPLETADA",
    paradas: base.paradas.map((p, i) => ({
      ...p,
      estado: "ENTREGADA",
      llegadaReal: sumarMinutos(llegadas[i], retrasos[i]),
    })),
  });
}

describe("indicadoresDeReparto", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("un periodo sin rutas da cero y cero", async () => {
    expect(await indicadoresDeReparto(DESDE, HASTA)).toEqual({ entregas: 0, aTiempo: 0 });
  });

  it("una ruta con tres entregas, una 25 minutos tarde, da 3 entregas y 2 a tiempo", async () => {
    await rutaConRetrasos([0, 25, 5]);
    expect(await indicadoresDeReparto(DESDE, HASTA)).toEqual({ entregas: 3, aTiempo: 2 });
  });

  it("una ruta cancelada, una de visitas y una fuera del periodo no cuentan", async () => {
    await rutaConRetrasos([0, 0, 0], { estado: "CANCELADA" });
    await rutaConRetrasos([0, 0, 0], { tipo: "VISITAS" });
    await rutaConRetrasos([0, 0, 0], { fecha: "2026-12-25" });
    expect(await indicadoresDeReparto(DESDE, HASTA)).toEqual({ entregas: 0, aTiempo: 0 });
  });

  it("las rutas de dos sucursales se suman", async () => {
    await rutaConRetrasos([0, 25, 5]);
    await rutaConRetrasos([0, 0], { sucursalId: "suc-002", fecha: HASTA });
    expect(await indicadoresDeReparto(DESDE, HASTA)).toEqual({ entregas: 5, aTiempo: 4 });
  });
});
