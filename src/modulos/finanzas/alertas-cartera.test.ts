import { describe, expect, it } from "vitest";

import { alertasCartera, type DatosAlertasCartera } from "./alertas-cartera";
import type { EnvioDeCobranza } from "./dominio/cobranza";
import type { LineaDeCredito } from "./dominio/credito";
import type { SolicitudDeCredito } from "./dominio/solicitudes-credito";
import type { CuentaPorCobrar } from "./dominio/tipos";

const HOY = "2026-12-15";
const MOMENTO = "2026-12-01T10:00:00";

function linea(id: string, clienteId: string, cambios: Partial<LineaDeCredito> = {}) {
  return {
    id,
    clienteId,
    limite: 100_000,
    plazoDias: 30,
    estado: "ACTIVA",
    vigenteDesde: "2026-01-01",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...cambios,
  } satisfies LineaDeCredito;
}

function cuenta(clienteId: string, saldo: number): CuentaPorCobrar {
  return {
    id: `cxc-${clienteId}`,
    sucursalId: "suc-001",
    folio: `A-${clienteId}`,
    descripcion: "Venta",
    fechaEmision: "2026-12-01",
    fechaVencimiento: "2026-12-31",
    subtotal: saldo,
    iva: 0,
    total: saldo,
    pagado: 0,
    saldo,
    moneda: "MXN",
    cancelada: false,
    origen: "FACTURA_VENTA",
    clienteId,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

function solicitud(id: string, enviada: string): SolicitudDeCredito {
  return {
    id,
    sucursalId: "suc-002",
    folio: `SC-2026-${id}`,
    tipo: "NUEVO",
    estado: "PENDIENTE",
    nombre: "Materiales Atlas",
    rfc: "MAN190312QX1",
    ventasMensuales: 50_000,
    enviadaEn: `${enviada}T12:00:00`,
    creadoEn: `${enviada}T09:00:00`,
    actualizadoEn: `${enviada}T12:00:00`,
  };
}

const VACIO: DatosAlertasCartera = {
  lineas: [],
  cuentas: [],
  clientes: [],
  solicitudes: [],
  envios: [],
};

function envio(
  id: string,
  estado: EnvioDeCobranza["estado"],
  fecha: string,
): EnvioDeCobranza {
  return {
    id,
    sucursalId: "suc-001",
    reglaId: "rcb-0001",
    cuentaId: "cxc-cli-1",
    clienteId: "cli-1",
    canal: "WHATSAPP",
    estado,
    fecha,
    ...(estado === "FALLIDO"
      ? { motivoFalla: "Falta el contacto del destinatario." }
      : {}),
    creadoEn: `${fecha}T08:00:00`,
    actualizadoEn: `${fecha}T08:00:00`,
  };
}

describe("alertasCartera", () => {
  it("una línea activa con 120 000 usados sobre 100 000 da una alerta ATENCION con su ruta", () => {
    const alertas = alertasCartera(
      {
        ...VACIO,
        lineas: [
          linea("lin-1", "cli-1"),
          linea("lin-2", "cli-2", { estado: "SUSPENDIDA" }),
          linea("lin-3", "cli-3"),
        ],
        cuentas: [
          cuenta("cli-1", 120_000),
          cuenta("cli-2", 120_000),
          cuenta("cli-3", 30_000),
        ],
        clientes: [{ id: "cli-1", nombre: "Obras del Norte" }],
      },
      HOY,
    );
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({
      id: "finanzas.credito-rebasado:lin-1",
      severidad: "ATENCION",
      ruta: "/finanzas/credito?cliente=cli-1",
      permiso: "finanzas.credito.ver",
    });
  });

  it("una solicitud pendiente de hace 6 días es URGENTE; una de hoy no avisa", () => {
    const alertas = alertasCartera(
      {
        ...VACIO,
        solicitudes: [
          solicitud("1", "2026-12-09"),
          solicitud("2", HOY),
          solicitud("3", "2026-12-12"),
        ],
      },
      HOY,
    );
    expect(alertas.map((a) => [a.id, a.severidad])).toEqual([
      ["finanzas.solicitud-pendiente:1", "URGENTE"],
      ["finanzas.solicitud-pendiente:3", "ATENCION"],
    ]);
    expect(alertas[0]).toMatchObject({
      permiso: "finanzas.solicitudes-credito.ver",
      sucursalId: "suc-002",
    });
  });

  it("un envío fallido de hace 3 días avisa; uno exitoso o uno fallido de hace 9 días, no", () => {
    const alertas = alertasCartera(
      {
        ...VACIO,
        cuentas: [cuenta("cli-1", 1_000)],
        envios: [
          envio("env-1", "FALLIDO", "2026-12-12"),
          envio("env-2", "ENVIADO", "2026-12-12"),
          envio("env-3", "FALLIDO", "2026-12-06"),
        ],
      },
      HOY,
    );
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({
      id: "finanzas.cobranza-fallida:env-1",
      severidad: "ATENCION",
      ruta: "/finanzas/cobranza-automatica",
      permiso: "finanzas.cobranza-automatica.ver",
      sucursalId: "suc-001",
    });
    expect(alertas[0].titulo).toContain("A-cli-1");
  });
});
