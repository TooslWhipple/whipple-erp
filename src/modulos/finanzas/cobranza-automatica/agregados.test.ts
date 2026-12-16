import { describe, expect, it } from "vitest";

import {
  describirRegla,
  tableroDeCartera,
  type EnvioDeCobranza,
  type ReglaDeCobranza,
} from "../dominio/cobranza";
import type { CuentaPorCobrar, Seguimiento } from "../dominio/tipos";
import {
  agruparPorEtapa,
  agruparPorRango,
  filasDeHistorial,
  filtrarHistorial,
} from "./agregados";

const HOY = "2026-12-15";
const MOMENTO = "2026-12-01T10:00:00";

function cuenta(id: string, vence: string): CuentaPorCobrar {
  return {
    id,
    sucursalId: "suc-001",
    folio: `A-${id}`,
    descripcion: "Venta",
    fechaEmision: "2026-09-01",
    fechaVencimiento: vence,
    subtotal: 1_000,
    iva: 160,
    total: 1_160,
    pagado: 0,
    saldo: 1_160,
    moneda: "MXN",
    cancelada: false,
    origen: "FACTURA_VENTA",
    clienteId: "cli-1",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

const REGLA: ReglaDeCobranza = {
  id: "rcb-1",
  sucursalId: "suc-001",
  campo: "DIAS_VENCIDA",
  operador: "MAYOR",
  dias: 7,
  plantilla: "RECORDATORIO_PAGO",
  canal: "WHATSAPP",
  incluirLiga: false,
  activa: true,
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

function envio(id: string, estado: EnvioDeCobranza["estado"]): EnvioDeCobranza {
  return {
    id,
    sucursalId: "suc-001",
    reglaId: "rcb-1",
    cuentaId: "c45",
    clienteId: "cli-1",
    canal: "WHATSAPP",
    estado,
    fecha: "2026-12-10",
    ...(estado === "FALLIDO"
      ? { motivoFalla: "Falta el contacto del destinatario." }
      : {}),
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

describe("agregados de la cobranza automática", () => {
  const promesa: Seguimiento = {
    id: "seg-1",
    sucursalId: "suc-001",
    cuentaId: "c95",
    tipo: "LLAMADA",
    resultado: "PROMESA_DE_PAGO",
    descripcion: "Paga el viernes",
    proximaFecha: "2026-12-18",
    registradoPor: "usr-003",
    creadoEn: "2026-12-14T10:00:00",
    actualizadoEn: "2026-12-14T10:00:00",
  };
  const tarjetas = tableroDeCartera(
    [
      cuenta("c0", "2026-12-20"),
      cuenta("c45", "2026-10-31"),
      cuenta("c95", "2026-09-11"),
    ],
    [promesa],
    [],
    [],
    new Map(),
    HOY,
  );

  it("por antigüedad pone cada cuenta en el rango de sus días vencidos", () => {
    const columnas = agruparPorRango(tarjetas);
    const de = (id: string) =>
      columnas.find((c) => c.id === id)?.items.map((t) => t.cuenta.id);
    expect(de("CORRIENTE")).toEqual(["c0"]);
    expect(de("31-60")).toEqual(["c45"]);
    expect(de("+90")).toEqual(["c95"]);
  });

  it("por etapa pone la de promesa de pago en su columna", () => {
    const columnas = agruparPorEtapa(tarjetas);
    expect(
      columnas.find((c) => c.id === "PROMESA_DE_PAGO")?.items.map((t) => t.cuenta.id),
    ).toEqual(["c95"]);
    expect(columnas.map((c) => c.titulo)).toEqual([
      "Por vencer",
      "Vencida sin gestión",
      "Recordatorio enviado",
      "Promesa de pago",
      "Pagada",
    ]);
  });

  it("el historial filtrado por Fallido trae solo los fallidos con su motivo", () => {
    const filas = filasDeHistorial(
      [envio("env-1", "ENVIADO"), envio("env-2", "FALLIDO")],
      [REGLA],
      [cuenta("c45", "2026-10-31")],
      new Map([["cli-1", "Obras del Norte"]]),
    );
    const fallidos = filtrarHistorial(filas, "FALLIDO");
    expect(fallidos.map((f) => f.envio.id)).toEqual(["env-2"]);
    expect(fallidos[0]).toMatchObject({
      cliente: "Obras del Norte",
      folio: "A-c45",
      envio: { motivoFalla: "Falta el contacto del destinatario." },
    });
    expect(filtrarHistorial(filas, "TODOS")).toHaveLength(2);
  });

  it("la descripción de una regla coincide con la de la captura", () => {
    expect(describirRegla(REGLA)).toBe(
      "Si Días vencidos es Mayor que 7 Días enviar: Recordatorio de pago",
    );
    expect(
      describirRegla({
        ...REGLA,
        campo: "DIAS_PARA_VENCER",
        operador: "IGUAL",
        dias: 1,
        plantilla: "RECORDATORIO_WHATSAPP",
      }),
    ).toBe("Si Fecha límite de pago es Igual a 1 Días enviar: Recordatorio por WhatsApp");
  });
});
