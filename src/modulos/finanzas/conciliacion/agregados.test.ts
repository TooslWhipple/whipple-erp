import { describe, expect, it } from "vitest";

import type { DepositoBancario } from "../dominio/conciliacion";
import {
  conteoPorPestana,
  filtrarDepositos,
  textoDeIdentificacionDe,
  verificacionesDeDeposito,
} from "./agregados";

type Deposito = Pick<
  DepositoBancario,
  | "id"
  | "estado"
  | "excedente"
  | "cuentaBancariaId"
  | "recibidoEn"
  | "metodoIdentificacion"
  | "aplicaciones"
>;

function deposito(id: string, extra: Partial<Deposito>): Deposito {
  return {
    id,
    estado: "APLICADO",
    excedente: 0,
    cuentaBancariaId: "cb-0001",
    recibidoEn: `2026-12-1${id.slice(-1)}T10:00:00`,
    metodoIdentificacion: "CLABE",
    aplicaciones: [{ cuentaId: "cxc-0001", pagoId: "pag-0001", monto: 100 }],
    ...extra,
  };
}

const DEPOSITOS: Deposito[] = [
  deposito("dep-1", {}),
  deposito("dep-2", {
    estado: "RECIBIDO",
    metodoIdentificacion: undefined,
    aplicaciones: [],
  }),
  deposito("dep-3", { estado: "IDENTIFICADO", excedente: 40 }),
  deposito("dep-4", {
    estado: "SIN_IDENTIFICAR",
    metodoIdentificacion: undefined,
    aplicaciones: [],
    cuentaBancariaId: "cb-0002",
  }),
  deposito("dep-5", { metodoIdentificacion: "MANUAL", cuentaBancariaId: "cb-0002" }),
];

describe("filtrarDepositos", () => {
  it("cada pestaña trae los suyos, del más reciente al más antiguo", () => {
    const ids = (pestana: Parameters<typeof filtrarDepositos>[1]) =>
      filtrarDepositos(DEPOSITOS, pestana).map((d) => d.id);
    expect(ids("TODOS")).toEqual(["dep-5", "dep-4", "dep-3", "dep-2", "dep-1"]);
    expect(ids("POR_REVISAR")).toEqual(["dep-3", "dep-2"]);
    expect(ids("SIN_IDENTIFICAR")).toEqual(["dep-4"]);
  });

  it("el filtro por banco recorta las pestañas y sus conteos", () => {
    expect(filtrarDepositos(DEPOSITOS, "TODOS", "cb-0002").map((d) => d.id)).toEqual([
      "dep-5",
      "dep-4",
    ]);
    expect(conteoPorPestana(DEPOSITOS, "cb-0002")).toEqual({
      TODOS: 2,
      POR_REVISAR: 0,
      SIN_IDENTIFICAR: 1,
    });
    expect(conteoPorPestana(DEPOSITOS).POR_REVISAR).toBe(2);
  });
});

describe("identificación y verificación", () => {
  it("el texto de identificación coincide con el método", () => {
    expect(textoDeIdentificacionDe(DEPOSITOS[0])).toBe("Identificado por CLABE única");
    expect(textoDeIdentificacionDe(DEPOSITOS[4])).toBe("Identificado a mano");
    expect(textoDeIdentificacionDe(DEPOSITOS[1])).toBe("Por identificar");
    expect(textoDeIdentificacionDe(DEPOSITOS[3])).toBe("Sin identificar");
  });

  it("la lista marca lo que existe y deja póliza y pedido fuera", () => {
    const verificaciones = verificacionesDeDeposito(
      DEPOSITOS[0],
      new Map([["cxc-0001", "A-2026-0012"]]),
    );
    expect(verificaciones.map((v) => [v.etiqueta, v.hecha])).toEqual([
      ["Identificado por CLABE única", true],
      ["Aplicado a la factura A-2026-0012", true],
      ["Póliza contable", false],
      ["Pedido liberado para surtir", false],
    ]);
    expect(verificaciones[2].detalle).toBe("Lo atiende Contabilidad.");
    expect(verificaciones[3].detalle).toBe("No aplica en esta demo.");
  });
});
