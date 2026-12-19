import { describe, expect, it } from "vitest";

import {
  canalSegunContacto,
  compararDias,
  describirRegla,
  etapaDeGestion,
  evaluarReglas,
  tableroDeCartera,
  type EnvioDeCobranza,
  type ReglaDeCobranza,
} from "./cobranza";
import type { CuentaPorCobrar, Pago, Seguimiento } from "./tipos";

const HOY = "2026-12-15";
const MOMENTO = "2026-12-01T10:00:00";

function regla(id: string, cambios: Partial<ReglaDeCobranza>): ReglaDeCobranza {
  return {
    id,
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
    ...cambios,
  };
}

function cuenta(
  id: string,
  clienteId: string,
  vence: string,
  cambios: Partial<CuentaPorCobrar> = {},
): CuentaPorCobrar {
  return {
    id,
    sucursalId: "suc-001",
    folio: `A-${id}`,
    descripcion: "Venta",
    fechaEmision: "2026-10-01",
    fechaVencimiento: vence,
    subtotal: 1_000,
    iva: 160,
    total: 1_160,
    pagado: 0,
    saldo: 1_160,
    moneda: "MXN",
    cancelada: false,
    origen: "FACTURA_VENTA",
    clienteId,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...cambios,
  };
}

function envio(
  reglaId: string,
  cuentaId: string,
  estado: EnvioDeCobranza["estado"],
  fecha: string,
): EnvioDeCobranza {
  return {
    id: `env-${reglaId}-${cuentaId}-${fecha}`,
    sucursalId: "suc-001",
    reglaId,
    cuentaId,
    clienteId: "cli-1",
    canal: "WHATSAPP",
    estado,
    fecha,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

describe("reglas de cobranza", () => {
  it("compara días y describe la regla como la captura", () => {
    expect(compararDias(9, "MAYOR", 7)).toBe(true);
    expect(compararDias(7, "MAYOR_O_IGUAL", 7)).toBe(true);
    expect(compararDias(7, "MENOR", 7)).toBe(false);
    expect(describirRegla(regla("r", {}))).toBe(
      "Si Días vencidos es Mayor que 7 Días enviar: Recordatorio de pago",
    );
  });

  it("WhatsApp pasa a correo sin teléfono", () => {
    expect(canalSegunContacto("WHATSAPP", { correo: "a@b.mx" })).toBe("CORREO");
    expect(canalSegunContacto("WHATSAPP", { telefono: "81", correo: "a@b.mx" })).toBe(
      "WHATSAPP",
    );
    expect(canalSegunContacto("WHATSAPP", {})).toBe("WHATSAPP");
  });
});

describe("evaluarReglas", () => {
  const vencida = regla("r-7", {});

  it("con dos cuentas del cliente, envía por la más cercana al umbral", () => {
    const envios = evaluarReglas(
      [vencida],
      [cuenta("c30", "cli-1", "2026-11-15"), cuenta("c9", "cli-1", "2026-12-06")],
      [],
      HOY,
    );
    expect(envios.map((e) => [e.cuenta.id, e.dias])).toEqual([["c9", 9]]);
  });

  it("igual a 3 días para vencer: la que vence en 3 entra y la de 4 no", () => {
    const porVencer = regla("r-3", {
      campo: "DIAS_PARA_VENCER",
      operador: "IGUAL",
      dias: 3,
    });
    const envios = evaluarReglas(
      [porVencer],
      [cuenta("c3", "cli-1", "2026-12-18"), cuenta("c4", "cli-2", "2026-12-19")],
      [],
      HOY,
    );
    expect(envios.map((e) => e.cuenta.id)).toEqual(["c3"]);
  });

  it("no repite un aviso; un fallido de ayer se reintenta y uno de hoy no", () => {
    const cuentas = [cuenta("c9", "cli-1", "2026-12-06")];
    expect(
      evaluarReglas(
        [vencida],
        cuentas,
        [envio("r-7", "c9", "ENVIADO", "2026-12-10")],
        HOY,
      ),
    ).toEqual([]);
    expect(
      evaluarReglas(
        [vencida],
        cuentas,
        [envio("r-7", "c9", "FALLIDO", "2026-12-14")],
        HOY,
      ),
    ).toHaveLength(1);
    expect(
      evaluarReglas([vencida], cuentas, [envio("r-7", "c9", "FALLIDO", HOY)], HOY),
    ).toEqual([]);
  });

  it("con dos reglas que coinciden, solo la más severa; al día siguiente la otra no envía", () => {
    const quince = regla("r-15", { dias: 15 });
    const cuentas = [cuenta("c20", "cli-1", "2026-11-25")];
    const hoy = evaluarReglas([vencida, quince], cuentas, [], HOY);
    expect(hoy.map((e) => e.regla.id)).toEqual(["r-15"]);
    const manana = evaluarReglas(
      [vencida, quince],
      cuentas,
      [envio("r-15", "c20", "ENVIADO", HOY)],
      "2026-12-16",
    );
    expect(manana).toEqual([]);
  });

  it("un cliente que ya recibió un aviso hoy no recibe otro por otra cuenta", () => {
    expect(
      evaluarReglas(
        [vencida],
        [cuenta("c9", "cli-1", "2026-12-06"), cuenta("c30", "cli-1", "2026-11-15")],
        [envio("r-7", "c9", "ENVIADO", HOY)],
        HOY,
      ),
    ).toEqual([]);
  });

  it("ignora reglas inactivas y cuentas en dólares, canceladas o sin saldo", () => {
    expect(
      evaluarReglas(
        [vencida, regla("r-off", { activa: false, dias: 1 })],
        [
          cuenta("usd", "cli-1", "2026-12-01", { moneda: "USD" }),
          cuenta("can", "cli-2", "2026-12-01", { cancelada: true }),
          cuenta("sal", "cli-3", "2026-12-01", { saldo: 0 }),
        ],
        [],
        HOY,
      ),
    ).toEqual([]);
  });
});

describe("etapaDeGestion", () => {
  const seguimiento = (cuentaId: string, proximaFecha: string): Seguimiento => ({
    id: `seg-${cuentaId}`,
    sucursalId: "suc-001",
    cuentaId,
    tipo: "LLAMADA",
    resultado: "PROMESA_DE_PAGO",
    descripcion: "Promete pagar",
    proximaFecha,
    registradoPor: "usr-003",
    creadoEn: "2026-12-10T10:00:00",
    actualizadoEn: "2026-12-10T10:00:00",
  });
  const cobro = (cuentaId: string, fecha: string): Pago => ({
    id: `pag-${cuentaId}`,
    sucursalId: "suc-001",
    tipo: "COBRO",
    cuentaId,
    monto: 500,
    fecha,
    metodo: "TRANSFERENCIA",
    registradoPor: "usr-003",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  });

  it("una promesa de ayer sin fecha futura no está en promesa", () => {
    const vencidaSinFecha = cuenta("c1", "cli-1", "2026-12-01");
    expect(
      etapaDeGestion(vencidaSinFecha, [seguimiento("c1", "2026-12-14")], [], [], HOY),
    ).toBe("VENCIDA_SIN_GESTION");
    expect(etapaDeGestion(vencidaSinFecha, [seguimiento("c1", HOY)], [], [], HOY)).toBe(
      "PROMESA_DE_PAGO",
    );
  });

  it("cobrada del todo hace 3 días está pagada; con cobro parcial y saldo, no", () => {
    expect(
      etapaDeGestion(
        cuenta("c2", "cli-1", "2026-12-20", { saldo: 0, pagado: 1_160 }),
        [],
        [],
        [cobro("c2", "2026-12-12")],
        HOY,
      ),
    ).toBe("PAGADA");
    expect(
      etapaDeGestion(
        cuenta("c3", "cli-1", "2026-12-20", { saldo: 660, pagado: 500 }),
        [],
        [],
        [cobro("c3", "2026-12-12")],
        HOY,
      ),
    ).toBe("POR_VENCER");
  });

  it("un recordatorio enviado hace menos de 14 días marca la etapa", () => {
    expect(
      etapaDeGestion(
        cuenta("c9", "cli-1", "2026-12-06"),
        [],
        [envio("r-7", "c9", "ENVIADO", "2026-12-10")],
        [],
        HOY,
      ),
    ).toBe("RECORDATORIO_ENVIADO");
  });

  it("el tablero pone cada cuenta en su rango y su etapa", () => {
    const tarjetas = tableroDeCartera(
      [cuenta("c40", "cli-1", "2026-11-05"), cuenta("c0", "cli-2", "2026-12-20")],
      [],
      [],
      [],
      new Map([["cli-1", "Obras del Norte"]]),
      HOY,
    );
    expect(tarjetas.map((t) => [t.cuenta.id, t.rango, t.etapa, t.cliente])).toEqual([
      ["c40", "31-60", "VENCIDA_SIN_GESTION", "Obras del Norte"],
      ["c0", "CORRIENTE", "POR_VENCER", "cli-2"],
    ]);
  });
});
