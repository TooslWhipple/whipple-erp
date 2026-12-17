import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { DOCUMENTOS_ADUANALES, estadoDeExpediente } from "../dominio/expedientes";
import type { ExpedienteAduanal } from "../dominio/tipos";
import {
  EMBARQUE_CERRADO_CON_SOBRECOSTO_DEMO_ID,
  EMBARQUE_EN_ADUANA_DEMO_ID,
  EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID,
} from "./demo";
import { repoExpedientes } from "./repositorios";
import { abrirExpediente, liberarExpediente, marcarDocumento } from "./servicios-aduana";

const HOY = "2026-12-07";

async function expedienteDeLaAduana(): Promise<ExpedienteAduanal> {
  const expediente = (await repoExpedientes.listarTodas()).find(
    (x) => x.embarqueId === EMBARQUE_EN_ADUANA_DEMO_ID,
  );
  if (!expediente) throw new Error("Falta el expediente del embarque en aduana.");
  return expediente;
}

/** Marca todo lo que falta, con el pedimento y la fracción que piden dato. */
async function completar(expediente: ExpedienteAduanal): Promise<ExpedienteAduanal> {
  let actual = expediente;
  for (const tipo of DOCUMENTOS_ADUANALES) {
    actual = await marcarDocumento(actual.id, tipo, {
      recibido: true,
      ...(tipo === "PEDIMENTO" ? { pedimento: "26 43 3807 6001234" } : {}),
      ...(tipo === "CLASIFICACION_ARANCELARIA"
        ? { fraccionArancelaria: "40151999" }
        : {}),
    });
  }
  return actual;
}

describe("servicios de expedientes aduanales", () => {
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));

  it("abre uno por embarque con su folio y el checklist en blanco", async () => {
    const nuevo = await abrirExpediente({
      embarqueId: EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID,
      agenteAduanal: "  Grupo Aduanal del Pacífico ",
    });
    expect(nuevo.referencia).toMatch(/^EXP-2026-\d{4}$/);
    expect(nuevo.agenteAduanal).toBe("Grupo Aduanal del Pacífico");
    expect(nuevo.sucursalId).toBe("suc-001");
    expect(estadoDeExpediente(nuevo)).toBe("EN_INTEGRACION");
    await expect(
      abrirExpediente({
        embarqueId: EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID,
        agenteAduanal: "Otro agente",
      }),
    ).rejects.toThrow(/ya tiene el expediente/);
  });

  it("no abre un segundo expediente ni uno sobre un embarque cerrado", async () => {
    await expect(
      abrirExpediente({
        embarqueId: EMBARQUE_EN_ADUANA_DEMO_ID,
        agenteAduanal: "Agente",
      }),
    ).rejects.toThrow(/ya tiene el expediente/);
    const expedientes = await repoExpedientes.listarTodas();
    const cerrado = expedientes.find(
      (x) => x.embarqueId === EMBARQUE_CERRADO_CON_SOBRECOSTO_DEMO_ID,
    );
    if (cerrado) await repoExpedientes.eliminar(cerrado.id);
    await expect(
      abrirExpediente({
        embarqueId: EMBARQUE_CERRADO_CON_SOBRECOSTO_DEMO_ID,
        agenteAduanal: "Agente",
      }),
    ).rejects.toThrow(/está cerrado/);
  });

  it("marcar el pedimento sin número válido se rechaza", async () => {
    const expediente = await expedienteDeLaAduana();
    await expect(
      marcarDocumento(expediente.id, "PEDIMENTO", { recibido: true }),
    ).rejects.toThrow(/15 dígitos/);
    await expect(
      marcarDocumento(expediente.id, "PEDIMENTO", {
        recibido: true,
        pedimento: "26 43 3807 600123",
      }),
    ).rejects.toThrow(/15 dígitos/);
    const marcado = await marcarDocumento(expediente.id, "PEDIMENTO", {
      recibido: true,
      pedimento: "264338076001234",
    });
    expect(marcado.pedimento).toBe("26 43 3807 6001234");
    expect(marcado.documentos.find((d) => d.tipo === "PEDIMENTO")?.recibidoEn).toBe(HOY);
  });

  it("desmarca un documento", async () => {
    const expediente = await expedienteDeLaAduana();
    const desmarcado = await marcarDocumento(expediente.id, "FACTURA_COMERCIAL", {
      recibido: false,
    });
    expect(
      desmarcado.documentos.find((d) => d.tipo === "FACTURA_COMERCIAL")?.recibidoEn,
    ).toBeUndefined();
  });

  it("liberar con un documento faltante se rechaza y con los siete pasa", async () => {
    const expediente = await expedienteDeLaAduana();
    await expect(liberarExpediente(expediente.id)).rejects.toThrow(
      /completar el checklist/,
    );
    const completo = await completar(expediente);
    expect(estadoDeExpediente(completo)).toBe("LISTO");
    const liberado = await liberarExpediente(completo.id);
    expect(liberado.liberadoEn).toBe(HOY);
    expect(estadoDeExpediente(liberado)).toBe("LIBERADO");
  });

  it("un expediente liberado ya no se modifica", async () => {
    const liberado = await liberarExpediente(
      (await completar(await expedienteDeLaAduana())).id,
    );
    await expect(
      marcarDocumento(liberado.id, "FACTURA_COMERCIAL", { recibido: false }),
    ).rejects.toThrow(/ya está liberado/);
    await expect(liberarExpediente(liberado.id)).rejects.toThrow(/ya está liberado/);
  });
});
