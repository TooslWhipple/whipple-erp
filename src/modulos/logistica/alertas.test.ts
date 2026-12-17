import { describe, expect, it } from "vitest";

import { alertasUnidadEnRiesgo } from "./alertas";
import { crearParada, crearRuta } from "./dominio/fixtures";
import type { EstadoRuta, RutaDeReparto, TipoDeRuta } from "./dominio/tipos";

const HOY = "2026-01-01";
const LLEGADAS = ["10:00", "10:40"];

function ruta(
  id: string,
  llegadaReal: string,
  estado: EstadoRuta = "EN_CURSO",
  tipo: TipoDeRuta = "REPARTO",
): RutaDeReparto {
  return crearRuta({
    id,
    tipo,
    estado,
    fecha: HOY,
    unidadId: "uni-0001",
    paradas: [crearParada(1, { estado: "ENTREGADA", llegadaReal }), crearParada(2)],
  });
}

const UNIDADES = [
  {
    id: "uni-0001",
    sucursalId: "suc-001",
    clave: "U-03",
    descripcion: "Camioneta",
    placa: "X",
    creadoEn: "",
    actualizadoEn: "",
  },
];

const alertas = (rutas: RutaDeReparto[]) =>
  alertasUnidadEnRiesgo(rutas, UNIDADES, HOY, () => LLEGADAS);

describe("alertas de logística", () => {
  it("una ruta en riesgo da una alerta ATENCION que lleva al monitor", () => {
    const [alerta] = alertas([ruta("r1", "10:15")]);
    expect(alerta).toMatchObject({
      id: "logistica.unidad-en-riesgo:r1",
      severidad: "ATENCION",
      ruta: "/logistica/monitor",
      permiso: "logistica.monitor.ver",
      titulo: "U-03 va 15 minutos atrasada",
    });
  });

  it("con más del doble de la tolerancia es URGENTE", () => {
    expect(alertas([ruta("r1", "10:25")])[0].severidad).toBe("URGENTE");
  });

  it("a tiempo, programada, cancelada, de visitas o de otro día no dan alerta", () => {
    expect(
      alertas([
        ruta("a-tiempo", "10:05"),
        ruta("programada", "10:30", "PROGRAMADA"),
        ruta("cancelada", "10:30", "CANCELADA"),
        ruta("visitas", "10:30", "EN_CURSO", "VISITAS"),
        { ...ruta("ayer", "10:30"), fecha: "2025-12-31" },
      ]),
    ).toEqual([]);
  });
});
