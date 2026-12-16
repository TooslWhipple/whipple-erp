import { beforeEach, describe, expect, it } from "vitest";

import { repoClientes, type Cliente } from "@/modulos/catalogos";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { repoCuentasPorCobrar } from "./repositorios";
import { repoLineasDeCredito } from "./repositorios-credito";
import { enviarEstadoDeCuenta, resumenDeCreditoDeCliente } from "./servicios-credito";

const HOY = "2026-12-07";

async function clienteNuevo(cambios: Partial<Cliente> = {}): Promise<Cliente> {
  return repoClientes.crear({
    nombre: "Constructora de Prueba",
    rfc: "CPR200101AB1",
    tipoPersona: "MORAL",
    telefono: "8110001122",
    correo: "pagos@prueba.mx",
    diasCredito: 30,
    activo: true,
    ...cambios,
  });
}

async function cargo(clienteId: string, saldo: number, vence: string): Promise<void> {
  await repoCuentasPorCobrar.crear({
    folio: `PR-${saldo}`,
    descripcion: "Factura de prueba",
    fechaEmision: "2026-11-20",
    fechaVencimiento: vence,
    subtotal: saldo,
    iva: 0,
    total: saldo,
    pagado: 0,
    saldo,
    moneda: "MXN",
    cancelada: false,
    origen: "MANUAL",
    clienteId,
  });
}

describe("servicios de crédito", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("el resumen de un cliente con línea trae disponible y semáforo; sin línea, solo cartera", async () => {
    const cliente = await clienteNuevo();
    await cargo(cliente.id, 38_000, "2026-12-20");
    expect(await resumenDeCreditoDeCliente(cliente.id)).toMatchObject({
      saldo: 38_000,
      semaforo: "SIN_LINEA",
    });
    expect((await resumenDeCreditoDeCliente(cliente.id)).disponible).toBeUndefined();
    await repoLineasDeCredito.crear({
      clienteId: cliente.id,
      limite: 100_000,
      plazoDias: 30,
      estado: "ACTIVA",
      vigenteDesde: HOY,
    });
    const resumen = await resumenDeCreditoDeCliente(cliente.id);
    expect(resumen).toMatchObject({
      disponible: 62_000,
      semaforo: "AL_CORRIENTE",
      proximoVencimiento: "2026-12-20",
    });
    expect(resumen.porcentajeDisponible).toBeCloseTo(0.62, 5);
  });

  it("el estado de cuenta va por WhatsApp, pasa a correo sin teléfono y falla sin contacto", async () => {
    const conTelefono = await clienteNuevo();
    expect(await enviarEstadoDeCuenta(conTelefono.id)).toMatchObject({
      canal: "WHATSAPP",
      estado: "ENVIADO",
    });
    const soloCorreo = await clienteNuevo({ rfc: "CPR200101AB2", telefono: undefined });
    const correo = await enviarEstadoDeCuenta(soloCorreo.id);
    expect(correo).toMatchObject({ canal: "CORREO", estado: "ENVIADO" });
    expect(correo.asunto).toContain("estado de cuenta");
    const sinContacto = await clienteNuevo({
      rfc: "CPR200101AB3",
      telefono: undefined,
      correo: undefined,
    });
    expect(await enviarEstadoDeCuenta(sinContacto.id)).toMatchObject({
      estado: "FALLIDO",
      motivoFalla: "Falta el contacto del destinatario.",
    });
  });
});
