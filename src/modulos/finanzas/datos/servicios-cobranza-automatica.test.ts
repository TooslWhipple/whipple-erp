import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { repoClientes, type Cliente } from "@/modulos/catalogos";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { repoMensajes } from "@/nucleo/mensajeria";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";

import { repoCuentasPorCobrar } from "./repositorios";
import {
  repoEnviosCobranza,
  repoReglasCobranza,
} from "./repositorios-cobranza-automatica";
import { repoLigasDePago } from "./repositorios-pagos";
import { ejecutarCobranza, guardarRegla } from "./servicios-cobranza-automatica";

/** Vence 10 días antes del día de las pruebas (2026-12-07). */
const VENCIDA = "2026-11-27";

async function clienteCon(rfc: string, cambios: Partial<Cliente>): Promise<Cliente> {
  return repoClientes.crear({
    nombre: `Cliente ${rfc}`,
    rfc,
    tipoPersona: "MORAL",
    diasCredito: 30,
    activo: true,
    ...cambios,
  });
}

async function cuentaVencida(clienteId: string, folio: string): Promise<string> {
  const cuenta = await repoCuentasPorCobrar.crear({
    folio,
    descripcion: "Venta vencida",
    fechaEmision: "2026-10-28",
    fechaVencimiento: VENCIDA,
    subtotal: 1_000,
    iva: 160,
    total: 1_160,
    pagado: 0,
    saldo: 1_160,
    moneda: "MXN",
    cancelada: false,
    origen: "MANUAL",
    clienteId,
  });
  return cuenta.id;
}

/** Deja una sola regla activa en la sucursal: «días vencida mayor a 7». */
async function soloUnaRegla(incluirLiga: boolean): Promise<void> {
  for (const regla of await repoReglasCobranza.listar()) {
    await repoReglasCobranza.eliminar(regla.id);
  }
  await guardarRegla({
    campo: "DIAS_VENCIDA",
    operador: "MAYOR",
    dias: 7,
    plantilla: "RECORDATORIO_PAGO",
    canal: "WHATSAPP",
    incluirLiga,
    activa: true,
  });
}

async function enviosDe(cuentaId: string) {
  return (await repoEnviosCobranza.listarTodas()).filter(
    (envio) => envio.cuentaId === cuentaId,
  );
}

describe("servicios de la cobranza automática", () => {
  const original = storeConfiguracion.getState().solucionesActivas;
  beforeEach(() => prepararDatosDePrueba());
  afterEach(() => storeConfiguracion.setState({ solucionesActivas: original }));

  it("avisa al cliente con teléfono, deja fallido al que no tiene contacto y no repite", async () => {
    await soloUnaRegla(false);
    const conTelefono = await clienteCon("CTE200101AB1", { telefono: "8110002233" });
    const sinContacto = await clienteCon("CTE200101AB2", {});
    const cuentaA = await cuentaVencida(conTelefono.id, "COB-A");
    const cuentaB = await cuentaVencida(sinContacto.id, "COB-B");

    const resultado = await ejecutarCobranza();
    expect(resultado.enviados).toBeGreaterThanOrEqual(1);
    expect(resultado.fallidos).toBeGreaterThanOrEqual(1);
    const [enviado] = await enviosDe(cuentaA);
    expect(enviado).toMatchObject({ estado: "ENVIADO", canal: "WHATSAPP" });
    expect((await repoMensajes.obtener(enviado.mensajeId ?? ""))?.cuerpo).toContain(
      "COB-A",
    );
    const [fallido] = await enviosDe(cuentaB);
    expect(fallido).toMatchObject({
      estado: "FALLIDO",
      motivoFalla: "Falta el contacto del destinatario.",
    });

    const total = (await repoEnviosCobranza.listarTodas()).length;
    const segunda = await ejecutarCobranza();
    expect(segunda.enviados + segunda.fallidos).toBe(0);
    expect(await repoEnviosCobranza.listarTodas()).toHaveLength(total);
  });

  it("con la regla pidiendo liga, crea una y su URL va en el texto; con pagos apagado, sin liga", async () => {
    await soloUnaRegla(true);
    const cliente = await clienteCon("CTE200101AB3", { telefono: "8110002244" });
    const cuentaId = await cuentaVencida(cliente.id, "COB-L");
    const resultado = await ejecutarCobranza();
    expect(resultado.ligas).toBeGreaterThanOrEqual(1);
    const [envio] = await enviosDe(cuentaId);
    const liga = await repoLigasDePago.obtener(envio.ligaId ?? "");
    expect(liga?.monto).toBe(1_160);
    const mensaje = await repoMensajes.obtener(envio.mensajeId ?? "");
    expect(mensaje?.cuerpo).toContain(`https://pagos.grupodemo.mx/liga/${liga?.token}`);

    storeConfiguracion.setState({
      solucionesActivas: original.filter((id) => id !== "pagos-y-conciliacion"),
    });
    const otro = await clienteCon("CTE200101AB4", { telefono: "8110002255" });
    const sinLiga = await cuentaVencida(otro.id, "COB-S");
    await ejecutarCobranza();
    const [envioSinLiga] = await enviosDe(sinLiga);
    expect(envioSinLiga.ligaId).toBeUndefined();
    expect(
      (await repoMensajes.obtener(envioSinLiga.mensajeId ?? ""))?.cuerpo,
    ).not.toContain("Paga en línea");
  });
});
