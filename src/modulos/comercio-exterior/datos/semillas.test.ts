import { describe, expect, it } from "vitest";

import {
  ETAPAS_DE_PEDIDO,
  pedidoAbierto,
  semillaOrdenesCompra,
  semillaSeguimientos,
} from "@/modulos/compras";

import { desviacionDeEmbarque } from "../dominio/costos";
import { alertaDeEmbarque } from "../dominio/embarques";
import { ESTADOS_DE_EMBARQUE, transicionValida } from "../dominio/estados";
import { estadoDeExpediente } from "../dominio/expedientes";
import {
  EMBARQUE_CERRADO_CON_SOBRECOSTO_DEMO_ID,
  EMBARQUE_EN_ADUANA_DEMO_ID,
  EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID,
  EMBARQUE_ETA_VENCIDA_DEMO_ID,
  SUCURSAL_DEMO,
} from "./demo";
import { semillaCostos, semillaEmbarques, semillaExpedientes } from "./semillas";

const FECHAS = ["2026-12-07", "2027-01-03", "2026-07-15"];

describe.each(FECHAS)("semillas de comercio exterior sembradas el %s", (hoy) => {
  const embarques = semillaEmbarques(hoy);
  const expedientes = semillaExpedientes(hoy);
  const costos = semillaCostos(hoy);
  const porId = (id: string) => embarques.find((e) => e.id === id);

  it("caben en el presupuesto de filas y no repiten referencias ni ids", () => {
    expect(embarques).toHaveLength(36);
    expect(expedientes.length).toBeLessThanOrEqual(28);
    expect(costos.length).toBeLessThanOrEqual(180);
    for (const filas of [embarques, expedientes, costos]) {
      expect(filas.length).toBeLessThanOrEqual(300);
      expect(new Set(filas.map((f) => f.id)).size).toBe(filas.length);
    }
    expect(new Set(embarques.map((e) => e.referencia)).size).toBe(embarques.length);
    expect(new Set(expedientes.map((e) => e.referencia)).size).toBe(expedientes.length);
    expect(embarques.every((e) => /^SHP-\d{4}-\d{4}$/.test(e.referencia))).toBe(true);
    expect(expedientes.every((e) => /^EXP-\d{4}-\d{4}$/.test(e.referencia))).toBe(true);
  });

  it("hay un embarque por estado, más activos que cerrados, y ninguno entregado o cerrado con ETA futura", () => {
    for (const estado of ESTADOS_DE_EMBARQUE) {
      expect(
        embarques.some((e) => e.estado === estado),
        estado,
      ).toBe(true);
    }
    const terminados = embarques.filter(
      (e) => e.estado === "ENTREGADO" || e.estado === "CERRADO",
    );
    expect(terminados.length).toBeLessThan(embarques.length - terminados.length);
    expect(terminados.every((e) => e.eta <= hoy)).toBe(true);
  });

  it("cada embarque es coherente: bitácora en orden hasta su estado, fechas pasadas y contenedores sin repetir", () => {
    for (const e of embarques) {
      expect(e.bitacora.map((b) => b.estado)).toEqual(
        ESTADOS_DE_EMBARQUE.slice(0, ESTADOS_DE_EMBARQUE.indexOf(e.estado) + 1),
      );
      for (let i = 1; i < e.bitacora.length; i++) {
        expect(transicionValida(e.bitacora[i - 1].estado, e.bitacora[i].estado)).toBe(
          true,
        );
      }
      expect(e.bitacora.every((b) => b.momento.slice(0, 10) <= hoy)).toBe(true);
      expect(e.estadoDesde <= hoy).toBe(true);
      expect(e.eta >= e.etd).toBe(true);
      expect(e.contenedores.length).toBeGreaterThanOrEqual(1);
      expect(e.contenedores.length).toBeLessThanOrEqual(2);
    }
    const numeros = embarques.flatMap((e) => e.contenedores.map((c) => c.numero));
    expect(new Set(numeros).size).toBe(numeros.length);
  });

  it("los ligados apuntan a órdenes abiertas distintas de la Matriz, la de tránsito antes de aduana, y queda una orden abierta sin embarque", () => {
    const ordenes = semillaOrdenesCompra(hoy);
    const abiertasMatriz = ordenes.filter(
      (o) => o.sucursalId === SUCURSAL_DEMO && pedidoAbierto(o),
    );
    const etapa = new Map(semillaSeguimientos(hoy).map((s) => [s.ordenId, s.etapa]));
    const enTransito = porId(EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID);
    const enAduana = porId(EMBARQUE_EN_ADUANA_DEMO_ID);
    const ordenTransito = abiertasMatriz.find((o) => o.id === enTransito?.ordenCompraId);
    const ordenAduana = abiertasMatriz.find((o) => o.id === enAduana?.ordenCompraId);
    expect(ordenTransito).toBeDefined();
    expect(ordenAduana).toBeDefined();
    expect(ordenTransito?.id).not.toBe(ordenAduana?.id);
    const etapaTransito = etapa.get(ordenTransito?.id ?? "");
    expect(etapaTransito).toBeDefined();
    expect(ETAPAS_DE_PEDIDO.indexOf(etapaTransito ?? "ADUANA")).toBeLessThan(
      ETAPAS_DE_PEDIDO.indexOf("ADUANA"),
    );
    const ligadas = new Set(
      embarques.flatMap((e) => (e.ordenCompraId ? [e.ordenCompraId] : [])),
    );
    expect(ligadas.size).toBe(2);
    expect(abiertasMatriz.some((o) => !ligadas.has(o.id))).toBe(true);
  });

  it("los cuatro de demostración son de la Matriz y muestran lo que el recorrido necesita", () => {
    const demos = [
      EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID,
      EMBARQUE_EN_ADUANA_DEMO_ID,
      EMBARQUE_ETA_VENCIDA_DEMO_ID,
      EMBARQUE_CERRADO_CON_SOBRECOSTO_DEMO_ID,
    ].map(porId);
    expect(demos.every((e) => e?.sucursalId === SUCURSAL_DEMO)).toBe(true);
    const [enTransito, enAduana, etaVencida, cerrado] = demos;
    expect(enTransito?.estado).toBe("EN_TRANSITO");
    expect(enTransito && alertaDeEmbarque(enTransito, hoy)).toBeUndefined();

    expect(enAduana?.estado).toBe("EN_ADUANA");
    expect(enAduana && alertaDeEmbarque(enAduana, hoy)?.regla).toBe(
      "comercio-exterior.aduana-detenida",
    );
    const expediente = expedientes.find((x) => x.embarqueId === enAduana?.id);
    expect(expediente && estadoDeExpediente(expediente)).toBe("EN_INTEGRACION");
    expect(expediente?.pedimento).toBeUndefined();

    expect(etaVencida && alertaDeEmbarque(etaVencida, hoy)?.regla).toBe(
      "comercio-exterior.eta-vencida",
    );

    expect(cerrado?.estado).toBe("CERRADO");
    const lineas = costos.filter((l) => l.embarqueId === cerrado?.id);
    expect(lineas).toHaveLength(7);
    expect(lineas.every((l) => l.real !== undefined)).toBe(true);
    expect(lineas.some((l) => l.moneda === "USD")).toBe(true);
    expect(desviacionDeEmbarque(lineas).semaforo).toBe("ROJO");
  });

  it("los expedientes de terrestre en adelante están liberados y los de aduana, incompletos", () => {
    const estadoDe = new Map(embarques.map((e) => [e.id, e.estado]));
    for (const x of expedientes) {
      const estado = estadoDe.get(x.embarqueId);
      expect(estado).toBeDefined();
      const indice = ESTADOS_DE_EMBARQUE.indexOf(estado ?? "FABRICACION");
      expect(indice).toBeGreaterThanOrEqual(1);
      if (indice > ESTADOS_DE_EMBARQUE.indexOf("EN_ADUANA")) {
        expect(estadoDeExpediente(x)).toBe("LIBERADO");
        expect(x.pedimento).toMatch(/^\d{2} \d{2} \d{4} \d{7}$/);
      } else {
        expect(estadoDeExpediente(x)).toBe("EN_INTEGRACION");
      }
      expect(x.sucursalId).toBe(porId(x.embarqueId)?.sucursalId);
    }
    expect(new Set(expedientes.map((x) => x.embarqueId)).size).toBe(expedientes.length);
  });

  it("los costos son de embarques en tránsito en adelante, una línea por concepto, con tipos de cambio en rango", () => {
    const claves = costos.map((l) => `${l.embarqueId}|${l.concepto}`);
    expect(new Set(claves).size).toBe(claves.length);
    for (const l of costos) {
      const embarque = porId(l.embarqueId);
      expect(
        ESTADOS_DE_EMBARQUE.indexOf(embarque?.estado ?? "FABRICACION"),
      ).toBeGreaterThanOrEqual(ESTADOS_DE_EMBARQUE.indexOf("EN_TRANSITO"));
      if (l.moneda === "USD") {
        expect(l.tipoCambio).toBeGreaterThanOrEqual(17.8);
        expect(l.tipoCambio).toBeLessThanOrEqual(19.2);
      } else {
        expect(l.tipoCambio).toBe(1);
      }
      expect(l.fechaReal === undefined || l.fechaReal <= hoy).toBe(true);
    }
    expect(costos.some((l) => l.moneda === "MXN")).toBe(true);
  });

  it("la siembra es la misma con la misma fecha", () => {
    expect(semillaEmbarques(hoy)).toEqual(embarques);
    expect(semillaExpedientes(hoy)).toEqual(expedientes);
    expect(semillaCostos(hoy)).toEqual(costos);
  });
});
