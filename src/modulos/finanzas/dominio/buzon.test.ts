import { describe, expect, it } from "vitest";

import { semillaClientes, semillaProveedores } from "@/modulos/catalogos";
import { diasEntre } from "@/nucleo/fechas";
import { esRfcValido, normalizarRfc } from "@/nucleo/rfc";
import { semillaEmpresas } from "@/nucleo/sesion/semilla";

import {
  categoriaSugerida,
  generarFacturas,
  puedeRegistrarse,
  terceroDeFactura,
} from "./buzon";

const HOY = "2026-12-07";
const proveedores = semillaProveedores(HOY);
const clientes = semillaClientes(HOY);
const empresa = semillaEmpresas(HOY)[0];
const rfcsCatalogo = new Set(
  [...proveedores, ...clientes].map((tercero) => normalizarRfc(tercero.rfc)),
);

describe("generarFacturas", () => {
  it("con los mismos existentes y la misma fecha da las mismas facturas", () => {
    const a = generarFacturas([], proveedores, clientes, empresa, HOY);
    const b = generarFacturas([], proveedores, clientes, empresa, HOY);
    expect(a).toEqual(b);
  });

  it("trae entre 3 y 8, de los últimos 5 días, con folios y UUID sin repetir", () => {
    let existentes: { uuid: string; folio: string }[] = [];
    for (let ronda = 0; ronda < 6; ronda++) {
      const nuevas = generarFacturas(existentes, proveedores, clientes, empresa, HOY);
      expect(nuevas.length).toBeGreaterThanOrEqual(3);
      expect(nuevas.length).toBeLessThanOrEqual(8);
      for (const factura of nuevas) {
        const dias = diasEntre(factura.fecha, HOY);
        expect(dias).toBeGreaterThanOrEqual(0);
        expect(dias).toBeLessThan(5);
        expect(factura.folio.startsWith(factura.tipo === "RECIBIDA" ? "R-" : "B-")).toBe(
          true,
        );
        expect(factura.total).toBe(
          Math.round((factura.subtotal + factura.iva) * 100) / 100,
        );
      }
      const folios = existentes.map((f) => f.folio);
      const uuids = existentes.map((f) => f.uuid);
      expect(nuevas.some((f) => folios.includes(f.folio))).toBe(false);
      expect(nuevas.some((f) => uuids.includes(f.uuid))).toBe(false);
      existentes = [...existentes, ...nuevas];
    }
    expect(new Set(existentes.map((f) => f.folio)).size).toBe(existentes.length);
    expect(new Set(existentes.map((f) => f.uuid)).size).toBe(existentes.length);
  });

  it("los RFC que no están en el catálogo son válidos y no chocan con él", () => {
    let existentes: { uuid: string; folio: string }[] = [];
    const ajenos: string[] = [];
    for (let ronda = 0; ronda < 10; ronda++) {
      const nuevas = generarFacturas(existentes, proveedores, clientes, empresa, HOY);
      for (const factura of nuevas) {
        if (
          factura.tipo === "RECIBIDA" &&
          !terceroDeFactura(factura, proveedores, clientes)
        ) {
          ajenos.push(factura.rfcEmisor);
        }
      }
      existentes = [...existentes, ...nuevas];
    }
    expect(ajenos.length).toBeGreaterThan(0);
    for (const rfc of ajenos) {
      expect(esRfcValido(rfc)).toBe(true);
      expect(rfcsCatalogo.has(rfc)).toBe(false);
    }
  });

  it("cada llamada trae al menos una recibida de un proveedor activo del catálogo", () => {
    let existentes: { uuid: string; folio: string }[] = [];
    for (let ronda = 0; ronda < 8; ronda++) {
      const nuevas = generarFacturas(existentes, proveedores, clientes, empresa, HOY);
      expect(
        nuevas.some((factura) => {
          const tercero = terceroDeFactura(factura, proveedores, clientes);
          return factura.tipo === "RECIBIDA" && tercero !== undefined && tercero.activo;
        }),
      ).toBe(true);
      existentes = [...existentes, ...nuevas];
    }
  });
});

describe("terceroDeFactura", () => {
  it("encuentra al proveedor con un RFC en minúsculas", () => {
    const proveedor = proveedores[3];
    const encontrado = terceroDeFactura(
      {
        tipo: "RECIBIDA",
        rfcEmisor: proveedor.rfc.toLowerCase(),
        rfcReceptor: empresa.rfc,
      },
      proveedores,
      clientes,
    );
    expect(encontrado?.id).toBe(proveedor.id);
  });

  it("en una emitida busca al cliente receptor", () => {
    const cliente = clientes[0];
    expect(
      terceroDeFactura(
        { tipo: "EMITIDA", rfcEmisor: empresa.rfc, rfcReceptor: ` ${cliente.rfc} ` },
        proveedores,
        clientes,
      )?.id,
    ).toBe(cliente.id);
  });
});

describe("puedeRegistrarse", () => {
  it("solo las nuevas", () => {
    expect(puedeRegistrarse({ estado: "NUEVA" })).toBe(true);
    expect(puedeRegistrarse({ estado: "REGISTRADA" })).toBe(false);
    expect(puedeRegistrarse({ estado: "DESCARTADA" })).toBe(false);
  });
});

describe("categoriaSugerida", () => {
  const categorias = [
    { id: "c1", tipo: "EGRESO" as const, activa: true },
    { id: "c2", tipo: "EGRESO" as const, activa: true },
    { id: "c3", tipo: "EGRESO" as const, activa: false },
    { id: "c4", tipo: "INGRESO" as const, activa: true },
  ];
  const cuenta = (
    categoriaId: string | undefined,
    fechaEmision: string,
    extra: { cancelada?: boolean; proveedorId?: string } = {},
  ) => ({
    proveedorId: extra.proveedorId ?? "p1",
    cancelada: extra.cancelada ?? false,
    categoriaId,
    fechaEmision,
    creadoEn: `${fechaEmision}T10:00:00.000Z`,
  });

  it("con historial sugiere la categoría de egreso activa más reciente", () => {
    const cuentas = [cuenta("c1", "2026-10-01"), cuenta("c2", "2026-11-01")];
    expect(categoriaSugerida("p1", cuentas, categorias)).toBe("c2");
  });

  it("salta categorías inactivas, de ingreso, cuentas canceladas y sin categoría", () => {
    const cuentas = [
      cuenta("c1", "2026-09-01"),
      cuenta("c3", "2026-11-01"),
      cuenta("c4", "2026-11-02"),
      cuenta("c2", "2026-11-03", { cancelada: true }),
      cuenta(undefined, "2026-11-04"),
    ];
    expect(categoriaSugerida("p1", cuentas, categorias)).toBe("c1");
  });

  it("sin historial del proveedor no sugiere nada", () => {
    const cuentas = [cuenta("c1", "2026-10-01", { proveedorId: "p2" })];
    expect(categoriaSugerida("p1", cuentas, categorias)).toBeUndefined();
  });
});
