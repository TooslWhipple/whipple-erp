import { describe, expect, it } from "vitest";

import { semillaEspacios, semillaContratosDeOficina } from "@/modulos/espacios";
import { semillaContratos, semillaLocales, semillaPlazas } from "@/modulos/inmuebles";
import { ID_CLIENTE_DEMO_DEL_PORTAL } from "@/nucleo/sesion/semilla";

import { localesDelCliente, oficinasDelCliente, sedesDelCliente } from "./inmuebles";

const HOY = "2026-12-07";
const SEDES = [
  {
    id: "sed-0001",
    sucursalId: "suc-001",
    nombre: "Corporativo Monterrey",
    ciudad: "Monterrey",
    pisos: [],
    creadoEn: HOY,
    actualizadoEn: HOY,
  },
];

describe("inmuebles del cliente", () => {
  const contratos = semillaContratos(HOY);

  it("los locales con contrato vigente del cliente, con su plaza y sin precios internos", () => {
    const locales = localesDelCliente(
      ID_CLIENTE_DEMO_DEL_PORTAL,
      semillaLocales(HOY),
      contratos,
      semillaPlazas(HOY),
      HOY,
    );
    expect(locales.length).toBeGreaterThan(0);
    for (const local of locales) {
      const contrato = contratos.find(
        (c) => c.localId === local.localId && c.estado === "VIGENTE",
      );
      expect(contrato?.clienteId).toBe(ID_CLIENTE_DEMO_DEL_PORTAL);
      expect(local.rentaMensual).toBe(contrato?.rentaMensual);
      expect(local.lugar).toMatch(/ · Local /);
      expect(Object.keys(local)).not.toContain("precioMinimo");
    }
  });

  it("las oficinas con contrato vigente del cliente y la sede donde reserva", () => {
    const espacios = semillaEspacios(HOY);
    const oficinas = oficinasDelCliente(
      ID_CLIENTE_DEMO_DEL_PORTAL,
      espacios,
      semillaContratosDeOficina(HOY),
      SEDES,
      HOY,
    );
    expect(oficinas).toEqual([
      expect.objectContaining({
        tipo: "OFICINA",
        espacioId: "esp-0002",
        lugar: "Corporativo Monterrey · Oficina 102",
      }),
    ]);
    expect([...sedesDelCliente(oficinas, espacios)]).toEqual(["sed-0001"]);
  });

  it("un cliente sin contratos no tiene inmuebles", () => {
    expect(
      oficinasDelCliente(
        "cli-9999",
        semillaEspacios(HOY),
        semillaContratosDeOficina(HOY),
        SEDES,
        HOY,
      ),
    ).toEqual([]);
  });
});
