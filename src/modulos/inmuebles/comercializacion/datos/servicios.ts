import { repoClientes, rfcEnUso, type Cliente } from "@/modulos/catalogos";
import {
  repoContratos,
  repoLocales,
  type ContratoRenta,
  type Local,
} from "@/modulos/inmuebles";
import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import {
  repoAutorizaciones,
  solicitarAutorizacion,
  type Autorizacion,
} from "@/nucleo/autorizaciones";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe, sumarDias, sumarMeses } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { esRfcValido, normalizarRfc, tipoPersonaDeRfc } from "@/nucleo/rfc";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { ETIQUETA_ESTATUS_LOCAL } from "../../dominio/ocupacion";
import { errorDeRegla } from "../../dominio/precios";
import type { Giro, ReglaActualizacion } from "../../dominio/tipos";
import {
  contratoDesbloqueado,
  evaluarCandados,
  evaluarCandadosRenovacion,
  excepcionQueCubre,
} from "../dominio/candados";
import {
  PREFIJO_FOLIO_CONTRATO,
  contratoDesdeCotizacion,
  mesesDeContrato,
  renovable,
  renovacionAbierta,
  renovacionDesdeContrato,
} from "../dominio/contratos";
import {
  DEPOSITO_MAXIMO,
  DEPOSITO_MINIMO,
  DIAS_VIGENCIA,
  ETIQUETA_CANAL_REENVIO,
  ETIQUETA_ESTADO_COTIZACION,
  HORAS_APARTADO,
  PLAZO_MAXIMO,
  PLAZO_MINIMO,
  PREFIJO_FOLIO_COTIZACION,
  apartadoVencido,
  apartadoVigente,
  contratoDelLocalEn,
  cotizacionAbierta,
  detalleExcepcion,
  hayOfertaNueva,
  localCotizable,
  localLiberable,
  nombreDestinatario,
  ofertaDe,
  otraCotizacionApartando,
  sumarHoras,
  tipoPersonaDe,
  tituloExcepcion,
  type CanalReenvio,
} from "../dominio/cotizacion";
import type {
  CotizacionRenta,
  DestinatarioCotizacion,
  DocumentoExpediente,
  TipoDocumentoExpediente,
} from "../dominio/tipos";
import { PASOS_EXCEPCION, TIPO_EXCEPCION } from "../dominio/excepcion";
import { ORIGENES_DE_PROSPECTO } from "../../operacion/dominio/campanas";
import { repoCampanas } from "../../operacion/datos/repositorios";
import { generarComisionesDeContrato } from "../../operacion/datos/servicios-comisiones";
import { repoCotizaciones } from "./repositorios";

const NO_ENCONTRADO = "No se encontró el registro. Puede que alguien lo haya eliminado.";

/** Los arrendatarios pagan por adelantado: el cliente que nace de un prospecto no lleva crédito. */
const DIAS_CREDITO_ARRENDATARIO = 0;

/* ---------------------------------------------------------------- Lecturas */

async function cotizacionDe(id: string): Promise<CotizacionRenta> {
  const cotizacion = await repoCotizaciones.obtener(id);
  if (!cotizacion) throw new ErrorDeNegocio(`${NO_ENCONTRADO} (cotización)`);
  return cotizacion;
}

async function contratoDe(id: string): Promise<ContratoRenta> {
  const contrato = await repoContratos.obtener(id);
  if (!contrato) throw new ErrorDeNegocio(`${NO_ENCONTRADO} (contrato)`);
  return contrato;
}

async function localDe(id: string): Promise<Local> {
  const local = await repoLocales.obtener(id);
  if (!local) throw new ErrorDeNegocio(`${NO_ENCONTRADO} (local)`);
  return local;
}

async function contratosDelLocal(localId: string): Promise<ContratoRenta[]> {
  return (await repoContratos.listarTodas()).filter((c) => c.localId === localId);
}

async function cotizacionesDelLocal(localId: string): Promise<CotizacionRenta[]> {
  return (await repoCotizaciones.listarTodas()).filter((c) => c.localId === localId);
}

function exigirAbierta(cotizacion: CotizacionRenta): void {
  if (!cotizacionAbierta(cotizacion)) {
    throw new ErrorDeNegocio(
      `La cotización ${cotizacion.folio} ya está ${ETIQUETA_ESTADO_COTIZACION[cotizacion.estado].toLowerCase()}: no se puede modificar.`,
    );
  }
}

/* ------------------------------------------------------ Bitácora y deshacer */

async function eventoDeEstado(
  repo: { coleccion: string },
  etiqueta: string,
  entidadId: string,
  descripcion: string,
): Promise<void> {
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repo.coleccion,
    etiqueta,
    entidadId,
    descripcion,
  });
}

const eventoCotizacion = (id: string, descripcion: string) =>
  eventoDeEstado(repoCotizaciones, "Cotizaciones de renta", id, descripcion);
const eventoContrato = (id: string, descripcion: string) =>
  eventoDeEstado(repoContratos, "Contratos de renta", id, descripcion);
const eventoLocal = (local: Local, estatus: Local["estatus"]) =>
  eventoDeEstado(
    repoLocales,
    "Locales",
    local.id,
    `Local ${local.codigo} pasa a ${ETIQUETA_ESTATUS_LOCAL[estatus].toLowerCase()}`,
  );

type Deshacer = (paso: () => Promise<unknown>) => void;

/**
 * Corre escrituras encadenadas: cada una registra cómo deshacerse y, si una
 * falla, se deshacen las anteriores en orden inverso (como en compras).
 */
async function enCadena<T>(escrituras: (deshacer: Deshacer) => Promise<T>): Promise<T> {
  const pila: (() => Promise<unknown>)[] = [];
  try {
    return await escrituras((paso) => pila.push(paso));
  } catch (error) {
    for (const paso of pila.reverse()) await paso();
    throw error;
  }
}

/* ------------------------------------------------------------- Validación */

/** Lo que se captura en el editor de la cotización (decisión 4). */
export interface EntradaCotizacion {
  destinatario: DestinatarioCotizacion;
  giro: Giro;
  nombreComercial: string;
  rentaMensual: number;
  plazoMeses: number;
  depositoMeses: number;
  mesesGracia: number;
  inicioContrato: FechaISO;
  reglaPactada: ReglaActualizacion;
  vendedorId: string;
  aval?: string;
}

function exigirEnteroEn(
  valor: number,
  minimo: number,
  maximo: number,
  que: string,
): void {
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
    throw new ErrorDeNegocio(`${que} va de ${minimo} a ${maximo}.`);
  }
}

function exigirRenta(renta: number): void {
  if (!Number.isFinite(renta) || renta <= 0) {
    throw new ErrorDeNegocio("La renta mensual debe ser mayor que cero.");
  }
}

function exigirPlazo(plazoMeses: number): void {
  exigirEnteroEn(plazoMeses, PLAZO_MINIMO, PLAZO_MAXIMO, "El plazo en meses");
}

/**
 * Valida y limpia el destinatario: cliente existente, o prospecto con nombre y
 * RFC coherente. Del prospecto conserva el origen y la campaña, que debe
 * existir y ser de la sucursal de la cotización (sub-plan 12, decisión 15).
 */
async function destinatarioValido(
  destinatario: DestinatarioCotizacion,
  sucursalId: string,
): Promise<DestinatarioCotizacion> {
  if (destinatario.tipo === "CLIENTE") {
    if (!(await repoClientes.obtener(destinatario.clienteId))) {
      throw new ErrorDeNegocio("Elige un cliente del catálogo.");
    }
    return destinatario;
  }
  const { prospecto } = destinatario;
  const nombre = prospecto.nombre.trim();
  if (!nombre) throw new ErrorDeNegocio("Escribe el nombre del prospecto.");
  const rfc = prospecto.rfc ? normalizarRfc(prospecto.rfc) : "";
  if (rfc && !esRfcValido(rfc)) {
    throw new ErrorDeNegocio(
      "El RFC no tiene un formato válido: 3 o 4 letras, la fecha AAMMDD y la homoclave.",
    );
  }
  if (rfc && tipoPersonaDeRfc(rfc) !== prospecto.tipoPersona) {
    throw new ErrorDeNegocio("El RFC no corresponde al tipo de persona elegido.");
  }
  const { origen, campanaId } = prospecto;
  if (origen !== undefined && !ORIGENES_DE_PROSPECTO.includes(origen)) {
    throw new ErrorDeNegocio("Elige el origen del prospecto de la lista.");
  }
  if (campanaId !== undefined) {
    const campana = (await repoCampanas.listarTodas()).find((c) => c.id === campanaId);
    if (!campana) {
      throw new ErrorDeNegocio("La campaña elegida ya no existe: elige otra.");
    }
    if (campana.sucursalId !== sucursalId) {
      throw new ErrorDeNegocio(
        `La campaña «${campana.nombre}» es de otra sucursal: elige una de la sucursal de la cotización.`,
      );
    }
  }
  const contacto = prospecto.contacto?.trim();
  return {
    tipo: "PROSPECTO",
    prospecto: {
      nombre,
      tipoPersona: prospecto.tipoPersona,
      ...(rfc ? { rfc } : {}),
      ...(contacto ? { contacto } : {}),
      ...(origen ? { origen } : {}),
      ...(campanaId ? { campanaId } : {}),
    },
  };
}

/** Valida la entrada del editor y la deja lista para guardar. */
async function entradaValida(
  entrada: EntradaCotizacion,
  sucursalId: string,
): Promise<EntradaCotizacion> {
  exigirRenta(entrada.rentaMensual);
  exigirPlazo(entrada.plazoMeses);
  exigirEnteroEn(
    entrada.depositoMeses,
    DEPOSITO_MINIMO,
    DEPOSITO_MAXIMO,
    "El depósito en meses",
  );
  exigirEnteroEn(entrada.mesesGracia, 0, entrada.plazoMeses - 1, "Los meses de gracia");
  const nombreComercial = entrada.nombreComercial.trim();
  if (!nombreComercial) throw new ErrorDeNegocio("Escribe el nombre comercial.");
  if (!entrada.inicioContrato) throw new ErrorDeNegocio("Elige el inicio del contrato.");
  const errorRegla = errorDeRegla(entrada.reglaPactada);
  if (errorRegla) throw new ErrorDeNegocio(errorRegla);
  if (!(await repoUsuarios.obtener(entrada.vendedorId))) {
    throw new ErrorDeNegocio("Elige el vendedor.");
  }
  const aval = entrada.aval?.trim();
  return {
    ...entrada,
    destinatario: await destinatarioValido(entrada.destinatario, sucursalId),
    nombreComercial,
    aval: aval || undefined,
  };
}

/* ------------------------------------------------------------ Cotizaciones */

/**
 * Crea una cotización en borrador sobre un local disponible o en cotización.
 * La renta puede quedar bajo el mínimo: eso no bloquea la captura sino el
 * contrato (decisión 5).
 */
export async function crearCotizacion(
  localId: string,
  entrada: EntradaCotizacion,
): Promise<CotizacionRenta> {
  const local = await localDe(localId);
  if (!localCotizable(local)) {
    throw new ErrorDeNegocio(
      `El local ${local.codigo} está ${ETIQUETA_ESTATUS_LOCAL[local.estatus].toLowerCase()}: no se puede cotizar.`,
    );
  }
  const datos = await entradaValida(entrada, local.sucursalId);
  const { hoy, ahora, usuarioId } = contextoDatos();
  const folios = (await repoCotizaciones.listarTodas()).map((c) => c.folio);
  return repoCotizaciones.crear({
    ...datos,
    sucursalId: local.sucursalId,
    folio: siguienteFolio(PREFIJO_FOLIO_COTIZACION, folios, anioDe(hoy)),
    localId,
    emitidaEl: hoy,
    vigenteHasta: sumarDias(hoy, DIAS_VIGENCIA),
    estado: "BORRADOR",
    ofertas: [ofertaDe(datos, usuarioId, ahora)],
    expediente: [],
  });
}

/** Aplica cambios a una cotización abierta y agrega una oferta si cambió lo que se ofrece. */
async function guardarConOferta(
  cotizacion: CotizacionRenta,
  cambios: Partial<EntradaCotizacion>,
): Promise<CotizacionRenta> {
  const { usuarioId, ahora } = contextoDatos();
  const siguiente = { ...cotizacion, ...cambios };
  return repoCotizaciones.actualizar(cotizacion.id, {
    ...cambios,
    ...(hayOfertaNueva(cotizacion, siguiente)
      ? { ofertas: [...cotizacion.ofertas, ofertaDe(siguiente, usuarioId, ahora)] }
      : {}),
  });
}

/** Edita una cotización abierta; si cambian renta, plazo o gracia queda una oferta nueva. */
export async function editarCotizacion(
  id: string,
  entrada: EntradaCotizacion,
): Promise<CotizacionRenta> {
  const cotizacion = await cotizacionDe(id);
  exigirAbierta(cotizacion);
  return guardarConOferta(
    cotizacion,
    await entradaValida(entrada, cotizacion.sucursalId),
  );
}

/** Renegociación: nuevos renta, plazo y gracia, con su oferta en el historial. */
export async function registrarOferta(
  id: string,
  terminos: Pick<CotizacionRenta, "rentaMensual" | "plazoMeses" | "mesesGracia">,
): Promise<CotizacionRenta> {
  const cotizacion = await cotizacionDe(id);
  exigirAbierta(cotizacion);
  exigirRenta(terminos.rentaMensual);
  exigirPlazo(terminos.plazoMeses);
  exigirEnteroEn(terminos.mesesGracia, 0, terminos.plazoMeses - 1, "Los meses de gracia");
  if (!hayOfertaNueva(cotizacion, terminos)) {
    throw new ErrorDeNegocio(
      "Es la misma oferta vigente: cambia la renta, el plazo o la gracia.",
    );
  }
  return guardarConOferta(cotizacion, terminos);
}

/**
 * Envía la cotización (decisión 7): fija la vigencia de 15 días y el apartado
 * de 72 horas y deja el local en cotización. Exige el local disponible, o en
 * cotización sin nadie más que lo retenga: ni otra cotización con apartado
 * vigente ni un contrato en firma o vigente. Una enviada solo se reenvía con
 * su apartado vencido, y eso renueva vigencia y apartado.
 */
export async function enviarCotizacion(id: string): Promise<CotizacionRenta> {
  const cotizacion = await cotizacionDe(id);
  exigirAbierta(cotizacion);
  const { hoy, ahora } = contextoDatos();
  if (apartadoVigente(cotizacion, ahora)) {
    throw new ErrorDeNegocio(
      "La cotización ya está enviada y su apartado sigue vigente.",
    );
  }
  const local = await localDe(cotizacion.localId);
  if (!localCotizable(local)) {
    throw new ErrorDeNegocio(
      `El local ${local.codigo} está ${ETIQUETA_ESTATUS_LOCAL[local.estatus].toLowerCase()}: no se puede apartar.`,
    );
  }
  const otra = otraCotizacionApartando(
    local.id,
    await cotizacionesDelLocal(local.id),
    ahora,
    cotizacion.id,
  );
  if (otra) {
    throw new ErrorDeNegocio(
      `El local ${local.codigo} está apartado por la cotización ${otra.folio}.`,
    );
  }
  const contrato = contratoDelLocalEn(local.id, await contratosDelLocal(local.id), [
    "EN_FIRMA",
    "VIGENTE",
  ]);
  if (contrato) {
    throw new ErrorDeNegocio(
      `El local ${local.codigo} ya tiene el contrato ${contrato.folio}.`,
    );
  }
  const enviada = await enCadena(async (deshacer) => {
    const actualizada = await repoCotizaciones.actualizar(id, {
      estado: "ENVIADA",
      vigenteHasta: sumarDias(hoy, DIAS_VIGENCIA),
      apartadoHasta: sumarHoras(ahora, HORAS_APARTADO),
    });
    deshacer(() =>
      repoCotizaciones.actualizar(id, {
        estado: cotizacion.estado,
        vigenteHasta: cotizacion.vigenteHasta,
        apartadoHasta: cotizacion.apartadoHasta,
      }),
    );
    if (local.estatus === "DISPONIBLE") {
      await repoLocales.actualizar(local.id, { estatus: "EN_COTIZACION" });
    }
    return actualizada;
  });
  await eventoCotizacion(
    id,
    `${cotizacion.folio} enviada; local ${local.codigo} apartado ${HORAS_APARTADO} horas`,
  );
  if (local.estatus === "DISPONIBLE") await eventoLocal(local, "EN_COTIZACION");
  return enviada;
}

/**
 * Reenvía (simulado) una cotización enviada con su apartado vigente por
 * WhatsApp o correo. No cambia su estado, su vigencia ni su apartado: solo
 * deja el reenvío en la bitácora.
 */
export async function reenviarCotizacion(
  id: string,
  canal: CanalReenvio,
): Promise<CotizacionRenta> {
  const cotizacion = await cotizacionDe(id);
  if (!apartadoVigente(cotizacion, contextoDatos().ahora)) {
    throw new ErrorDeNegocio(
      `La cotización ${cotizacion.folio} solo se reenvía enviada y con su apartado vigente.`,
    );
  }
  await eventoCotizacion(
    id,
    `${cotizacion.folio} reenviada por ${ETIQUETA_CANAL_REENVIO[canal]} (simulado)`,
  );
  return cotizacion;
}

/** Deja el local disponible si sigue en cotización y nadie más lo retiene. */
async function liberarLocalSiSePuede(
  localId: string,
  cotizacionId: string,
  deshacer: Deshacer,
): Promise<Local | undefined> {
  const local = await repoLocales.obtener(localId);
  if (!local) return undefined;
  const { ahora } = contextoDatos();
  const liberable = localLiberable(
    local,
    await cotizacionesDelLocal(localId),
    await contratosDelLocal(localId),
    ahora,
    cotizacionId,
  );
  if (!liberable) return undefined;
  await repoLocales.actualizar(localId, { estatus: "DISPONIBLE" });
  deshacer(() => repoLocales.actualizar(localId, { estatus: local.estatus }));
  return local;
}

/** Cancela una cotización en borrador o enviada y libera el local como la tarea (decisión 7). */
export async function cancelarCotizacion(id: string): Promise<CotizacionRenta> {
  const cotizacion = await cotizacionDe(id);
  exigirAbierta(cotizacion);
  const { cancelada, liberado } = await enCadena(async (deshacer) => {
    const actualizada = await repoCotizaciones.actualizar(id, {
      estado: "CANCELADA",
      apartadoHasta: undefined,
    });
    deshacer(() =>
      repoCotizaciones.actualizar(id, {
        estado: cotizacion.estado,
        apartadoHasta: cotizacion.apartadoHasta,
      }),
    );
    return {
      cancelada: actualizada,
      liberado: await liberarLocalSiSePuede(cotizacion.localId, id, deshacer),
    };
  });
  await eventoCotizacion(id, `${cotizacion.folio} cancelada`);
  if (liberado) await eventoLocal(liberado, "DISPONIBLE");
  return cancelada;
}

/** Marca un documento del expediente como entregado hoy, con su archivo si lo hay. */
export async function entregarDocumento(
  id: string,
  tipo: TipoDocumentoExpediente,
  adjunto?: ArchivoAdjunto,
): Promise<CotizacionRenta> {
  const cotizacion = await cotizacionDe(id);
  exigirAbierta(cotizacion);
  const documento: DocumentoExpediente = {
    tipo,
    entregadoEl: contextoDatos().hoy,
    ...(adjunto ? { adjunto } : {}),
  };
  return repoCotizaciones.actualizar(id, {
    expediente: [...cotizacion.expediente.filter((d) => d.tipo !== tipo), documento],
  });
}

/** Quita un documento del expediente (vuelve a faltar). */
export async function quitarDocumento(
  id: string,
  tipo: TipoDocumentoExpediente,
): Promise<CotizacionRenta> {
  const cotizacion = await cotizacionDe(id);
  exigirAbierta(cotizacion);
  return repoCotizaciones.actualizar(id, {
    expediente: cotizacion.expediente.filter((d) => d.tipo !== tipo),
  });
}

/* ---------------------------------------------------- Excepción de precio */

async function pedirExcepcion(entrada: {
  origen: Autorizacion["origen"];
  local: Local;
  arrendatario: string;
  renta: number;
  plazoMeses: number;
  motivo: string;
}): Promise<Autorizacion> {
  const { origen, local, renta } = entrada;
  if (renta >= local.precioMinimo) {
    throw new ErrorDeNegocio("La renta cumple el mínimo: no hace falta una excepción.");
  }
  const cubre = excepcionQueCubre(
    await repoAutorizaciones.listarTodas(),
    origen.id,
    renta,
  );
  if (cubre) {
    throw new ErrorDeNegocio(
      `La renta ya está cubierta por la excepción ${cubre.folio}.`,
    );
  }
  return solicitarAutorizacion({
    tipo: TIPO_EXCEPCION,
    titulo: tituloExcepcion(
      local.codigo,
      entrada.arrendatario,
      renta,
      local.precioMinimo,
    ),
    detalle: detalleExcepcion(renta, local.precioMinimo, entrada.plazoMeses),
    importe: renta,
    motivo: entrada.motivo,
    origen,
    pasos: PASOS_EXCEPCION,
  });
}

/** Excepción de precio de una cotización bajo el mínimo (decisión 8). */
export async function solicitarExcepcion(
  id: string,
  motivo: string,
): Promise<Autorizacion> {
  const cotizacion = await cotizacionDe(id);
  exigirAbierta(cotizacion);
  const arrendatario = nombreDestinatario(
    cotizacion.destinatario,
    await repoClientes.listarTodas(),
  );
  if (arrendatario === undefined) {
    throw new ErrorDeNegocio("El cliente de la cotización ya no está en el catálogo.");
  }
  return pedirExcepcion({
    origen: {
      id: cotizacion.id,
      ruta: `/inmuebles/cotizaciones/${cotizacion.folio}`,
      etiqueta: cotizacion.folio,
    },
    local: await localDe(cotizacion.localId),
    arrendatario,
    renta: cotizacion.rentaMensual,
    plazoMeses: cotizacion.plazoMeses,
    motivo,
  });
}

/** Excepción de precio de una renovación en borrador: el origen es el contrato. */
export async function solicitarExcepcionDeRenovacion(
  contratoId: string,
  motivo: string,
): Promise<Autorizacion> {
  const renovacion = await borradorDeRenovacion(contratoId);
  const cliente = await repoClientes.obtener(renovacion.clienteId);
  if (!cliente) {
    throw new ErrorDeNegocio("El cliente del contrato ya no está en el catálogo.");
  }
  return pedirExcepcion({
    origen: {
      id: renovacion.id,
      ruta: `/inmuebles/contratos/${renovacion.folio}`,
      etiqueta: renovacion.folio,
    },
    local: await localDe(renovacion.localId),
    arrendatario: cliente.nombre,
    renta: renovacion.rentaMensual,
    plazoMeses: mesesDeContrato(renovacion),
    motivo,
  });
}

/* ------------------------------------------------------------- Contratos */

async function siguienteFolioContrato(): Promise<string> {
  const folios = (await repoContratos.listarTodas()).map((c) => c.folio);
  return siguienteFolio(PREFIJO_FOLIO_CONTRATO, folios, anioDe(contextoDatos().hoy));
}

/** Datos de contacto del prospecto llevados al cliente: un correo o un teléfono. */
function contactoDeCliente(contacto: string | undefined): Partial<Cliente> {
  if (!contacto) return {};
  return contacto.includes("@") ? { correo: contacto } : { telefono: contacto };
}

/**
 * El cliente del contrato (decisión 3): el de la cotización; el elegido del
 * catálogo; o el del prospecto, que se liga al cliente que ya usa su RFC o se
 * da de alta. Sin RFC válido no hay contrato.
 */
async function clienteDelCatalogo(id: string): Promise<Cliente> {
  const cliente = await repoClientes.obtener(id);
  if (!cliente) throw new ErrorDeNegocio("El cliente elegido ya no está en el catálogo.");
  return cliente;
}

async function resolverCliente(
  cotizacion: CotizacionRenta,
  clienteElegidoId: string | undefined,
  deshacer: Deshacer,
): Promise<Cliente> {
  const { destinatario } = cotizacion;
  if (destinatario.tipo === "CLIENTE") return clienteDelCatalogo(destinatario.clienteId);
  if (clienteElegidoId !== undefined) return clienteDelCatalogo(clienteElegidoId);
  const { prospecto } = destinatario;
  const rfc = normalizarRfc(prospecto.rfc ?? "");
  if (!esRfcValido(rfc)) {
    throw new ErrorDeNegocio(
      "El prospecto no tiene un RFC válido: captúralo en la cotización o elige un cliente existente.",
    );
  }
  const existente = (await repoClientes.listarTodas()).find((c) => rfcEnUso(rfc, [c]));
  if (existente) return existente;
  const cliente = await repoClientes.crear({
    nombre: prospecto.nombre,
    rfc,
    tipoPersona: tipoPersonaDeRfc(rfc),
    ...contactoDeCliente(prospecto.contacto),
    diasCredito: DIAS_CREDITO_ARRENDATARIO,
    vendedorId: cotizacion.vendedorId,
    activo: true,
  });
  deshacer(() => repoClientes.eliminar(cliente.id));
  return cliente;
}

/**
 * Genera el contrato de una cotización con los cinco candados sin fallas
 * (decisión 11): nace en firma, la cotización queda con contrato generado y
 * sin apartado, y el local queda en cotización. Si una escritura falla, se
 * deshace lo anterior.
 */
export async function generarContrato(
  cotizacionId: string,
  clienteElegidoId?: string,
): Promise<ContratoRenta> {
  const cotizacion = await cotizacionDe(cotizacionId);
  if (cotizacion.estado !== "ENVIADA") {
    throw new ErrorDeNegocio("Solo se genera el contrato de una cotización enviada.");
  }
  const local = await localDe(cotizacion.localId);
  const { hoy, ahora } = contextoDatos();
  const clientes = await repoClientes.listarTodas();
  const candados = evaluarCandados({
    cotizacion,
    local,
    contratosDelLocal: await contratosDelLocal(local.id),
    autorizaciones: await repoAutorizaciones.listarTodas(),
    tipoPersona: tipoPersonaDe(cotizacion.destinatario, clientes),
    hoy,
    ahora,
  });
  if (!contratoDesbloqueado(candados)) {
    const fallas = candados.filter((c) => c.estado === "FALLA").map((c) => c.nombre);
    throw new ErrorDeNegocio(
      `No se puede generar el contrato: falla ${fallas.join(", ").toLowerCase()}.`,
    );
  }
  const { contrato, cliente } = await enCadena(async (deshacer) => {
    const resuelto = await resolverCliente(cotizacion, clienteElegidoId, deshacer);
    const creado = await repoContratos.crear(
      contratoDesdeCotizacion(cotizacion, resuelto.id, await siguienteFolioContrato()),
    );
    deshacer(() => repoContratos.eliminar(creado.id));
    await repoCotizaciones.actualizar(cotizacion.id, {
      estado: "CONTRATO_GENERADO",
      apartadoHasta: undefined,
    });
    deshacer(() =>
      repoCotizaciones.actualizar(cotizacion.id, {
        estado: cotizacion.estado,
        apartadoHasta: cotizacion.apartadoHasta,
      }),
    );
    if (local.estatus === "DISPONIBLE") {
      await repoLocales.actualizar(local.id, { estatus: "EN_COTIZACION" });
    }
    return { contrato: creado, cliente: resuelto };
  });
  await eventoCotizacion(
    cotizacion.id,
    `${cotizacion.folio} generó el contrato ${contrato.folio} para ${cliente.nombre}`,
  );
  await eventoContrato(contrato.id, `${contrato.folio} en firma`);
  if (local.estatus === "DISPONIBLE") await eventoLocal(local, "EN_COTIZACION");
  return contrato;
}

/**
 * Registra la firma (decisión 11): el contrato queda vigente y el local
 * ocupado con su cliente, giro y nombre comercial. Se rechaza si el local ya
 * está ocupado por otro contrato que no sea el anterior de una renovación.
 */
export async function registrarFirma(contratoId: string): Promise<ContratoRenta> {
  const contrato = await contratoDe(contratoId);
  if (contrato.estado !== "EN_FIRMA") {
    throw new ErrorDeNegocio(`El contrato ${contrato.folio} no está en firma.`);
  }
  const local = await localDe(contrato.localId);
  const ocupante = (await contratosDelLocal(local.id)).find(
    (c) =>
      c.id !== contrato.id &&
      c.id !== contrato.contratoAnteriorId &&
      c.estado === "VIGENTE",
  );
  if (local.estatus === "OCUPADO" && ocupante) {
    throw new ErrorDeNegocio(
      `El local ${local.codigo} ya está ocupado por el contrato ${ocupante.folio}.`,
    );
  }
  const negocio = contrato.cotizacionId
    ? await cotizacionDe(contrato.cotizacionId)
    : { giro: local.giro, nombreComercial: local.nombreComercial };
  const firmado = await enCadena(async (deshacer) => {
    const vigente = await repoContratos.actualizar(contrato.id, { estado: "VIGENTE" });
    deshacer(() => repoContratos.actualizar(contrato.id, { estado: contrato.estado }));
    await repoLocales.actualizar(local.id, {
      estatus: "OCUPADO",
      clienteId: contrato.clienteId,
      giro: negocio.giro,
      nombreComercial: negocio.nombreComercial,
      libreDesde: undefined,
    });
    deshacer(() =>
      repoLocales.actualizar(local.id, {
        estatus: local.estatus,
        clienteId: local.clienteId,
        giro: local.giro,
        nombreComercial: local.nombreComercial,
        libreDesde: local.libreDesde,
      }),
    );
    // Último paso: si una comisión no se puede crear, la firma se deshace completa.
    await generarComisionesDeContrato(contrato.id);
    return vigente;
  });
  await eventoContrato(contrato.id, `${contrato.folio} firmado: vigente`);
  if (local.estatus !== "OCUPADO") await eventoLocal(local, "OCUPADO");
  return firmado;
}

/**
 * Cancela un contrato en firma: queda cancelado; si nació de una cotización,
 * esta también, y el local vuelve a disponible solo si sigue en cotización.
 */
export async function cancelarContratoEnFirma(
  contratoId: string,
): Promise<ContratoRenta> {
  const contrato = await contratoDe(contratoId);
  if (contrato.estado !== "EN_FIRMA") {
    throw new ErrorDeNegocio(`El contrato ${contrato.folio} no está en firma.`);
  }
  const local = await localDe(contrato.localId);
  const cotizacion = contrato.cotizacionId
    ? await cotizacionDe(contrato.cotizacionId)
    : undefined;
  const cancelado = await enCadena(async (deshacer) => {
    const actualizado = await repoContratos.actualizar(contrato.id, {
      estado: "CANCELADO",
    });
    deshacer(() => repoContratos.actualizar(contrato.id, { estado: contrato.estado }));
    if (cotizacion) {
      await repoCotizaciones.actualizar(cotizacion.id, { estado: "CANCELADA" });
      deshacer(() =>
        repoCotizaciones.actualizar(cotizacion.id, { estado: cotizacion.estado }),
      );
    }
    if (local.estatus === "EN_COTIZACION") {
      await repoLocales.actualizar(local.id, { estatus: "DISPONIBLE" });
    }
    return actualizado;
  });
  await eventoContrato(contrato.id, `${contrato.folio} cancelado en firma`);
  if (cotizacion) {
    await eventoCotizacion(
      cotizacion.id,
      `${cotizacion.folio} cancelada al cancelar el contrato ${contrato.folio}`,
    );
  }
  if (local.estatus === "EN_COTIZACION") await eventoLocal(local, "DISPONIBLE");
  return cancelado;
}

/* ------------------------------------------------------------ Renovación */

/** Crea la renovación en borrador de un contrato vigente o por vencer (decisión 12). */
export async function renovarContrato(contratoId: string): Promise<ContratoRenta> {
  const contrato = await contratoDe(contratoId);
  const delLocal = await contratosDelLocal(contrato.localId);
  const abierta = renovacionAbierta(contrato, delLocal);
  if (abierta) {
    throw new ErrorDeNegocio(
      `El contrato ${contrato.folio} ya tiene la renovación ${abierta.folio} abierta.`,
    );
  }
  if (!renovable(contrato, delLocal, contextoDatos().hoy)) {
    throw new ErrorDeNegocio(
      "Solo se renueva un contrato vigente que ya empezó y que no se ha renovado.",
    );
  }
  return repoContratos.crear(
    renovacionDesdeContrato(contrato, await siguienteFolioContrato()),
  );
}

async function borradorDeRenovacion(id: string): Promise<ContratoRenta> {
  const contrato = await contratoDe(id);
  if (contrato.estado !== "BORRADOR" || contrato.contratoAnteriorId === undefined) {
    throw new ErrorDeNegocio(`${contrato.folio} no es una renovación en borrador.`);
  }
  return contrato;
}

/** Edita renta y plazo (de 1 a 60 meses) de una renovación en borrador. */
export async function editarRenovacion(
  id: string,
  cambios: { rentaMensual: number; plazoMeses: number },
): Promise<ContratoRenta> {
  const renovacion = await borradorDeRenovacion(id);
  exigirRenta(cambios.rentaMensual);
  exigirPlazo(cambios.plazoMeses);
  return repoContratos.actualizar(id, {
    rentaMensual: cambios.rentaMensual,
    fin: sumarMeses(renovacion.inicio, cambios.plazoMeses),
  });
}

/** Descarta una renovación en borrador: queda cancelada. */
export async function descartarRenovacion(id: string): Promise<ContratoRenta> {
  const renovacion = await borradorDeRenovacion(id);
  const descartada = await repoContratos.actualizar(id, { estado: "CANCELADO" });
  await eventoContrato(id, `Renovación ${renovacion.folio} descartada`);
  return descartada;
}

/** Envía la renovación a firma si pasa el candado de precio contra el mínimo vigente del local. */
export async function enviarRenovacionAFirma(id: string): Promise<ContratoRenta> {
  const renovacion = await borradorDeRenovacion(id);
  const local = await localDe(renovacion.localId);
  const [precio] = evaluarCandadosRenovacion(
    renovacion,
    local,
    await repoAutorizaciones.listarTodas(),
  );
  if (precio.estado === "FALLA") {
    throw new ErrorDeNegocio(precio.detalle);
  }
  const enFirma = await repoContratos.actualizar(id, { estado: "EN_FIRMA" });
  await eventoContrato(id, `Renovación ${renovacion.folio} en firma`);
  return enFirma;
}

/* ----------------------------------------------------- Apartados vencidos */

export interface ResultadoApartados {
  cotizaciones: number;
  locales: number;
}

/**
 * Libera los apartados vencidos de la sucursal del contexto (decisión 7): solo
 * cotizaciones enviadas. Limpia su apartado y deja el local disponible si sigue
 * en cotización y nadie más lo retiene. Corre una vez por sucursal activa.
 */
export async function liberarApartadosVencidos(): Promise<ResultadoApartados> {
  if (contextoDatos().sucursalActivaId === null) {
    throw new ErrorDeNegocio("La liberación de apartados corre por sucursal: elige una.");
  }
  const { ahora } = contextoDatos();
  const resultado: ResultadoApartados = { cotizaciones: 0, locales: 0 };
  const vencidas = (await repoCotizaciones.listar()).filter((c) =>
    apartadoVencido(c, ahora),
  );
  for (const cotizacion of vencidas) {
    const liberado = await enCadena(async (deshacer) => {
      await repoCotizaciones.actualizar(cotizacion.id, { apartadoHasta: undefined });
      deshacer(() =>
        repoCotizaciones.actualizar(cotizacion.id, {
          apartadoHasta: cotizacion.apartadoHasta,
        }),
      );
      return liberarLocalSiSePuede(cotizacion.localId, cotizacion.id, deshacer);
    });
    await eventoCotizacion(cotizacion.id, `${cotizacion.folio}: venció su apartado`);
    resultado.cotizaciones += 1;
    if (liberado) {
      await eventoLocal(liberado, "DISPONIBLE");
      resultado.locales += 1;
    }
  }
  return resultado;
}
