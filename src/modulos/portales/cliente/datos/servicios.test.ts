import { beforeEach, describe, expect, it } from "vitest";

import { repoReservasDeSala } from "@/modulos/espacios";
import { repoCuentasPorCobrar } from "@/modulos/finanzas";
import {
  primeraCorrida,
  repoContratos,
  repoLocales,
  type ContratoFacturable,
} from "@/modulos/inmuebles";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ID_CLIENTE_DEMO_DEL_PORTAL } from "@/nucleo/sesion/semilla";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  cancelarReservaDelCliente,
  pagarRenta,
  prepararPago,
  reportarCaso,
} from "./servicios";

const CLIENTE = ID_CLIENTE_DEMO_DEL_PORTAL;

/** Una renta de diciembre del cliente en la sucursal pedida. */
async function rentaEn(sucursalId: string, clienteId = CLIENTE): Promise<string> {
  const contrato: ContratoFacturable = {
    id: `ctr-${sucursalId}-${clienteId}`,
    sucursalId,
    clienteId,
    inicio: "2025-01-03",
    fin: "2028-01-01",
    rentaMensual: 10_000,
    mesesGracia: 0,
  };
  const [renta] = primeraCorrida([contrato], [], "2026-12-05");
  const creada = await repoCuentasPorCobrar.crear({
    ...renta,
    folio: `REN-${sucursalId}`,
  });
  return creada.id;
}

async function localDelCliente(clienteId: string) {
  const contrato = (await repoContratos.listarTodas()).find(
    (c) => c.clienteId === clienteId && c.estado === "VIGENTE",
  );
  const local = (await repoLocales.listarTodas()).find((l) => l.id === contrato?.localId);
  if (!local) throw new Error("Falta la semilla del local");
  return local;
}

describe("pagar una renta desde el portal", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("preparar el pago dos veces devuelve la misma liga", async () => {
    const cuentaId = await rentaEn("suc-001");
    const primera = await prepararPago(CLIENTE, cuentaId);
    const segunda = await prepararPago(CLIENTE, cuentaId);
    expect(segunda.id).toBe(primera.id);
    expect(primera.clienteId).toBe(CLIENTE);
  });

  it("pagar con tarjeta deja la renta sin saldo aunque sea de otra sucursal", async () => {
    const cuentaId = await rentaEn("suc-002");
    const liga = await prepararPago(CLIENTE, cuentaId);
    expect(liga.sucursalId).toBe("suc-002");
    const pagada = await pagarRenta(CLIENTE, liga.id, "TARJETA");
    expect(pagada.depositoId).toBeDefined();
    const cuenta = (await repoCuentasPorCobrar.listarTodas()).find(
      (c) => c.id === cuentaId,
    );
    expect(cuenta?.saldo).toBe(0);
  });

  it("una cuenta o una liga de otro cliente se rechazan con ErrorDeNegocio", async () => {
    const ajena = await rentaEn("suc-001", "cli-0005");
    await expect(prepararPago(CLIENTE, ajena)).rejects.toBeInstanceOf(ErrorDeNegocio);
    const liga = await prepararPago("cli-0005", ajena);
    await expect(pagarRenta(CLIENTE, liga.id, "TRANSFERENCIA")).rejects.toThrow(
      "entre las tuyas",
    );
  });
});

describe("reportar un caso desde el portal", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("abre el caso con canal Portal y el cliente de la sesión", async () => {
    const local = await localDelCliente(CLIENTE);
    const caso = await reportarCaso(CLIENTE, {
      plazaId: local.plazaId,
      localId: local.id,
      tipo: "FALLA",
      descripcion: "No enciende la luz del aparador",
    });
    expect(caso).toMatchObject({
      canal: "PORTAL",
      clienteId: CLIENTE,
      estatus: "RECIBIDO",
      sucursalId: local.sucursalId,
    });
  });

  it("rechaza un local ajeno o sin local", async () => {
    const ajeno = await localDelCliente("cli-0005");
    await expect(
      reportarCaso(CLIENTE, {
        plazaId: ajeno.plazaId,
        localId: ajeno.id,
        tipo: "FALLA",
        descripcion: "Un local que no es mío",
      }),
    ).rejects.toBeInstanceOf(ErrorDeNegocio);
    await expect(
      reportarCaso(CLIENTE, {
        plazaId: ajeno.plazaId,
        tipo: "OTRO",
        descripcion: "Sin local",
      }),
    ).rejects.toThrow("tus locales");
  });
});

describe("cancelar una reserva de sala desde el portal", () => {
  beforeEach(() => prepararDatosDePrueba());

  /** Una reserva pendiente de mañana en adelante, del cliente demo o de otro. */
  async function reservaFutura(delCliente: boolean): Promise<string> {
    const reserva = (await repoReservasDeSala.listarTodas()).find(
      (r) =>
        r.estado === "RESERVADA" &&
        r.fecha > "2026-12-07" &&
        (r.clienteId === CLIENTE) === delCliente,
    );
    if (!reserva) throw new Error("Falta la semilla de la reserva");
    return reserva.id;
  }

  it("cancela una reserva propia que no ha empezado", async () => {
    const propia = await reservaFutura(true);
    expect((await cancelarReservaDelCliente(CLIENTE, propia)).estado).toBe("CANCELADA");
  });

  it("rechaza una reserva ajena o inexistente con ErrorDeNegocio y no la toca", async () => {
    const ajena = await reservaFutura(false);
    await expect(cancelarReservaDelCliente(CLIENTE, ajena)).rejects.toBeInstanceOf(
      ErrorDeNegocio,
    );
    await expect(cancelarReservaDelCliente(CLIENTE, "rsv-9999")).rejects.toThrow(
      "entre las tuyas",
    );
    const intacta = (await repoReservasDeSala.listarTodas()).find((r) => r.id === ajena);
    expect(intacta?.estado).toBe("RESERVADA");
  });
});
