import { describe, expect, it } from "vitest";

import { cicloDeRecompra, type FacturacionDeCliente } from "@/modulos/ventas";
import { sumarDias } from "@/nucleo/fechas";

import type { Cliente } from "../../dominio/tipos";
import { armarFichas, clasificarClientes, situacionDeCliente } from "./ficha";

const HOY = "2026-12-07";

function cliente(id: string, cambios: Partial<Cliente> = {}): Cliente {
  return {
    id,
    nombre: `Cliente ${id}`,
    rfc: "GDE200101AB1",
    tipoPersona: "MORAL",
    diasCredito: 30,
    activo: true,
    creadoEn: "2025-01-01T10:00:00",
    actualizadoEn: "2025-01-01T10:00:00",
    ...cambios,
  };
}

function facturacion(
  clienteId: string,
  facturado: number,
  pedidos = 0,
): FacturacionDeCliente {
  return {
    clienteId,
    facturado,
    facturas: facturado > 0 ? 3 : 0,
    pedidos,
    variacionMensual: 0,
    variacionTrimestral: 0,
  };
}

describe("clasificarClientes", () => {
  it("700, 200 y 100 dan A, B y C; sin monto es Sin historial", () => {
    const clases = clasificarClientes(
      new Map([
        ["cli-1", 700],
        ["cli-2", 200],
        ["cli-3", 100],
        ["cli-4", 0],
      ]),
    );
    expect(clases.get("cli-1")).toBe("A");
    expect(clases.get("cli-2")).toBe("B");
    expect(clases.get("cli-3")).toBe("C");
    expect(clases.get("cli-4")).toBe("SIN_HISTORIAL");
  });
});

describe("situacionDeCliente", () => {
  const enCiclo = cicloDeRecompra([sumarDias(HOY, -100), sumarDias(HOY, -10)], HOY);

  it("con compras y sin contacto registrado está en riesgo", () => {
    expect(
      situacionDeCliente({
        activo: true,
        compras: 2,
        diasSinContacto: null,
        recompra: null,
      }),
    ).toEqual({ situacion: "EN_RIESGO", motivos: ["Sin contacto registrado"] });
  });

  it("con 35 días sin contacto está en riesgo con ese motivo", () => {
    const { situacion, motivos } = situacionDeCliente({
      activo: true,
      compras: 2,
      diasSinContacto: 35,
      recompra: enCiclo,
    });
    expect(situacion).toBe("EN_RIESGO");
    expect(motivos[0]).toContain("35 días sin contacto");
  });

  it("con 10 días y la recompra en ciclo está al día", () => {
    expect(enCiclo?.estado).toBe("EN_CICLO");
    expect(
      situacionDeCliente({
        activo: true,
        compras: 2,
        diasSinContacto: 10,
        recompra: enCiclo,
      }).situacion,
    ).toBe("AL_DIA");
  });

  it("con la recompra atrasada está en riesgo", () => {
    const atrasada = cicloDeRecompra([sumarDias(HOY, -200), sumarDias(HOY, -140)], HOY);
    expect(
      situacionDeCliente({
        activo: true,
        compras: 2,
        diasSinContacto: 5,
        recompra: atrasada,
      }).motivos,
    ).toEqual([expect.stringContaining("Recompra atrasada")]);
  });

  it("uno inactivo nunca está en riesgo", () => {
    expect(
      situacionDeCliente({
        activo: false,
        compras: 2,
        diasSinContacto: null,
        recompra: null,
      }).situacion,
    ).not.toBe("EN_RIESGO");
  });
});

describe("armarFichas", () => {
  it("uno sin compras o con pedidos y sin facturas es Sin historial", () => {
    const fichas = armarFichas(
      {
        clientes: [cliente("cli-1"), cliente("cli-2"), cliente("cli-3")],
        facturacion: [facturacion("cli-1", 500), facturacion("cli-2", 0, 1_200)],
        facturas: [],
        contactos: [],
        prospectos: [],
        avisos: [],
        cruces: [],
      },
      HOY,
    );
    expect(fichas.map((f) => [f.clase, f.situacion])).toEqual([
      ["A", "EN_RIESGO"],
      ["SIN_HISTORIAL", "SIN_HISTORIAL"],
      ["SIN_HISTORIAL", "SIN_HISTORIAL"],
    ]);
    expect(fichas[0].motivos).toEqual(["Sin contacto registrado"]);
    expect(fichas[0].identidadVerificada).toBe(true);
  });

  it("toma el último contacto, la recompra y los cruces por revisar", () => {
    const [ficha] = armarFichas(
      {
        clientes: [cliente("cli-1")],
        facturacion: [facturacion("cli-1", 500)],
        facturas: [
          { clienteId: "cli-1", fecha: sumarDias(HOY, -100), estado: "VIGENTE" },
          { clienteId: "cli-1", fecha: sumarDias(HOY, -10), estado: "VIGENTE" },
          { clienteId: "cli-1", fecha: sumarDias(HOY, -5), estado: "CANCELADA" },
        ],
        contactos: [
          {
            id: "con-1",
            clienteId: "cli-1",
            fecha: sumarDias(HOY, -19),
            tipo: "LLAMADA",
            nota: "Llamada",
            vendedorId: "usr-010",
            creadoEn: "2026-11-18T10:00:00",
            actualizadoEn: "2026-11-18T10:00:00",
          },
        ],
        prospectos: [],
        avisos: [],
        cruces: [
          {
            registro: {
              id: "fue-1",
              fuente: "WHATSAPP",
              nombre: "Cliente",
              creadoEn: "2026-12-01T10:00:00",
              actualizadoEn: "2026-12-01T10:00:00",
            },
            candidatos: [
              { clienteId: "cli-1", puntaje: 60, motivos: ["Teléfono igual"] },
            ],
            puntaje: 60,
            fuerte: false,
          },
        ],
      },
      HOY,
    );
    expect(ficha.diasSinContacto).toBe(19);
    expect(ficha.recompra?.cicloDias).toBe(90);
    expect(ficha.situacion).toBe("AL_DIA");
    expect(ficha.tieneCrucesPorRevisar).toBe(true);
    expect(ficha.identidadVerificada).toBe(false);
  });
});
