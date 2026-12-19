import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { repoClientes } from "@/modulos/catalogos";
import { configurarContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { repoMensajes } from "@/nucleo/mensajeria";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";

import { fechasDeContacto } from "../dominio/contactos";
import { repoCotizaciones, repoPedidos, repoProspectos } from "./repositorios";
import {
  repoActividadesHechas,
  repoAvisos,
  repoContactosDeCliente,
  repoPlantillasDeAviso,
} from "./repositorios-comercial";
import {
  descartarAviso,
  editarAviso,
  enviarAviso,
  guardarPlantilla,
  marcarActividadHecha,
  proponerAvisoDeCotizacion,
  proponerAvisoDePedido,
  proponerAvisoDeSeguimiento,
  registrarContactoDeCliente,
} from "./servicios-comercial";

const solucionesOriginales = storeConfiguracion.getState().solucionesActivas;

function conSoluciones(...prendidas: IdSolucion[]) {
  storeConfiguracion.setState({
    solucionesActivas: [
      ...solucionesOriginales.filter(
        (id) => id !== "avisos-por-whatsapp" && id !== "ventas-y-crm",
      ),
      ...prendidas,
    ],
  });
}

beforeEach(() => {
  prepararDatosDePrueba();
  conSoluciones("avisos-por-whatsapp", "ventas-y-crm");
});

afterEach(() => storeConfiguracion.setState({ solucionesActivas: solucionesOriginales }));

async function cotizacionAvisable() {
  const cotizacion = (await repoCotizaciones.listar()).find(
    (c) => c.estado === "ENVIADA" && c.vigencia >= "2026-12-07" && c.clienteId,
  );
  if (!cotizacion) throw new Error("La semilla no trae una cotización enviada vigente.");
  return cotizacion;
}

async function clienteActivo() {
  const cliente = (await repoClientes.listarTodas()).find((c) => c.activo && c.telefono);
  if (!cliente) throw new Error("La semilla no trae un cliente activo con teléfono.");
  return cliente;
}

describe("avisos por WhatsApp", () => {
  it("proponer el aviso de una cotización arma el texto con su folio", async () => {
    const cotizacion = await cotizacionAvisable();
    const avisos = await repoAvisos.listarTodas();
    for (const aviso of avisos.filter((a) => a.origen.id === cotizacion.id)) {
      await repoAvisos.eliminar(aviso.id);
    }
    const aviso = await proponerAvisoDeCotizacion(cotizacion.id);
    expect(aviso.estado).toBe("BORRADOR");
    expect(aviso.cuerpo).toContain(cotizacion.folio);
    expect(aviso.sucursalId).toBe(cotizacion.sucursalId);
    expect((await proponerAvisoDeCotizacion(cotizacion.id)).id).toBe(aviso.id);
  });

  it("enviar a un cliente con teléfono crea el mensaje y cuenta como contacto", async () => {
    const cliente = await clienteActivo();
    const borrador = await proponerAvisoDeSeguimiento(cliente.id);
    const enviado = await enviarAviso(borrador.id);
    expect(enviado.estado).toBe("ENVIADO");
    expect(enviado.enviadoEn).toBe(contextoDatos().ahora);
    const mensaje = await repoMensajes.obtener(enviado.mensajeId ?? "");
    expect(mensaje).toMatchObject({
      canal: "WHATSAPP",
      estado: "ENVIADO",
      automatico: false,
    });
    const fechas = fechasDeContacto(cliente.id, {
      contactos: await repoContactosDeCliente.listarTodas(),
      prospectos: await repoProspectos.listarTodas(),
      avisos: await repoAvisos.listarTodas(),
    });
    expect(fechas).toContain("2026-12-07");
    await expect(enviarAviso(borrador.id)).rejects.toThrow("ya se envió");
  });

  it("enviar a uno sin teléfono lanza el motivo y el aviso sigue en borrador", async () => {
    const cliente = await repoClientes.crear({
      nombre: "Cliente Sin Teléfono",
      rfc: "CST200101AA1",
      tipoPersona: "MORAL",
      diasCredito: 0,
      activo: true,
    });
    const borrador = await proponerAvisoDeSeguimiento(cliente.id);
    await expect(enviarAviso(borrador.id)).rejects.toThrow("Teléfono no capturado");
    expect((await repoAvisos.obtener(borrador.id))?.estado).toBe("BORRADOR");
    expect(await repoMensajes.listarTodas()).toHaveLength(0);
  });

  it("con avisos-por-whatsapp o ventas-y-crm apagada, proponerAvisoDePedido no crea nada", async () => {
    const pedido = (await repoPedidos.listar()).find((p) => p.estado === "ABIERTO");
    if (!pedido) throw new Error("La semilla no trae pedidos abiertos.");
    const antes = (await repoAvisos.listarTodas()).length;
    conSoluciones("ventas-y-crm");
    expect(await proponerAvisoDePedido("PEDIDO_CANCELADO", pedido)).toBeUndefined();
    conSoluciones("avisos-por-whatsapp");
    expect(await proponerAvisoDePedido("PEDIDO_CANCELADO", pedido)).toBeUndefined();
    expect(await repoAvisos.listarTodas()).toHaveLength(antes);
    conSoluciones("avisos-por-whatsapp", "ventas-y-crm");
    const aviso = await proponerAvisoDePedido("PEDIDO_CANCELADO", pedido);
    expect(aviso?.cuerpo).toContain(pedido.folio);
    expect(await proponerAvisoDePedido("PEDIDO_CANCELADO", pedido)).toBeUndefined();
  });

  it("editar y descartar solo valen en borradores", async () => {
    const cliente = await clienteActivo();
    const borrador = await proponerAvisoDeSeguimiento(cliente.id);
    expect((await editarAviso(borrador.id, "  Hola, ¿cómo va todo?  ")).cuerpo).toBe(
      "Hola, ¿cómo va todo?",
    );
    await expect(editarAviso(borrador.id, " ")).rejects.toThrow("Escribe el texto");
    expect((await descartarAviso(borrador.id)).estado).toBe("DESCARTADO");
    await expect(editarAviso(borrador.id, "Otro texto")).rejects.toThrow("por enviar");
    await expect(descartarAviso(borrador.id)).rejects.toThrow("por enviar");
  });

  it("el seguimiento va a nombre de quien lo redacta y no repite el borrador abierto", async () => {
    const cliente = await clienteActivo();
    const borrador = await proponerAvisoDeSeguimiento(cliente.id);
    expect(borrador).toMatchObject({
      evento: "SEGUIMIENTO",
      vendedorId: "usr-001",
      clienteId: cliente.id,
      sucursalId: "suc-001",
    });
    expect((await proponerAvisoDeSeguimiento(cliente.id)).id).toBe(borrador.id);
  });

  it("con «Todas las sucursales» el seguimiento pide elegir una sucursal", async () => {
    const cliente = await clienteActivo();
    const base = contextoDatos();
    configurarContextoDatos(() => ({ ...base, sucursalActivaId: null }));
    await expect(proponerAvisoDeSeguimiento(cliente.id)).rejects.toThrow(
      "Selecciona una sucursal",
    );
  });
});

describe("plantillas", () => {
  it("rechaza una variable inventada o de otro evento", async () => {
    const plantillas = await repoPlantillasDeAviso.listarTodas();
    const seguimiento = plantillas.find((p) => p.evento === "SEGUIMIENTO");
    const cotizacion = plantillas.find((p) => p.evento === "COTIZACION");
    if (!seguimiento || !cotizacion) throw new Error("Faltan plantillas.");
    await expect(guardarPlantilla(cotizacion.id, "Hola {{inventada}}")).rejects.toThrow(
      "{{inventada}}",
    );
    await expect(
      guardarPlantilla(seguimiento.id, "Hola {{cliente}}, {{folio}}"),
    ).rejects.toThrow("{{folio}}");
    const guardada = await guardarPlantilla(
      seguimiento.id,
      "Hola {{cliente}}, saludos de {{vendedor}}.",
    );
    expect(guardada.cuerpo).toBe("Hola {{cliente}}, saludos de {{vendedor}}.");
  });
});

describe("contactos con el cliente", () => {
  it("registra el contacto a nombre de quien lo captura y rechaza fecha futura o nota vacía", async () => {
    const cliente = await clienteActivo();
    const contacto = await registrarContactoDeCliente({
      clienteId: cliente.id,
      tipo: "VISITA",
      nota: "  Visita a obra  ",
    });
    expect(contacto).toMatchObject({
      fecha: "2026-12-07",
      nota: "Visita a obra",
      vendedorId: "usr-001",
    });
    await expect(
      registrarContactoDeCliente({
        clienteId: cliente.id,
        tipo: "LLAMADA",
        nota: "Hola",
        fecha: "2026-12-08",
      }),
    ).rejects.toThrow("futura");
    await expect(
      registrarContactoDeCliente({ clienteId: cliente.id, tipo: "LLAMADA", nota: "  " }),
    ).rejects.toThrow("Escribe");
  });
});

describe("actividades hechas", () => {
  it("marcar dos veces la misma actividad el mismo día deja una sola marca, y es por usuario", async () => {
    await marcarActividadHecha("ENTREGA:ped-0001");
    await marcarActividadHecha("ENTREGA:ped-0001");
    expect(await repoActividadesHechas.listarTodas()).toHaveLength(1);
    const base = contextoDatos();
    configurarContextoDatos(() => ({ ...base, usuarioId: "usr-010" }));
    await marcarActividadHecha("ENTREGA:ped-0001");
    const hechas = await repoActividadesHechas.listarTodas();
    expect(hechas.map((h) => h.usuarioId).sort()).toEqual(["usr-001", "usr-010"]);
  });
});
