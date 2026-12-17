import { emitirFactura, repoFacturasVenta, repoPedidos } from "@/modulos/ventas";
import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { paradaResuelta } from "../../dominio/monitor";
import type { ParadaDeRuta, RutaDeReparto } from "../../dominio/tipos";
import { repoRutas } from "../../datos/repositorios";
import { iniciarRuta, resolverParada } from "../../datos/servicios";
import { paradasPorAvisar } from "../dominio/avisos";
import {
  puedeMarcarEntregada,
  validarEncuesta,
  type EntregaDeParada,
} from "../dominio/entrega";
import { repoEntregas } from "./repositorios";
import { avisarAlCliente } from "./servicios-avisos";

/*
 * La entrega de una parada (decisiones 3, 4, 5 y 7 del sub-plan 11b). El
 * estado de la parada lo cambian los servicios del 11; aquí vive lo que el
 * operador captura (evidencia, firma, encuesta y motivo) en una fila por
 * parada, y lo que dispara la entrega: la factura y el aviso al cliente. Los
 * servicios no revisan permisos: quién opera lo decide la pantalla.
 */

const SOLUCION_DE_AVISO = "reparto-con-aviso";
const SOLUCION_DE_VENTAS = "ventas-y-crm";

async function rutaYParada(
  rutaId: string,
  paradaId: string,
): Promise<{ ruta: RutaDeReparto; parada: ParadaDeRuta }> {
  const ruta = await repoRutas.obtener(rutaId);
  if (!ruta) {
    throw new ErrorDeNegocio(
      "No se encontró la ruta. Puede que alguien la haya eliminado.",
    );
  }
  const parada = ruta.paradas.find((p) => p.id === paradaId);
  if (!parada) {
    throw new ErrorDeNegocio("La parada no pertenece a la ruta.");
  }
  return { ruta, parada };
}

/** La fila de la entrega de una parada, si ya tiene algún dato. */
export async function entregaDeParada(
  rutaId: string,
  paradaId: string,
): Promise<EntregaDeParada | undefined> {
  return (await repoEntregas.listarTodas()).find(
    (e) => e.rutaId === rutaId && e.paradaId === paradaId,
  );
}

/** Actualiza la fila de la parada; la crea, con la sucursal de la ruta, al primer dato. */
async function guardarEnEntrega(
  ruta: RutaDeReparto,
  parada: ParadaDeRuta,
  cambios: (actual: EntregaDeParada | undefined) => Partial<EntregaDeParada>,
): Promise<EntregaDeParada> {
  const actual = await entregaDeParada(ruta.id, parada.id);
  if (actual) {
    return repoEntregas.actualizar(actual.id, cambios(actual));
  }
  return repoEntregas.crear({
    sucursalId: ruta.sucursalId,
    rutaId: ruta.id,
    paradaId: parada.id,
    clienteId: parada.clienteId,
    ...(parada.pedidoId ? { pedidoId: parada.pedidoId } : {}),
    evidencia: [],
    ...cambios(undefined),
  });
}

/** Para capturar evidencia, firma o encuesta: la ruta en curso y la parada sin resultado. */
async function paradaParaCapturar(
  rutaId: string,
  paradaId: string,
): Promise<{ ruta: RutaDeReparto; parada: ParadaDeRuta }> {
  const { ruta, parada } = await rutaYParada(rutaId, paradaId);
  if (ruta.estado !== "EN_CURSO") {
    throw new ErrorDeNegocio("La ruta no está en curso.");
  }
  if (paradaResuelta(parada)) {
    throw new ErrorDeNegocio("La parada ya tiene resultado.");
  }
  return { ruta, parada };
}

/** Suma una foto a la evidencia; el archivo ya lo guardó `GaleriaEvidencia`. */
export async function agregarEvidencia(
  rutaId: string,
  paradaId: string,
  adjunto: ArchivoAdjunto,
): Promise<EntregaDeParada> {
  const { ruta, parada } = await paradaParaCapturar(rutaId, paradaId);
  return guardarEnEntrega(ruta, parada, (actual) => ({
    evidencia: [...(actual?.evidencia ?? []), adjunto],
  }));
}

/** Quita una foto de la evidencia; el archivo lo borra `GaleriaEvidencia`. */
export async function quitarEvidencia(
  rutaId: string,
  paradaId: string,
  adjuntoId: string,
): Promise<EntregaDeParada> {
  const { ruta, parada } = await paradaParaCapturar(rutaId, paradaId);
  return guardarEnEntrega(ruta, parada, (actual) => ({
    evidencia: (actual?.evidencia ?? []).filter((a) => a.id !== adjuntoId),
  }));
}

/** Firma simulada: el nombre de quien recibe y la hora. */
export async function firmarEntrega(
  rutaId: string,
  paradaId: string,
  nombre: string,
): Promise<EntregaDeParada> {
  const firmante = nombre.trim();
  if (!firmante) {
    throw new ErrorDeNegocio("Escribe el nombre de quien recibe.");
  }
  const { ruta, parada } = await paradaParaCapturar(rutaId, paradaId);
  return guardarEnEntrega(ruta, parada, () => ({
    firma: { nombre: firmante, firmadaEn: contextoDatos().ahora },
  }));
}

/** La encuesta opcional: calificación de 1 a 5 y comentario. */
export async function registrarEncuesta(
  rutaId: string,
  paradaId: string,
  encuesta: { calificacion: number; comentario?: string },
): Promise<EntregaDeParada> {
  const validacion = validarEncuesta(encuesta);
  if (!validacion.valido) {
    throw new ErrorDeNegocio(validacion.motivo);
  }
  const { ruta, parada } = await paradaParaCapturar(rutaId, paradaId);
  return guardarEnEntrega(ruta, parada, () => ({ encuesta: validacion.encuesta }));
}

/**
 * Inicia la ruta y, con el aviso al cliente prendido, avisa a cada parada que
 * salió. Un aviso que no sale no deshace la salida ni detiene los demás: su
 * estado queda a la vista en la tarjeta de la parada, que ofrece reintentarlo.
 */
export async function salirARuta(rutaId: string): Promise<RutaDeReparto> {
  const ruta = await iniciarRuta(rutaId);
  if (ruta.tipo === "REPARTO" && (await solucionPrendida(SOLUCION_DE_AVISO))) {
    for (const parada of paradasPorAvisar(ruta, "SALIO")) {
      try {
        await avisarAlCliente(ruta.id, parada.id, "SALIO", { automatico: true });
      } catch (error) {
        if (!(error instanceof ErrorDeNegocio)) throw error;
      }
    }
  }
  return ruta;
}

/**
 * La factura del pedido entregado (decisión 7): la emite si el pedido sigue
 * abierto o usa la que ya tiene. Si no se puede, dice por qué y la entrega
 * sigue marcada.
 */
async function facturaDeEntrega(
  pedidoId: string,
): Promise<{ factura?: string; motivoSinFactura?: string }> {
  const pedido = (await repoPedidos.listarTodas()).find((p) => p.id === pedidoId);
  if (!pedido) {
    return { motivoSinFactura: "No se encontró el pedido de la parada." };
  }
  if (pedido.estado === "CANCELADO") {
    return { motivoSinFactura: "El pedido está cancelado: no se factura." };
  }
  if (pedido.estado === "FACTURADO") {
    const factura = (await repoFacturasVenta.listarTodas()).find(
      (f) => f.id === pedido.facturaId,
    );
    return factura
      ? { factura: factura.folio }
      : { motivoSinFactura: "No se encontró la factura del pedido." };
  }
  try {
    const { factura } = await emitirFactura(pedido.id);
    return { factura: factura.folio };
  } catch (error) {
    if (error instanceof ErrorDeNegocio) {
      return { motivoSinFactura: `No se emitió la factura: ${error.message}` };
    }
    throw error;
  }
}

/**
 * Marca entregada la parada con foto y firma. Con el aviso al cliente
 * prendido factura el pedido (si Ventas también lo está) y envía el aviso de
 * entregado; lo que no salga se devuelve como motivo, sin deshacer la entrega.
 */
export async function marcarEntregada(
  rutaId: string,
  paradaId: string,
): Promise<{
  ruta: RutaDeReparto;
  factura?: string;
  avisoFallido?: string;
  motivoSinFactura?: string;
}> {
  const { parada } = await rutaYParada(rutaId, paradaId);
  const permiso = puedeMarcarEntregada(await entregaDeParada(rutaId, paradaId));
  if (!permiso.puede) {
    throw new ErrorDeNegocio(permiso.motivo);
  }
  const ruta = await resolverParada(rutaId, paradaId, "ENTREGADA");
  if (!(await solucionPrendida(SOLUCION_DE_AVISO))) {
    return { ruta };
  }

  // Sin pedido no hay factura ni aviso de entregado: la misma regla que `paradasPorAvisar`.
  if (!parada.pedidoId) {
    return { ruta };
  }
  const resultado: { factura?: string; motivoSinFactura?: string } =
    (await solucionPrendida(SOLUCION_DE_VENTAS))
      ? await facturaDeEntrega(parada.pedidoId)
      : { motivoSinFactura: "Ventas está apagada: la factura llegará por separado." };

  let avisoFallido: string | undefined;
  try {
    const mensaje = await avisarAlCliente(rutaId, paradaId, "ENTREGADO", {
      automatico: true,
      ...(resultado.factura ? { factura: resultado.factura } : {}),
    });
    if (mensaje.estado === "FALLIDO") {
      avisoFallido = mensaje.motivoFalla ?? "El aviso al cliente no salió.";
    }
  } catch (error) {
    if (!(error instanceof ErrorDeNegocio)) throw error;
    avisoFallido = error.message;
  }
  return { ruta, ...resultado, ...(avisoFallido ? { avisoFallido } : {}) };
}

/** No entregada: guarda el motivo y resuelve la parada, sin avisar ni facturar. */
export async function marcarNoEntregada(
  rutaId: string,
  paradaId: string,
  motivo: string,
): Promise<RutaDeReparto> {
  const texto = motivo.trim();
  const { parada } = await rutaYParada(rutaId, paradaId);
  const ruta = await resolverParada(rutaId, paradaId, "NO_ENTREGADA", texto);
  await guardarEnEntrega(ruta, parada, () => ({ motivoDeNoEntrega: texto }));
  return ruta;
}
