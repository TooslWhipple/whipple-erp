import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";

import type { Cliente } from "../dominio/tipos";
import { alertasClientesEnRiesgo, alertasDeCliente360 } from "./alertas";
import type { FichaDeCliente } from "./dominio/ficha";

const HOY = "2026-12-07";
const solucionesOriginales = storeConfiguracion.getState().solucionesActivas;

function ficha(id: string, cambios: Partial<FichaDeCliente>): FichaDeCliente {
  const cliente: Cliente = {
    id,
    nombre: `Cliente ${id}`,
    rfc: "GDE200101AB1",
    tipoPersona: "MORAL",
    diasCredito: 0,
    activo: true,
    creadoEn: "2025-01-01T10:00:00",
    actualizadoEn: "2025-01-01T10:00:00",
  };
  return {
    cliente,
    clase: "A",
    montoHistorico: 100,
    compras: 2,
    ultimoContacto: null,
    diasSinContacto: 35,
    recompra: null,
    situacion: "EN_RIESGO",
    motivos: ["35 días sin contacto (el tope es 30)"],
    tieneCrucesPorRevisar: false,
    identidadVerificada: true,
    ...cambios,
  };
}

beforeEach(() => prepararDatosDePrueba());
afterEach(() => storeConfiguracion.setState({ solucionesActivas: solucionesOriginales }));

describe("alertas de Cliente 360", () => {
  it("con tres fichas en riesgo genera tres alertas ATENCION con la ruta de su ficha", () => {
    const alertas = alertasClientesEnRiesgo(
      [
        ficha("cli-1", {}),
        ficha("cli-2", { motivos: ["Sin contacto registrado"] }),
        ficha("cli-3", { motivos: ["Recompra atrasada 20 días"] }),
        ficha("cli-4", { situacion: "AL_DIA", motivos: [] }),
      ],
      HOY,
    );
    expect(alertas).toHaveLength(3);
    expect(alertas[0]).toMatchObject({
      id: "catalogos.cliente-en-riesgo:cli-1",
      regla: "catalogos.cliente-en-riesgo",
      severidad: "ATENCION",
      ruta: "/catalogos/cliente-360/cli-1",
      permiso: "catalogos.cliente-360.ver",
      detalle: "35 días sin contacto (el tope es 30).",
    });
  });

  it("una ficha al día no genera ninguna", () => {
    expect(
      alertasClientesEnRiesgo(
        [ficha("cli-1", { situacion: "AL_DIA", motivos: [] })],
        HOY,
      ),
    ).toEqual([]);
  });

  it("con cliente-360 apagada devuelve una lista vacía, y prendida trae las de la demo", async () => {
    storeConfiguracion.setState({
      solucionesActivas: solucionesOriginales.filter((id) => id !== "cliente-360"),
    });
    expect(await alertasDeCliente360()).toEqual([]);
    storeConfiguracion.setState({
      solucionesActivas: [
        ...solucionesOriginales.filter((id) => id !== "cliente-360"),
        "cliente-360",
      ],
    });
    expect((await alertasDeCliente360()).length).toBeGreaterThanOrEqual(3);
  });
});
