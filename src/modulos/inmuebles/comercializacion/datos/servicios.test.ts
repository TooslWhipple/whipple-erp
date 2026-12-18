import { beforeEach, describe, expect, it } from "vitest";

import { repoClientes } from "@/modulos/catalogos";
import { repoContratos, repoLocales, type Local } from "@/modulos/inmuebles";
import { repoBitacora } from "@/nucleo/auditoria/bitacora";
import {
  autorizacionVigente,
  repoAutorizaciones,
  resolverPaso,
} from "@/nucleo/autorizaciones";
import { configurarContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { DOCUMENTOS_REQUERIDOS, tipoPersonaDe } from "../dominio/cotizacion";
import type { CotizacionRenta, DestinatarioCotizacion } from "../dominio/tipos";
import { TIPO_EXCEPCION } from "../dominio/excepcion";
import { repoCampanas } from "../../operacion/datos/repositorios";
import { EXCEPCIONES_DEMO } from "./demo";
import { repoCotizaciones } from "./repositorios";
import {
  cancelarContratoEnFirma,
  crearCotizacion,
  editarRenovacion,
  entregarDocumento,
  enviarCotizacion,
  generarContrato,
  liberarApartadosVencidos,
  registrarFirma,
  reenviarCotizacion,
  renovarContrato,
  solicitarExcepcion,
  type EntradaCotizacion,
} from "./servicios";

const VENDEDOR = "usr-010";
const DIRECTOR = "usr-001";
const FINANZAS = "usr-003";
const GERENTE = "usr-009";

/** Cambia de usuario o mueve el reloj sobre el mismo almacén. */
function como(cambios: { usuarioId?: string; ahora?: string; hoy?: string }) {
  const contexto = { ...contextoDatos(), ...cambios };
  configurarContextoDatos(() => contexto);
}

async function localDisponible(indice = 0): Promise<Local> {
  const libres = (await repoLocales.listar()).filter((l) => l.estatus === "DISPONIBLE");
  const local = libres[indice];
  if (!local) throw new Error("La semilla debe traer locales disponibles en la matriz.");
  return local;
}

async function primerCliente(): Promise<string> {
  const [cliente] = await repoClientes.listarTodas();
  return cliente.id;
}

function entrada(
  local: Local,
  destinatario: DestinatarioCotizacion,
  parcial: Partial<EntradaCotizacion> = {},
): EntradaCotizacion {
  return {
    destinatario,
    giro: "alimentos",
    nombreComercial: "Café de la prueba",
    rentaMensual: local.precioVigente,
    plazoMeses: 12,
    depositoMeses: 1,
    mesesGracia: 0,
    inicioContrato: "2027-01-01",
    reglaPactada: local.regla,
    vendedorId: VENDEDOR,
    ...parcial,
  };
}

/** Entrega todos los documentos que pide el tipo de persona del destinatario. */
async function completarExpediente(cotizacion: CotizacionRenta) {
  const tipo = tipoPersonaDe(cotizacion.destinatario, await repoClientes.listarTodas());
  for (const documento of DOCUMENTOS_REQUERIDOS[tipo]) {
    await entregarDocumento(cotizacion.id, documento);
  }
}

/** Cotización enviada, con el expediente completo y lista para generar su contrato. */
async function cotizacionLista(
  local: Local,
  destinatario: DestinatarioCotizacion,
  parcial: Partial<EntradaCotizacion> = {},
): Promise<CotizacionRenta> {
  const cotizacion = await crearCotizacion(
    local.id,
    entrada(local, destinatario, parcial),
  );
  await enviarCotizacion(cotizacion.id);
  await completarExpediente(cotizacion);
  return cotizacion;
}

beforeEach(() => prepararDatosDePrueba());

describe("generar el contrato", () => {
  it("con un candado en falla se rechaza", async () => {
    const local = await localDisponible();
    const cotizacion = await crearCotizacion(
      local.id,
      entrada(local, { tipo: "CLIENTE", clienteId: await primerCliente() }),
    );
    await enviarCotizacion(cotizacion.id);
    await expect(generarContrato(cotizacion.id)).rejects.toThrow(/expediente completo/i);
    expect(await repoCotizaciones.obtener(cotizacion.id)).toMatchObject({
      estado: "ENVIADA",
    });
  });

  it("registrar la firma deja el local OCUPADO con su cliente, giro y nombre comercial", async () => {
    const local = await localDisponible();
    const clienteId = await primerCliente();
    const cotizacion = await cotizacionLista(
      local,
      { tipo: "CLIENTE", clienteId },
      { giro: "salud", nombreComercial: "Farmacia del Parque" },
    );
    const contrato = await generarContrato(cotizacion.id);
    expect(contrato).toMatchObject({
      estado: "EN_FIRMA",
      clienteId,
      cotizacionId: cotizacion.id,
    });
    expect(await repoCotizaciones.obtener(cotizacion.id)).toMatchObject({
      estado: "CONTRATO_GENERADO",
      apartadoHasta: undefined,
    });
    expect((await repoLocales.obtener(local.id))?.estatus).toBe("EN_COTIZACION");

    await registrarFirma(contrato.id);
    expect((await repoContratos.obtener(contrato.id))?.estado).toBe("VIGENTE");
    expect(await repoLocales.obtener(local.id)).toMatchObject({
      estatus: "OCUPADO",
      clienteId,
      giro: "salud",
      nombreComercial: "Farmacia del Parque",
    });
    const eventos = await repoBitacora.listarTodas();
    expect(eventos.some((e) => e.accion === "ESTADO" && e.entidadId === local.id)).toBe(
      true,
    );
  });

  it("cancelar en firma deja el contrato y la cotización cancelados con el local disponible", async () => {
    const local = await localDisponible();
    const cotizacion = await cotizacionLista(local, {
      tipo: "CLIENTE",
      clienteId: await primerCliente(),
    });
    const contrato = await generarContrato(cotizacion.id);
    await cancelarContratoEnFirma(contrato.id);
    expect((await repoContratos.obtener(contrato.id))?.estado).toBe("CANCELADO");
    expect((await repoCotizaciones.obtener(cotizacion.id))?.estado).toBe("CANCELADA");
    expect((await repoLocales.obtener(local.id))?.estatus).toBe("DISPONIBLE");
  });

  it("un prospecto sin RFC válido no genera contrato y uno con RFC en uso se liga al cliente existente", async () => {
    const local = await localDisponible();
    const sinRfc = await cotizacionLista(local, {
      tipo: "PROSPECTO",
      prospecto: { nombre: "Prospecto sin RFC", tipoPersona: "MORAL" },
    });
    await expect(generarContrato(sinRfc.id)).rejects.toThrow(/RFC válido/);

    const otroLocal = await localDisponible(1);
    const [existente] = await repoClientes.listarTodas();
    const conRfc = await cotizacionLista(otroLocal, {
      tipo: "PROSPECTO",
      prospecto: {
        nombre: "Otro nombre, mismo RFC",
        rfc: existente.rfc.toLowerCase(),
        tipoPersona: existente.tipoPersona,
      },
    });
    const antes = (await repoClientes.listarTodas()).length;
    const contrato = await generarContrato(conRfc.id);
    expect(contrato.clienteId).toBe(existente.id);
    expect(await repoClientes.listarTodas()).toHaveLength(antes);
  });

  it("un prospecto con RFC nuevo se da de alta como cliente", async () => {
    const local = await localDisponible();
    const cotizacion = await cotizacionLista(local, {
      tipo: "PROSPECTO",
      prospecto: {
        nombre: "Heladería Polar, S.A. de C.V.",
        rfc: "HPO200101AB1",
        tipoPersona: "MORAL",
        contacto: "81 1111 2222",
      },
    });
    const contrato = await generarContrato(cotizacion.id);
    expect(await repoClientes.obtener(contrato.clienteId)).toMatchObject({
      nombre: "Heladería Polar, S.A. de C.V.",
      rfc: "HPO200101AB1",
      tipoPersona: "MORAL",
      telefono: "81 1111 2222",
    });
  });

  it("bajo el mínimo pasa con la excepción autorizada por Dirección y aplicada por Finanzas", async () => {
    const local = await localDisponible();
    como({ usuarioId: VENDEDOR });
    const cotizacion = await cotizacionLista(
      local,
      { tipo: "CLIENTE", clienteId: await primerCliente() },
      { rentaMensual: local.precioMinimo - 500 },
    );
    await expect(generarContrato(cotizacion.id)).rejects.toThrow(/mínimo/);
    const solicitud = await solicitarExcepcion(cotizacion.id, "Cliente ancla");
    expect(solicitud.importe).toBe(local.precioMinimo - 500);
    como({ usuarioId: DIRECTOR });
    await resolverPaso(solicitud.id, "AUTORIZAR");
    como({ usuarioId: FINANZAS });
    await resolverPaso(solicitud.id, "AUTORIZAR");
    como({ usuarioId: GERENTE });
    expect((await generarContrato(cotizacion.id)).estado).toBe("EN_FIRMA");
  });
});

describe("apartado de 72 horas", () => {
  it("enviar sobre un local con apartado vigente de otra cotización se rechaza", async () => {
    const local = await localDisponible();
    const clienteId = await primerCliente();
    const primera = await crearCotizacion(
      local.id,
      entrada(local, { tipo: "CLIENTE", clienteId }),
    );
    const segunda = await crearCotizacion(
      local.id,
      entrada(local, { tipo: "CLIENTE", clienteId }),
    );
    await enviarCotizacion(primera.id);
    await expect(enviarCotizacion(segunda.id)).rejects.toThrow(ErrorDeNegocio);
    await expect(enviarCotizacion(segunda.id)).rejects.toThrow(primera.folio);
  });

  it("la tarea no libera un local apartado por otra cotización", async () => {
    const local = await localDisponible();
    const clienteId = await primerCliente();
    const primera = await crearCotizacion(
      local.id,
      entrada(local, { tipo: "CLIENTE", clienteId }),
    );
    const segunda = await crearCotizacion(
      local.id,
      entrada(local, { tipo: "CLIENTE", clienteId }),
    );
    await enviarCotizacion(primera.id);
    // Vence el apartado de la primera y, antes de que corra la tarea, se envía la segunda.
    como({ ahora: "2026-12-10T11:00:00-06:00", hoy: "2026-12-10" });
    await enviarCotizacion(segunda.id);
    const resultado = await liberarApartadosVencidos();
    expect(resultado.locales).toBe(0);
    expect((await repoCotizaciones.obtener(primera.id))?.apartadoHasta).toBeUndefined();
    expect((await repoLocales.obtener(local.id))?.estatus).toBe("EN_COTIZACION");
  });

  it("la tarea libera el local cuando ya nadie lo retiene", async () => {
    const local = await localDisponible();
    const cotizacion = await crearCotizacion(
      local.id,
      entrada(local, { tipo: "CLIENTE", clienteId: await primerCliente() }),
    );
    await enviarCotizacion(cotizacion.id);
    como({ ahora: "2026-12-10T10:00:00-06:00", hoy: "2026-12-10" });
    const resultado = await liberarApartadosVencidos();
    expect(resultado.locales).toBeGreaterThanOrEqual(1);
    expect((await repoLocales.obtener(local.id))?.estatus).toBe("DISPONIBLE");
    // Con el apartado vencido se puede volver a enviar, y eso lo renueva.
    await enviarCotizacion(cotizacion.id);
    expect((await repoCotizaciones.obtener(cotizacion.id))?.apartadoHasta).toBe(
      "2026-12-13T10:00:00-06:00",
    );
  });
});

describe("reenviar la cotización", () => {
  it("no cambia estado, vigencia ni apartado y deja el reenvío en la bitácora", async () => {
    const local = await localDisponible();
    const cotizacion = await crearCotizacion(
      local.id,
      entrada(local, { tipo: "CLIENTE", clienteId: await primerCliente() }),
    );
    const enviada = await enviarCotizacion(cotizacion.id);
    await reenviarCotizacion(cotizacion.id, "WHATSAPP");
    expect(await repoCotizaciones.obtener(cotizacion.id)).toMatchObject({
      estado: "ENVIADA",
      vigenteHasta: enviada.vigenteHasta,
      apartadoHasta: enviada.apartadoHasta,
    });
    const eventos = await repoBitacora.listarTodas();
    expect(
      eventos.some(
        (e) =>
          e.entidadId === cotizacion.id &&
          e.descripcion === `${cotizacion.folio} reenviada por WhatsApp (simulado)`,
      ),
    ).toBe(true);
  });

  it("sin enviar o con el apartado vencido no se reenvía", async () => {
    const local = await localDisponible();
    const cotizacion = await crearCotizacion(
      local.id,
      entrada(local, { tipo: "CLIENTE", clienteId: await primerCliente() }),
    );
    await expect(reenviarCotizacion(cotizacion.id, "CORREO")).rejects.toThrow(
      ErrorDeNegocio,
    );
    await enviarCotizacion(cotizacion.id);
    como({ ahora: "2026-12-10T10:00:00-06:00", hoy: "2026-12-10" });
    await expect(reenviarCotizacion(cotizacion.id, "CORREO")).rejects.toThrow(
      ErrorDeNegocio,
    );
  });
});

describe("renovación", () => {
  it("una segunda renovación abierta se rechaza", async () => {
    const vigente = (await repoContratos.listar()).find(
      (c) => c.estado === "VIGENTE" && c.inicio <= contextoDatos().hoy,
    );
    if (!vigente)
      throw new Error("La semilla debe traer contratos vigentes en la matriz.");
    const renovacion = await renovarContrato(vigente.id);
    expect(renovacion).toMatchObject({
      estado: "BORRADOR",
      contratoAnteriorId: vigente.id,
    });
    await expect(renovarContrato(vigente.id)).rejects.toThrow(renovacion.folio);
    await expect(
      editarRenovacion(renovacion.id, { rentaMensual: 1, plazoMeses: 61 }),
    ).rejects.toThrow(/plazo/);
  });
});

describe("excepciones de demostración", () => {
  it("la autorización de demostración se ubica por tipo y origen y coincide en folio y sucursal con su cotización", async () => {
    const todas = await repoAutorizaciones.listarTodas();
    for (const excepcion of EXCEPCIONES_DEMO) {
      const autorizacion = autorizacionVigente(
        TIPO_EXCEPCION,
        excepcion.cotizacionId,
        todas,
      );
      const cotizacion = await repoCotizaciones.obtener(excepcion.cotizacionId);
      expect(autorizacion?.estado).toBe(excepcion.estado);
      expect(autorizacion?.origen.etiqueta).toBe(cotizacion?.folio);
      expect(autorizacion?.sucursalId).toBe(cotizacion?.sucursalId);
    }
  });
});

describe("origen y campaña del prospecto", () => {
  const prospecto = (campanaId?: string): DestinatarioCotizacion => ({
    tipo: "PROSPECTO",
    prospecto: {
      nombre: "Heladería del Parque",
      tipoPersona: "MORAL",
      origen: "EVENTO",
      ...(campanaId ? { campanaId } : {}),
    },
  });

  it("guardar una cotización a prospecto conserva origen y campaña", async () => {
    const local = await localDisponible();
    const [campana] = (await repoCampanas.listar()).filter(
      (c) => c.sucursalId === local.sucursalId,
    );
    const cotizacion = await crearCotizacion(
      local.id,
      entrada(local, prospecto(campana.id)),
    );
    expect(cotizacion.destinatario).toMatchObject({
      tipo: "PROSPECTO",
      prospecto: { origen: "EVENTO", campanaId: campana.id },
    });
  });

  it("rechaza una campaña inexistente o de otra sucursal", async () => {
    const local = await localDisponible();
    await expect(
      crearCotizacion(local.id, entrada(local, prospecto("cmp-9999"))),
    ).rejects.toThrow(ErrorDeNegocio);
    const ajena = (await repoCampanas.listarTodas()).find(
      (c) => c.sucursalId !== local.sucursalId,
    );
    if (!ajena) throw new Error("La semilla debe traer campañas en las dos sucursales.");
    await expect(
      crearCotizacion(local.id, entrada(local, prospecto(ajena.id))),
    ).rejects.toThrow(/otra sucursal/);
  });
});
