import { beforeEach, describe, expect, it } from "vitest";

import { repoProveedores, type Proveedor } from "@/modulos/catalogos";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { normalizarRfc } from "@/nucleo/rfc";

import type { OrdenParaDocumento } from "../dominio/discrepancias";
import type { FacturaSat } from "../dominio/tipos";
import { repoFacturasSat } from "./repositorios";
import {
  capturarNotaDeCredito,
  ligarFacturaAOrden,
  quitarDocumento,
  solicitarNotaDeCredito,
} from "./servicios-discrepancias";

beforeEach(() => {
  prepararDatosDePrueba();
});

/** Una factura recibida del buzón cuyo emisor es un proveedor del catálogo. */
async function facturaDeProveedor(): Promise<{
  factura: FacturaSat;
  proveedor: Proveedor;
}> {
  const proveedores = await repoProveedores.listarTodas();
  for (const factura of await repoFacturasSat.listarTodas()) {
    const proveedor = proveedores.find(
      (p) => normalizarRfc(p.rfc) === normalizarRfc(factura.rfcEmisor),
    );
    if (factura.tipo === "RECIBIDA" && factura.estado !== "DESCARTADA" && proveedor) {
      return { factura, proveedor };
    }
  }
  throw new Error("La semilla no trae una factura recibida de un proveedor.");
}

function orden(proveedorId: string, extra: Partial<OrdenParaDocumento> = {}) {
  return {
    id: "ord-prueba-1",
    proveedorId,
    sucursalId: "suc-001",
    cancelada: false,
    ...extra,
  };
}

describe("documentos de proveedor", () => {
  it("liga una factura del proveedor y no deja ligarla a otra orden", async () => {
    const { factura, proveedor } = await facturaDeProveedor();
    const documento = await ligarFacturaAOrden(orden(proveedor.id), factura.id);
    expect(documento).toMatchObject({
      tipo: "FACTURA",
      total: factura.total,
      facturaSatId: factura.id,
      sucursalId: "suc-001",
    });
    await expect(
      ligarFacturaAOrden(orden(proveedor.id, { id: "ord-prueba-2" }), factura.id),
    ).rejects.toThrow("ya está ligada");
  });

  it("ligar una factura de otro proveedor o a una orden cancelada falla", async () => {
    const { factura, proveedor } = await facturaDeProveedor();
    const otro = (await repoProveedores.listarTodas()).find(
      (p) => normalizarRfc(p.rfc) !== normalizarRfc(proveedor.rfc),
    );
    expect(otro).toBeDefined();
    await expect(ligarFacturaAOrden(orden(otro?.id ?? ""), factura.id)).rejects.toThrow(
      "no es una factura recibida",
    );
    await expect(
      ligarFacturaAOrden(orden(proveedor.id, { cancelada: true }), factura.id),
    ).rejects.toThrow("cancelada");
  });

  it("una nota de crédito de 0, sin factura o mayor a lo facturado falla; una válida se guarda y se quita", async () => {
    const { factura, proveedor } = await facturaDeProveedor();
    const laOrden = orden(proveedor.id);
    await expect(
      capturarNotaDeCredito(laOrden, { folio: "NC-1", fecha: "2026-12-05", total: 100 }),
    ).rejects.toThrow("Liga primero");
    await ligarFacturaAOrden(laOrden, factura.id);
    await expect(
      capturarNotaDeCredito(laOrden, { folio: "NC-1", fecha: "2026-12-05", total: 0 }),
    ).rejects.toThrow("mayor que cero");
    await expect(
      capturarNotaDeCredito(laOrden, {
        folio: "NC-1",
        fecha: "2026-12-05",
        total: factura.total + 1,
      }),
    ).rejects.toThrow("no pueden pasar");
    const nota = await capturarNotaDeCredito(laOrden, {
      folio: "NC-1",
      fecha: "2026-12-05",
      total: 100,
    });
    expect(nota.tipo).toBe("NOTA_DE_CREDITO");
    await quitarDocumento(nota.id);
  });

  it("solicitar a un proveedor sin correo deja el mensaje fallido; con correo sale", async () => {
    const sinCorreo = await repoProveedores.crear({
      nombre: "Proveedor Sin Correo",
      rfc: "PSC010101AB1",
      diasCredito: 30,
      esContratista: false,
      partidasObra: [],
      activo: true,
    });
    const fallido = await solicitarNotaDeCredito(orden(sinCorreo.id), 160);
    expect(fallido.estado).toBe("FALLIDO");
    const conCorreo = await repoProveedores.crear({
      nombre: "Proveedor Con Correo",
      rfc: "PCC010101AB1",
      correo: "facturas@proveedor.mx",
      diasCredito: 30,
      esContratista: false,
      partidasObra: [],
      activo: true,
    });
    const enviado = await solicitarNotaDeCredito(
      { ...orden(conCorreo.id), folio: "OC-2026-0001" },
      160,
    );
    expect(enviado.estado).toBe("ENVIADO");
    expect(enviado.asunto).toContain("OC-2026-0001");
    await expect(solicitarNotaDeCredito(orden(conCorreo.id), -50)).rejects.toThrow(
      "facturó de más",
    );
  });
});
