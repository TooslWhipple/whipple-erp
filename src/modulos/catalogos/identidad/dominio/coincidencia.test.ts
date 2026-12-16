import { describe, expect, it } from "vitest";

import type { Cliente } from "../../dominio/tipos";
import {
  coincidenciasDe,
  coincidenciasPendientes,
  normalizarNombre,
  puntajeDeCoincidencia,
  similitudDeNombres,
  situacionDeRegistro,
  type RegistroDeFuente,
} from "./coincidencia";

function cliente(cambios: Partial<Cliente> = {}): Cliente {
  return {
    id: "cli-0001",
    nombre: "Distribuidora Ferretera del Noreste, S.A. de C.V.",
    rfc: "DFN150301AB1",
    tipoPersona: "MORAL",
    telefono: "81 8345 1200",
    diasCredito: 30,
    activo: true,
    creadoEn: "2025-01-01T10:00:00",
    actualizadoEn: "2025-01-01T10:00:00",
    ...cambios,
  };
}

function registro(cambios: Partial<RegistroDeFuente> = {}): RegistroDeFuente {
  return {
    id: "fue-0001",
    fuente: "WHATSAPP",
    nombre: "Ferretera Noreste Monterrey",
    creadoEn: "2026-12-01T10:00:00",
    actualizadoEn: "2026-12-01T10:00:00",
    ...cambios,
  };
}

describe("normalizarNombre y similitudDeNombres", () => {
  it("dos nombres que difieren solo en acentos y en «S.A. de C.V.» valen igual", () => {
    expect(normalizarNombre("Construcción Álamo, S.A. de C.V.")).toBe(
      normalizarNombre("Construccion Alamo"),
    );
    expect(
      similitudDeNombres("Construcción Álamo, S.A. de C.V.", "CONSTRUCCION ALAMO"),
    ).toBe(1);
  });

  it("quita los demás sufijos de sociedad y las letras sueltas", () => {
    expect(normalizarNombre("Grupo Ejemplo, S.A.P.I. de C.V.")).toBe("grupo ejemplo");
    expect(normalizarNombre("Servicios Beta, S. de R.L.")).toBe("servicios beta");
    expect(normalizarNombre("Taller Gamma SRL")).toBe("taller gamma");
  });
});

describe("puntajeDeCoincidencia", () => {
  it("sin RFC, mismo teléfono y nombre parecido dan 90 y cruce fuerte", () => {
    const resultado = puntajeDeCoincidencia(
      registro({ telefono: "+52 (81) 8345-1200" }),
      cliente(),
    );
    expect(resultado.puntaje).toBe(90);
    expect(resultado.motivos).toEqual(["Teléfono igual", "Nombre parecido"]);
    const [cruce] = coincidenciasPendientes(
      [registro({ telefono: "8183451200" })],
      [cliente()],
    );
    expect(cruce.puntaje).toBe(90);
    expect(cruce.fuerte).toBe(true);
  });

  it("con teléfono y nombre muy parecido el puntaje no pasa de 99", () => {
    const resultado = puntajeDeCoincidencia(
      registro({ nombre: "Distribuidora Ferretera del Noreste", telefono: "8183451200" }),
      cliente(),
    );
    expect(resultado.puntaje).toBe(99);
  });

  it("con RFC distinto al del cliente no hay candidato aunque el nombre coincida", () => {
    const conRfc = registro({
      nombre: "Distribuidora Ferretera del Noreste, S.A. de C.V.",
      rfc: "OTR900101XX1",
      telefono: "8183451200",
    });
    expect(puntajeDeCoincidencia(conRfc, cliente()).puntaje).toBe(0);
    expect(coincidenciasDe(conRfc, [cliente()])).toEqual([]);
    expect(situacionDeRegistro(conRfc, [cliente()]).tipo).toBe("SIN_COINCIDENCIA");
  });

  it("con RFC genérico no vincula: se puntúa como si no trajera RFC", () => {
    const generico = registro({ rfc: "XAXX010101000", telefono: "8183451200" });
    const resultado = puntajeDeCoincidencia(generico, cliente());
    expect(resultado.mismoRfc).toBe(false);
    expect(resultado.puntaje).toBe(90);
    expect(situacionDeRegistro(generico, [cliente()]).tipo).toBe("POR_REVISAR");
  });

  it("con el mismo RFC vincula sin pasar por revisión", () => {
    const mismo = registro({ fuente: "FACTURACION", rfc: "dfn-150301-ab1" });
    expect(situacionDeRegistro(mismo, [cliente()])).toEqual({
      tipo: "VINCULADO",
      clienteId: "cli-0001",
      por: "RFC",
    });
    expect(coincidenciasPendientes([mismo], [cliente()])).toEqual([]);
  });

  it("solo con nombre parecido no llega a la revisión", () => {
    expect(coincidenciasDe(registro(), [cliente()])).toEqual([]);
  });
});

describe("coincidenciasPendientes", () => {
  it("un registro con decisión DISTINTO ya no aparece", () => {
    const decidido = registro({
      telefono: "8183451200",
      decision: {
        tipo: "DISTINTO",
        decididoPor: "usr-002",
        decididoEn: "2026-12-01T10:00:00",
      },
    });
    expect(coincidenciasPendientes([decidido], [cliente()])).toEqual([]);
    expect(situacionDeRegistro(decidido, [cliente()]).tipo).toBe("DISTINTO");
  });

  it("un registro unido queda vinculado por decisión", () => {
    const unido = registro({
      telefono: "8183451200",
      decision: {
        tipo: "UNIDO",
        clienteId: "cli-0001",
        decididoPor: "usr-002",
        decididoEn: "2026-12-01T10:00:00",
      },
    });
    expect(situacionDeRegistro(unido, [cliente()])).toEqual({
      tipo: "VINCULADO",
      clienteId: "cli-0001",
      por: "DECISION",
    });
  });

  it("pone primero los cruces fuertes y lista dos candidatos para el mismo registro", () => {
    const otro = cliente({
      id: "cli-0002",
      nombre: "Ferretera del Noreste",
      rfc: "FNO100101AA1",
      telefono: "3311112222",
    });
    const debil = registro({ id: "fue-0002", nombre: "Ferretera del Noreste" });
    const fuerte = registro({ id: "fue-0003", telefono: "8183451200" });
    const cola = coincidenciasPendientes([debil, fuerte], [cliente(), otro]);
    expect(cola.map((c) => c.registro.id)).toEqual(["fue-0003", "fue-0002"]);
    expect(cola[1].candidatos).toEqual([
      { clienteId: "cli-0001", puntaje: 50, motivos: ["Nombre muy parecido"] },
      { clienteId: "cli-0002", puntaje: 50, motivos: ["Nombre muy parecido"] },
    ]);
  });
});
