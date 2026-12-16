import { describe, expect, it } from "vitest";

import {
  PLANTILLAS_POR_OMISION,
  borradorAbiertoDe,
  cuerpoDeAviso,
  hayBorradorAbierto,
  motivoSinEnvio,
  variablesNoPermitidas,
  type AvisoWhatsapp,
  type EventoDeAviso,
} from "./avisos";

function plantilla(evento: EventoDeAviso) {
  const encontrada = PLANTILLAS_POR_OMISION.find((p) => p.evento === evento);
  if (!encontrada) throw new Error(`Falta la plantilla de ${evento}.`);
  return encontrada;
}

function aviso(cambios: Partial<AvisoWhatsapp> = {}): AvisoWhatsapp {
  return {
    id: "avi-0001",
    sucursalId: "suc-001",
    evento: "COTIZACION",
    estado: "BORRADOR",
    origen: { tipo: "COTIZACION", id: "cot-0001", folio: "COT-2026-0001" },
    clienteId: "cli-0001",
    destinatario: "Constructora del Norte",
    telefono: "81 5555 1234",
    cuerpo: "Hola, le comparto la cotización.",
    vendedorId: "usr-010",
    creadoEn: "2026-12-07T10:00:00",
    actualizadoEn: "2026-12-07T10:00:00",
    ...cambios,
  };
}

describe("cuerpoDeAviso", () => {
  it("la plantilla de cotización trae el folio y el importe formateado, sin variables sueltas", () => {
    const texto = cuerpoDeAviso(plantilla("COTIZACION"), {
      cliente: "Constructora del Norte",
      vendedor: "Ana López",
      folio: "COT-4830",
      total: 12_500,
      vigencia: "2026-12-20",
    });
    expect(texto).toContain("COT-4830");
    expect(texto).toContain("$12,500.00");
    expect(texto).not.toMatch(/\{\{/);
  });

  it("un pedido sin fecha de entrega dice «por confirmar»", () => {
    const texto = cuerpoDeAviso(plantilla("PEDIDO_CREADO"), {
      cliente: "Constructora del Norte",
      vendedor: "Ana López",
      folio: "PED-2026-0001",
      total: 5_000,
    });
    expect(texto).toContain("por confirmar");
    expect(texto).not.toMatch(/\{\{/);
  });

  it("la plantilla de seguimiento solo con cliente y vendedor no deja variables sin reemplazar", () => {
    const texto = cuerpoDeAviso(plantilla("SEGUIMIENTO"), {
      cliente: "Constructora del Norte",
      vendedor: "Ana López",
    });
    expect(texto).not.toMatch(/\{\{/);
  });

  it("cada plantilla usa solo las variables de su evento", () => {
    for (const { evento, cuerpo } of PLANTILLAS_POR_OMISION) {
      expect(variablesNoPermitidas(evento, cuerpo)).toEqual([]);
    }
    expect(variablesNoPermitidas("SEGUIMIENTO", "Hola {{cliente}}, {{folio}}")).toEqual([
      "folio",
    ]);
  });
});

describe("motivoSinEnvio", () => {
  it("un borrador con cuerpo y teléfono se puede enviar", () => {
    expect(motivoSinEnvio(aviso())).toBeNull();
  });

  it("dice el motivo si falta el teléfono o el aviso ya se envió", () => {
    expect(motivoSinEnvio(aviso({ telefono: undefined }))).toMatch(
      /Teléfono no capturado/,
    );
    expect(motivoSinEnvio(aviso({ estado: "ENVIADO" }))).toBe("El aviso ya se envió.");
    expect(motivoSinEnvio(aviso({ cuerpo: "  " }))).toBe("Escribe el texto del aviso.");
    expect(motivoSinEnvio(aviso({ cuerpo: "Hola {{cliente}}" }))).toMatch(/cliente/);
  });
});

describe("hayBorradorAbierto", () => {
  it("ignora los enviados y los descartados", () => {
    const avisos = [aviso({ estado: "ENVIADO" }), aviso({ estado: "DESCARTADO" })];
    expect(hayBorradorAbierto(avisos, "COTIZACION", "cot-0001")).toBe(false);
    expect(hayBorradorAbierto([...avisos, aviso()], "COTIZACION", "cot-0001")).toBe(true);
    expect(hayBorradorAbierto([aviso()], "SEGUIMIENTO", "cot-0001")).toBe(false);
  });

  it("borradorAbiertoDe devuelve el borrador mismo, no solo si existe", () => {
    const abierto = aviso({ id: "avi-0002" });
    const avisos = [aviso({ id: "avi-0001", estado: "ENVIADO" }), abierto];
    expect(borradorAbiertoDe(avisos, "COTIZACION", "cot-0001")).toBe(abierto);
    expect(borradorAbiertoDe(avisos, "COTIZACION", "cot-0002")).toBeUndefined();
  });
});
