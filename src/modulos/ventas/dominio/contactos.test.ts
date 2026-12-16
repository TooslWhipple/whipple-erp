import { describe, expect, it } from "vitest";

import type { AvisoWhatsapp } from "./avisos";
import {
  diasSinContactoDeCliente,
  fechasDeContacto,
  ultimoContactoDeCliente,
  type FuentesDeContacto,
} from "./contactos";

const HOY = "2026-12-07";

function aviso(
  cambios: Partial<Pick<AvisoWhatsapp, "clienteId" | "estado" | "enviadoEn">>,
): Pick<AvisoWhatsapp, "clienteId" | "estado" | "enviadoEn"> {
  return { clienteId: "cli-0001", estado: "ENVIADO", ...cambios };
}

const FUENTES: FuentesDeContacto = {
  contactos: [
    { clienteId: "cli-0001", fecha: "2026-11-02" },
    { clienteId: "cli-0002", fecha: "2026-12-06" },
  ],
  prospectos: [
    {
      clienteId: "cli-0001",
      actividad: [{ fecha: "2026-11-15", tipo: "LLAMADA", nota: "Llamada" }],
    },
    {
      actividad: [{ fecha: "2026-12-05", tipo: "VISITA", nota: "Sin cliente" }],
    },
  ],
  avisos: [
    aviso({ enviadoEn: "2026-11-20T09:00:00" }),
    aviso({ estado: "BORRADOR" }),
    aviso({ estado: "DESCARTADO", enviadoEn: "2026-12-01T09:00:00" }),
  ],
};

describe("contactos con el cliente", () => {
  it("el último contacto es el más reciente entre contactos, prospectos ligados y avisos enviados", () => {
    const fechas = fechasDeContacto("cli-0001", FUENTES);
    expect([...fechas].sort()).toEqual(["2026-11-02", "2026-11-15", "2026-11-20"]);
    expect(ultimoContactoDeCliente(fechas)).toBe("2026-11-20");
    expect(diasSinContactoDeCliente("2026-11-20", HOY)).toBe(17);
  });

  it("los borradores y los descartados no cuentan como contacto", () => {
    const soloAvisos = fechasDeContacto("cli-0001", {
      contactos: [],
      prospectos: [],
      avisos: [aviso({ estado: "BORRADOR" }), aviso({ estado: "DESCARTADO" })],
    });
    expect(soloAvisos).toEqual([]);
  });

  it("sin fechas no hay contacto", () => {
    expect(ultimoContactoDeCliente([])).toBeNull();
    expect(diasSinContactoDeCliente(null, HOY)).toBeNull();
    expect(fechasDeContacto("cli-0099", FUENTES)).toEqual([]);
  });
});
