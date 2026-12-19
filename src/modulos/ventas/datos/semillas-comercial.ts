import { semillaClientes, type Cliente } from "@/modulos/catalogos";
import { diasEntre, sumarDias } from "@/nucleo/fechas";
import { crearPrng, semillaDeTexto, type Prng } from "@/nucleo/prng";
import { IDS_VENDEDORES_DEMO, semillaUsuarios } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import {
  PLANTILLAS_POR_OMISION,
  cuerpoDeAviso,
  nombreDeSaludo,
  type AvisoWhatsapp,
  type DatosDeAviso,
  type EventoDeAviso,
  type PlantillaDeAviso,
} from "../dominio/avisos";
import type { ContactoDeCliente } from "../dominio/contactos";
import { estadoVisibleCotizacion } from "../dominio/documentos";
import type { Cotizacion, Pedido, TipoActividad } from "../dominio/tipos";
import {
  semillaCotizaciones,
  semillaFacturasVenta,
  semillaPedidos,
  semillaProspectos,
} from "./semillas";

/*
 * Semillas comerciales del sub-plan 08 del catálogo 88. Puras y deterministas
 * sobre la fecha de siembra y calculadas desde las semillas de clientes,
 * pedidos, cotizaciones, facturas y prospectos. Los contactos reparten a los
 * clientes en tres grupos según su último contacto (de 2 a 14 días, de 15 a
 * 29 y de 31 a 70) y deja a unos cuantos sin contacto; los avisos enviados
 * son solo de clientes del grupo reciente, para no sacar a nadie del riesgo.
 */

type Grupo = "RECIENTE" | "MEDIO" | "LEJANO" | "SIN_CONTACTO";

/** Reparto de los clientes activos, en el orden del catálogo. */
const PATRON_DE_GRUPOS: readonly Grupo[] = [
  "RECIENTE",
  "MEDIO",
  "LEJANO",
  "RECIENTE",
  "RECIENTE",
  "MEDIO",
  "LEJANO",
  "RECIENTE",
  "SIN_CONTACTO",
];

const RANGO_DE_GRUPO: Record<Exclude<Grupo, "SIN_CONTACTO">, [number, number]> = {
  RECIENTE: [2, 14],
  MEDIO: [15, 29],
  LEJANO: [31, 70],
};

/** Contactos de un cliente: el último dentro de su grupo y, a veces, alguno más antiguo. */
const CONTACTOS_ANTERIORES_MAXIMOS = 2;

const TIPOS_DE_CONTACTO: readonly TipoActividad[] = [
  "LLAMADA",
  "VISITA",
  "WHATSAPP",
  "CORREO",
];

const NOTAS: Record<TipoActividad, readonly string[]> = {
  LLAMADA: [
    "Llamada para revisar sus próximas compras.",
    "Confirmó que sigue con el proyecto; pidió precios actualizados.",
    "Llamada de seguimiento a la última entrega.",
  ],
  VISITA: [
    "Visita a sus oficinas: presentamos la línea nueva.",
    "Visita a obra para revisar materiales pendientes.",
  ],
  WHATSAPP: [
    "Mensaje para confirmar la recepción del pedido.",
    "Compartimos fichas técnicas por WhatsApp.",
  ],
  CORREO: [
    "Correo con la lista de precios vigente.",
    "Correo de seguimiento a la cotización.",
  ],
  REUNION: ["Reunión de planeación de compras del trimestre."],
};

/** Los borradores de la demo y los avisos ya enviados. */
const BORRADORES_DE_PEDIDO = 3;
const BORRADORES_DE_COTIZACION = 2;
const ENVIADOS_DE_FACTURA = 3;

function momento(fecha: FechaISO, hora = "10:00:00"): MomentoISO {
  return `${fecha}T${hora}`;
}

function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

/** El contacto de prospecto más reciente de cada cliente ligado. */
function ultimoContactoPorProspecto(hoy: FechaISO): Map<string, FechaISO> {
  const ultimos = new Map<string, FechaISO>();
  for (const prospecto of semillaProspectos(hoy)) {
    if (!prospecto.clienteId) {
      continue;
    }
    for (const { fecha } of prospecto.actividad) {
      const previa = ultimos.get(prospecto.clienteId);
      if (previa === undefined || fecha > previa) {
        ultimos.set(prospecto.clienteId, fecha);
      }
    }
  }
  return ultimos;
}

/** Grupo de cada cliente activo; un cliente con actividad reciente de prospecto no queda lejano. */
function gruposDeClientes(
  hoy: FechaISO,
  clientes: readonly Cliente[],
): Map<string, Grupo> {
  const porProspecto = ultimoContactoPorProspecto(hoy);
  const grupos = new Map<string, Grupo>();
  clientes
    .filter((cliente) => cliente.activo)
    .forEach((cliente, indice) => {
      const asignado = PATRON_DE_GRUPOS[indice % PATRON_DE_GRUPOS.length];
      const prospecto = porProspecto.get(cliente.id);
      const reciente =
        prospecto !== undefined &&
        diasEntre(prospecto, hoy) < RANGO_DE_GRUPO.LEJANO[0] &&
        (asignado === "LEJANO" || asignado === "SIN_CONTACTO");
      grupos.set(cliente.id, reciente ? "RECIENTE" : asignado);
    });
  return grupos;
}

function contactoDe(
  prng: Prng,
  cliente: Cliente,
  fecha: FechaISO,
): Omit<ContactoDeCliente, "id"> {
  const tipo = prng.elegir(TIPOS_DE_CONTACTO);
  const creadoEn = momento(fecha, `${String(prng.entero(9, 18)).padStart(2, "0")}:15:00`);
  return {
    clienteId: cliente.id,
    fecha,
    tipo,
    nota: prng.elegir(NOTAS[tipo]),
    vendedorId: cliente.vendedorId ?? IDS_VENDEDORES_DEMO[0],
    creadoEn,
    actualizadoEn: creadoEn,
  };
}

interface DatosComerciales {
  contactos: ContactoDeCliente[];
  avisos: AvisoWhatsapp[];
}

function construir(hoy: FechaISO): DatosComerciales {
  const clientes = semillaClientes(hoy);
  const grupos = gruposDeClientes(hoy, clientes);
  const prng = crearPrng(semillaDeTexto("ventas.contactos"));

  const contactos: Omit<ContactoDeCliente, "id">[] = [];
  for (const cliente of clientes) {
    const grupo = grupos.get(cliente.id);
    if (grupo === undefined || grupo === "SIN_CONTACTO") {
      continue;
    }
    const [desde, hasta] = RANGO_DE_GRUPO[grupo];
    const ultimo = prng.entero(desde, hasta);
    const anteriores = prng.entero(0, CONTACTOS_ANTERIORES_MAXIMOS);
    for (let i = anteriores; i > 0; i -= 1) {
      contactos.push(
        contactoDe(prng, cliente, sumarDias(hoy, -(ultimo + i * prng.entero(20, 45)))),
      );
    }
    contactos.push(contactoDe(prng, cliente, sumarDias(hoy, -ultimo)));
  }

  return {
    contactos: contactos
      .sort(
        (a, b) =>
          a.fecha.localeCompare(b.fecha) || a.clienteId.localeCompare(b.clienteId),
      )
      .map((contacto, indice) => ({ ...contacto, id: idDe("con", indice) })),
    avisos: avisosSembrados(hoy, clientes, grupos),
  };
}

function avisosSembrados(
  hoy: FechaISO,
  clientes: readonly Cliente[],
  grupos: ReadonlyMap<string, Grupo>,
): AvisoWhatsapp[] {
  const porId = new Map(clientes.map((cliente) => [cliente.id, cliente]));
  const vendedores = new Map(semillaUsuarios(hoy).map((u) => [u.id, u.nombre]));
  const plantillas = new Map(PLANTILLAS_POR_OMISION.map((p) => [p.evento, p]));
  const prospectos = new Map(semillaProspectos(hoy).map((p) => [p.id, p]));
  const pedidos = semillaPedidos(hoy);
  const facturas = new Map(semillaFacturasVenta(hoy).map((f) => [f.id, f]));
  const cotizaciones = semillaCotizaciones(hoy);
  const avisos: Omit<AvisoWhatsapp, "id">[] = [];

  function agregar(
    evento: EventoDeAviso,
    estado: AvisoWhatsapp["estado"],
    origen: AvisoWhatsapp["origen"],
    destinatario: {
      nombre: string;
      contacto?: string;
      telefono?: string;
      clienteId?: string;
    },
    datos: Omit<DatosDeAviso, "cliente" | "vendedor">,
    documento: { sucursalId: string; vendedorId: string },
    creado: FechaISO,
    enviado?: FechaISO,
  ): void {
    const plantilla = plantillas.get(evento);
    if (!plantilla) {
      return;
    }
    const creadoEn = momento(creado, "09:30:00");
    const enviadoEn = enviado === undefined ? undefined : momento(enviado, "11:45:00");
    avisos.push({
      evento,
      estado,
      origen,
      ...(destinatario.clienteId ? { clienteId: destinatario.clienteId } : {}),
      destinatario: destinatario.nombre,
      ...(destinatario.telefono ? { telefono: destinatario.telefono } : {}),
      cuerpo: cuerpoDeAviso(plantilla, {
        ...datos,
        cliente: nombreDeSaludo(destinatario),
        vendedor: vendedores.get(documento.vendedorId) ?? "Tu asesor",
      }),
      vendedorId: documento.vendedorId,
      ...(enviadoEn ? { enviadoEn } : {}),
      sucursalId: documento.sucursalId,
      creadoEn,
      actualizadoEn: enviadoEn ?? creadoEn,
    });
  }

  function destinatarioDe(clienteId: string) {
    const cliente = porId.get(clienteId);
    return cliente
      ? {
          nombre: cliente.nombre,
          contacto: cliente.contacto,
          telefono: cliente.telefono,
          clienteId,
        }
      : undefined;
  }

  const datosDePedido = (pedido: Pedido) => ({
    folio: pedido.folio,
    total: pedido.total,
    ...(pedido.fechaEntrega ? { entrega: pedido.fechaEntrega } : {}),
    ...(pedido.facturaId && facturas.get(pedido.facturaId)
      ? { factura: facturas.get(pedido.facturaId)?.folio }
      : {}),
  });

  const abiertos = pedidos
    .filter((pedido) => pedido.estado === "ABIERTO")
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.id.localeCompare(b.id));
  for (const pedido of abiertos.slice(0, BORRADORES_DE_PEDIDO)) {
    const destinatario = destinatarioDe(pedido.clienteId);
    if (destinatario) {
      agregar(
        "PEDIDO_CREADO",
        "BORRADOR",
        { tipo: "PEDIDO", id: pedido.id, folio: pedido.folio },
        destinatario,
        datosDePedido(pedido),
        pedido,
        pedido.fecha,
      );
    }
  }

  const facturadosRecientes = pedidos
    .filter(
      (pedido) =>
        pedido.estado === "FACTURADO" &&
        pedido.facturaId !== undefined &&
        grupos.get(pedido.clienteId) === "RECIENTE",
    )
    .map((pedido) => ({ pedido, factura: facturas.get(pedido.facturaId ?? "") }))
    .filter((par) => par.factura?.estado === "VIGENTE")
    .sort((a, b) => (b.factura?.fecha ?? "").localeCompare(a.factura?.fecha ?? ""));
  for (const { pedido, factura } of facturadosRecientes.slice(0, ENVIADOS_DE_FACTURA)) {
    const destinatario = destinatarioDe(pedido.clienteId);
    if (destinatario && factura) {
      const enviado =
        diasEntre(factura.fecha, hoy) > RANGO_DE_GRUPO.RECIENTE[1]
          ? sumarDias(hoy, -RANGO_DE_GRUPO.RECIENTE[1])
          : factura.fecha;
      agregar(
        "PEDIDO_FACTURADO",
        "ENVIADO",
        { tipo: "PEDIDO", id: pedido.id, folio: pedido.folio },
        destinatario,
        datosDePedido(pedido),
        pedido,
        enviado,
        enviado,
      );
    }
  }

  const enviadas = cotizaciones
    .filter((cotizacion) => estadoVisibleCotizacion(cotizacion, hoy) === "ENVIADA")
    .sort((a, b) => a.vigencia.localeCompare(b.vigencia) || a.id.localeCompare(b.id));
  const destinatarioDeCotizacion = (cotizacion: Cotizacion) => {
    if (cotizacion.clienteId) {
      return destinatarioDe(cotizacion.clienteId);
    }
    const prospecto = cotizacion.prospectoId
      ? prospectos.get(cotizacion.prospectoId)
      : undefined;
    return prospecto
      ? {
          nombre: prospecto.empresa,
          contacto: prospecto.contacto,
          telefono: prospecto.telefono,
        }
      : undefined;
  };
  const datosDeCotizacion = (cotizacion: Cotizacion) => ({
    folio: cotizacion.folio,
    total: cotizacion.total,
    vigencia: cotizacion.vigencia,
  });
  const origenDe = (cotizacion: Cotizacion): AvisoWhatsapp["origen"] => ({
    tipo: "COTIZACION",
    id: cotizacion.id,
    folio: cotizacion.folio,
  });

  const paraEnviada = enviadas.find(
    (cotizacion) =>
      cotizacion.clienteId === undefined ||
      grupos.get(cotizacion.clienteId) === "RECIENTE",
  );
  if (paraEnviada) {
    const destinatario = destinatarioDeCotizacion(paraEnviada);
    if (destinatario) {
      agregar(
        "COTIZACION",
        "ENVIADO",
        origenDe(paraEnviada),
        destinatario,
        datosDeCotizacion(paraEnviada),
        paraEnviada,
        paraEnviada.fecha,
        paraEnviada.fecha,
      );
    }
  }
  const paraBorrador = enviadas.filter((cotizacion) => cotizacion.id !== paraEnviada?.id);
  for (const cotizacion of paraBorrador.slice(0, BORRADORES_DE_COTIZACION)) {
    const destinatario = destinatarioDeCotizacion(cotizacion);
    if (destinatario) {
      agregar(
        "COTIZACION",
        "BORRADOR",
        origenDe(cotizacion),
        destinatario,
        datosDeCotizacion(cotizacion),
        cotizacion,
        cotizacion.fecha,
      );
    }
  }

  const cancelado = pedidos.find((pedido) => pedido.estado === "CANCELADO");
  const descartable = cancelado ?? abiertos[BORRADORES_DE_PEDIDO];
  if (descartable) {
    const destinatario = destinatarioDe(descartable.clienteId);
    if (destinatario) {
      agregar(
        cancelado ? "PEDIDO_CANCELADO" : "PEDIDO_CREADO",
        "DESCARTADO",
        { tipo: "PEDIDO", id: descartable.id, folio: descartable.folio },
        destinatario,
        datosDePedido(descartable),
        descartable,
        descartable.fecha,
      );
    }
  }

  const lejano = clientes.find((cliente) => grupos.get(cliente.id) === "LEJANO");
  const vendedorDeLejano = lejano?.vendedorId;
  const sucursalDeLejano = semillaUsuarios(hoy).find(
    (u) => u.id === vendedorDeLejano,
  )?.sucursalId;
  if (lejano && vendedorDeLejano && sucursalDeLejano) {
    agregar(
      "SEGUIMIENTO",
      "BORRADOR",
      { tipo: "CLIENTE", id: lejano.id },
      { nombre: lejano.nombre, contacto: lejano.contacto, clienteId: lejano.id },
      {},
      { sucursalId: sucursalDeLejano, vendedorId: vendedorDeLejano },
      sumarDias(hoy, -1),
    );
  }

  return avisos
    .sort(
      (a, b) =>
        a.creadoEn.localeCompare(b.creadoEn) || a.origen.id.localeCompare(b.origen.id),
    )
    .map((aviso, indice) => ({ ...aviso, id: idDe("avi", indice) }));
}

let ultima: { hoy: FechaISO; datos: DatosComerciales } | undefined;

function datosDe(hoy: FechaISO): DatosComerciales {
  if (ultima?.hoy !== hoy) {
    ultima = { hoy, datos: construir(hoy) };
  }
  return ultima.datos;
}

/* Cada exportación entrega copias: quien las recibe puede guardarlas sin tocar la caché. */

export function semillaContactosDeCliente(hoy: FechaISO): ContactoDeCliente[] {
  return structuredClone(datosDe(hoy).contactos);
}

export function semillaAvisos(hoy: FechaISO): AvisoWhatsapp[] {
  return structuredClone(datosDe(hoy).avisos);
}

/** Las cinco plantillas por omisión, con ids fijos; se siembran también en el modo «vacío». */
export function semillaPlantillasDeAviso(hoy: FechaISO): PlantillaDeAviso[] {
  return PLANTILLAS_POR_OMISION.map((plantilla, indice) => ({
    ...plantilla,
    id: idDe("pla", indice),
    creadoEn: momento(hoy, "08:00:00"),
    actualizadoEn: momento(hoy, "08:00:00"),
  }));
}
