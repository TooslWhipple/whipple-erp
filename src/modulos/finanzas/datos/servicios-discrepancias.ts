import { repoProveedores } from "@/modulos/catalogos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { formatMoneda } from "@/nucleo/formato";
import { enviarMensaje, renderPlantilla, type MensajeEnviado } from "@/nucleo/mensajeria";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import {
  UMBRAL_DISCREPANCIA,
  documentosLigables,
  type DocumentoDeProveedor,
  type OrdenParaDocumento,
} from "../dominio/discrepancias";
import { repoFacturasSat } from "./repositorios";
import { repoDocumentosDeProveedor } from "./repositorios-discrepancias";

/*
 * Documentos de proveedor por orden de compra (sub-plan 07, decisión 13). La
 * pantalla lee la orden de compras y la pasa ya leída: este servicio no
 * importa compras (decisión 14). No toca cuentas por pagar, órdenes ni
 * recepciones.
 */

const PLANTILLA_SOLICITUD =
  "Hola {{proveedor}}: en la orden {{orden}} nos facturaron {{diferencia}} más de lo que recibimos. Te pedimos una nota de crédito por esa diferencia. Gracias.";
const ASUNTO_SOLICITUD = "Solicitud de nota de crédito, orden {{orden}}";

/** La orden con su folio, si quien llama lo tiene: solo para los textos. */
type OrdenConFolio = OrdenParaDocumento & { folio?: string };

function validarOrden(orden: OrdenParaDocumento): void {
  if (orden.cancelada) {
    throw new ErrorDeNegocio("La orden está cancelada: no admite documentos.");
  }
}

async function documentosDeOrden(ordenId: string): Promise<DocumentoDeProveedor[]> {
  return (await repoDocumentosDeProveedor.listarTodas()).filter(
    (documento) => documento.ordenId === ordenId,
  );
}

/**
 * Liga a la orden una factura recibida del Buzón SAT: del RFC del proveedor
 * de la orden y que ninguna otra orden tenga ligada. El documento toma la
 * sucursal de la orden.
 */
export async function ligarFacturaAOrden(
  orden: OrdenConFolio,
  facturaSatId: string,
): Promise<DocumentoDeProveedor> {
  validarOrden(orden);
  const proveedor = await repoProveedores.obtener(orden.proveedorId);
  if (!proveedor) {
    throw new ErrorDeNegocio("No se encontró el proveedor de la orden.");
  }
  const factura = await repoFacturasSat.obtener(facturaSatId);
  if (!factura) {
    throw new ErrorDeNegocio("No se encontró la factura en el Buzón SAT.");
  }
  const ligadas = await repoDocumentosDeProveedor.listarTodas();
  if (ligadas.some((documento) => documento.facturaSatId === factura.id)) {
    throw new ErrorDeNegocio(`La factura ${factura.folio} ya está ligada a una orden.`);
  }
  if (documentosLigables([factura], ligadas, proveedor).length === 0) {
    throw new ErrorDeNegocio(
      `La factura ${factura.folio} no es una factura recibida de ${proveedor.nombre}.`,
    );
  }
  return repoDocumentosDeProveedor.crear({
    sucursalId: orden.sucursalId,
    ordenId: orden.id,
    proveedorId: orden.proveedorId,
    tipo: "FACTURA",
    folio: factura.folio,
    fecha: factura.fecha,
    total: factura.total,
    facturaSatId: factura.id,
  });
}

export interface DatosNotaDeCredito {
  folio: string;
  fecha: FechaISO;
  total: number;
}

/**
 * Captura una nota de crédito del proveedor (el ERP no la recibe del SAT):
 * folio, fecha no futura y total mayor que cero, sin pasar de lo facturado
 * en la orden.
 */
export async function capturarNotaDeCredito(
  orden: OrdenConFolio,
  datos: DatosNotaDeCredito,
): Promise<DocumentoDeProveedor> {
  validarOrden(orden);
  const folio = datos.folio.trim();
  const total = redondearCentavos(datos.total);
  if (folio === "") {
    throw new ErrorDeNegocio("Escribe el folio de la nota de crédito.");
  }
  if (!Number.isFinite(total) || total <= 0) {
    throw new ErrorDeNegocio("El total de la nota de crédito debe ser mayor que cero.");
  }
  if (datos.fecha > contextoDatos().hoy) {
    throw new ErrorDeNegocio("La fecha de la nota de crédito no puede ser futura.");
  }
  const documentos = await documentosDeOrden(orden.id);
  const facturado = sumar(
    documentos.filter((d) => d.tipo === "FACTURA").map((d) => d.total),
  );
  const notas = sumar(
    documentos.filter((d) => d.tipo === "NOTA_DE_CREDITO").map((d) => d.total),
  );
  if (facturado === 0) {
    throw new ErrorDeNegocio("Liga primero la factura de la orden.");
  }
  if (redondearCentavos(notas + total) > facturado) {
    throw new ErrorDeNegocio(
      `Las notas de crédito no pueden pasar de lo facturado (${formatMoneda(facturado)}).`,
    );
  }
  return repoDocumentosDeProveedor.crear({
    sucursalId: orden.sucursalId,
    ordenId: orden.id,
    proveedorId: orden.proveedorId,
    tipo: "NOTA_DE_CREDITO",
    folio,
    fecha: datos.fecha,
    total,
  });
}

/** Quita un documento ligado o capturado por error; el repositorio deja el evento en la bitácora. */
export async function quitarDocumento(id: string): Promise<void> {
  const documento = await repoDocumentosDeProveedor.obtener(id);
  if (!documento) {
    throw new ErrorDeNegocio("No se encontró el documento.");
  }
  await repoDocumentosDeProveedor.eliminar(documento.id);
}

/**
 * Pide al proveedor, por correo simulado, una nota de crédito por lo que se
 * facturó de más. Sin correo del proveedor, el mensaje queda FALLIDO.
 */
export async function solicitarNotaDeCredito(
  orden: OrdenConFolio,
  discrepancia: number,
): Promise<MensajeEnviado> {
  validarOrden(orden);
  if (discrepancia <= UMBRAL_DISCREPANCIA) {
    throw new ErrorDeNegocio("Solo se pide nota de crédito cuando se facturó de más.");
  }
  const proveedor = await repoProveedores.obtener(orden.proveedorId);
  if (!proveedor) {
    throw new ErrorDeNegocio("No se encontró el proveedor de la orden.");
  }
  const valores = {
    proveedor: proveedor.contacto ?? proveedor.nombre,
    orden: orden.folio ?? orden.id,
    diferencia: formatMoneda(discrepancia),
  };
  const correo = proveedor.correo?.trim();
  return enviarMensaje({
    canal: "CORREO",
    destinatario: { nombre: proveedor.nombre, ...(correo ? { contacto: correo } : {}) },
    asunto: renderPlantilla(ASUNTO_SOLICITUD, valores).texto,
    cuerpo: renderPlantilla(PLANTILLA_SOLICITUD, valores).texto,
    origen: {
      modulo: "finanzas",
      id: orden.id,
      etiqueta: `Nota de crédito de la orden ${orden.folio ?? orden.id}`,
    },
    automatico: false,
    sucursalId: orden.sucursalId,
  });
}
