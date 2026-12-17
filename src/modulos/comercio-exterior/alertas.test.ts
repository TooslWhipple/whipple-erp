import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumarDias } from "@/nucleo/fechas";

import { alertasDeComercioExterior, alertasDeEmbarques } from "./alertas";
import { EMBARQUE_EN_ADUANA_DEMO_ID, EMBARQUE_ETA_VENCIDA_DEMO_ID } from "./datos/demo";
import { unEmbarque, unExpediente } from "./dominio/fixtures";

const HOY = "2026-12-07";

describe("alertas de comercio exterior", () => {
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));

  it("el embarque en aduana y el de ETA vencida de la semilla generan sus dos alertas con ids distintos", async () => {
    const alertas = await alertasDeComercioExterior();
    const aduana = alertas.find((a) => a.id.endsWith(`:${EMBARQUE_EN_ADUANA_DEMO_ID}`));
    const eta = alertas.find((a) => a.id.endsWith(`:${EMBARQUE_ETA_VENCIDA_DEMO_ID}`));
    expect(aduana?.id).toBe(
      `comercio-exterior.aduana-detenida:${EMBARQUE_EN_ADUANA_DEMO_ID}`,
    );
    expect(eta?.id).toBe(`comercio-exterior.eta-vencida:${EMBARQUE_ETA_VENCIDA_DEMO_ID}`);
    expect(aduana?.detalle).toContain("sigue incompleto");
    expect(aduana?.sucursalId).toBe("suc-001");
    expect(new Set(alertas.map((a) => a.id)).size).toBe(alertas.length);
    for (const alerta of alertas) {
      expect(alerta.modulo).toBe("comercio-exterior");
      expect(alerta.permiso).toBe("comercio-exterior.embarques.ver");
      expect(alerta.fecha).toBe(HOY);
    }
  });

  it("uno entregado o en aduana con la ETA pasada no genera ETA vencida", () => {
    const etaPasada = sumarDias(HOY, -15);
    const alertas = alertasDeEmbarques(
      [
        unEmbarque({ id: "e1", estado: "ENTREGADO", eta: etaPasada }),
        unEmbarque({
          id: "e2",
          estado: "EN_ADUANA",
          eta: etaPasada,
          estadoDesde: sumarDias(HOY, -1),
        }),
      ],
      [],
      HOY,
    );
    expect(alertas).toEqual([]);
  });

  it("la severidad sube a urgente en los umbrales y la ruta lleva el id del embarque", () => {
    const [eta7, aduana10, aduana5] = alertasDeEmbarques(
      [
        unEmbarque({ id: "a", eta: sumarDias(HOY, -7) }),
        unEmbarque({ id: "b", estado: "EN_ADUANA", estadoDesde: sumarDias(HOY, -10) }),
        unEmbarque({ id: "c", estado: "EN_ADUANA", estadoDesde: sumarDias(HOY, -5) }),
      ],
      [unExpediente({ embarqueId: "c", liberadoEn: HOY })],
      HOY,
    );
    expect(eta7.severidad).toBe("URGENTE");
    expect(aduana10.severidad).toBe("URGENTE");
    expect(aduana10.detalle).toContain("Aún no tiene expediente aduanal.");
    expect(aduana5.severidad).toBe("ATENCION");
    expect(aduana5.detalle).toContain("está liberado");
    expect(eta7.ruta).toBe("/comercio-exterior/embarques?id=a");
  });
});
