import {
  ETIQUETA_ESTADO_EMBARQUE,
  indicadoresDeEmbarques,
} from "@/modulos/comercio-exterior";
import { formatCantidad, formatFecha } from "@/nucleo/formato";

import type { ContextoDeAbasto } from "../datos/abasto";
import {
  contenedoresEnCamino,
  pedidosDetenidos,
  productosBajoObjetivo,
  sugerenciaDeCompra,
  type EmbarqueEnCamino,
  type PedidoDetenido,
  type ProductoBajoObjetivo,
} from "../dominio/abasto";
import {
  faltaPrender,
  sinDato,
  type FilaDeRespuesta,
  type Intencion,
  type RespuestaDelCopiloto,
} from "../dominio/motor";
import { PANTALLAS, conTope } from "../dominio/respuestas";

/*
 * Lo que sabe contestar el copiloto de abasto (decisión 6 del sub-plan 18):
 * las tres preguntas de la captura p17-1 y qué comprar esta semana. Diseño
 * propio, por validar con Allan.
 */

const piezas = (cantidad: number) => formatCantidad(cantidad, "pieza", "piezas");

/** Con varias sucursales a la vista, el producto lleva la suya para no confundirse. */
function nombreDeProducto(
  { cobertura }: ProductoBajoObjetivo,
  contexto: ContextoDeAbasto,
  conSucursal: boolean,
): string {
  const producto = contexto.productos.get(cobertura.productoId) ?? cobertura.productoId;
  return conSucursal
    ? `${producto} · ${contexto.sucursales.get(cobertura.sucursalId) ?? cobertura.sucursalId}`
    : producto;
}

function variasSucursales(bajo: readonly ProductoBajoObjetivo[]): boolean {
  return new Set(bajo.map(({ cobertura }) => cobertura.sucursalId)).size > 1;
}

function textoDeCompra(bajo: readonly ProductoBajoObjetivo[]): string {
  const sugerencia = sugerenciaDeCompra(bajo);
  return `comprar ${formatCantidad(sugerencia.productos, "producto", "productos")}, ${piezas(sugerencia.piezas)}`;
}

function bajoCobertura(contexto: ContextoDeAbasto): RespuestaDelCopiloto {
  const titulo = "Riesgo de desabasto";
  if (contexto.coberturas === undefined) return faltaPrender("inventario-visual", titulo);
  const bajo = productosBajoObjetivo(contexto.coberturas);
  if (bajo.length === 0) {
    return sinDato(titulo, "Ningún producto está por debajo del objetivo de cobertura.");
  }
  const productos = new Set(bajo.map(({ cobertura }) => cobertura.productoId)).size;
  const conSucursal = variasSucursales(bajo);
  return {
    titulo: `${formatCantidad(productos, "producto", "productos")} bajo el objetivo de cobertura`,
    resumen: `Sugerencia: ${textoDeCompra(bajo)}. La barra dice qué parte del objetivo cubre cada uno; primero el que se acaba antes.`,
    filas: conTope(
      bajo.map((producto) => ({
        etiqueta: nombreDeProducto(producto, contexto, conSucursal),
        valor: `${formatCantidad(Math.floor(producto.dias), "día", "días")} · comprar ${piezas(producto.cobertura.sugerida)}`,
        tono: producto.tono,
        progreso: producto.fraccion,
      })),
    ),
    fuentes: [PANTALLAS.cobertura],
    faltantes: [],
  };
}

function queComprar(contexto: ContextoDeAbasto): RespuestaDelCopiloto {
  const titulo = "Qué comprar esta semana";
  if (contexto.coberturas === undefined) return faltaPrender("inventario-visual", titulo);
  const bajo = productosBajoObjetivo(contexto.coberturas)
    .filter(({ cobertura }) => cobertura.sugerida > 0)
    .sort((a, b) => b.cobertura.sugerida - a.cobertura.sugerida);
  if (bajo.length === 0) {
    return sinDato(titulo, "No hace falta comprar: la cobertura alcanza el objetivo.");
  }
  const conSucursal = variasSucursales(bajo);
  return {
    titulo: `Esta semana conviene ${textoDeCompra(bajo)}`,
    resumen:
      "Ordenado por piezas sugeridas, con lo que hay y lo que ya viene en camino descontado.",
    filas: conTope(
      bajo.map((producto) => ({
        etiqueta: nombreDeProducto(producto, contexto, conSucursal),
        valor: piezas(producto.cobertura.sugerida),
        tono: producto.tono,
      })),
    ),
    fuentes: [PANTALLAS.cobertura],
    faltantes: [],
  };
}

function filaDeEmbarque({ embarque, retraso }: EmbarqueEnCamino): FilaDeRespuesta {
  const etiqueta = `${embarque.referencia} · ${embarque.puertoOrigen} → ${embarque.puertoDestino}`;
  const estado = ETIQUETA_ESTADO_EMBARQUE[embarque.estado];
  return retraso === undefined
    ? { etiqueta, valor: `${estado} · ETA ${formatFecha(embarque.eta)}` }
    : {
        etiqueta,
        valor: `${estado} · Retraso ${formatCantidad(retraso, "día", "días")}`,
        tono: "ambar",
      };
}

function contenedores(contexto: ContextoDeAbasto): RespuestaDelCopiloto {
  const titulo = "Contenedores en curso";
  if (contexto.embarques === undefined) return faltaPrender("embarques", titulo);
  const enCamino = contenedoresEnCamino(contexto.embarques, contexto.hoy);
  if (enCamino.length === 0) {
    return sinDato(titulo, "No hay embarques en camino.");
  }
  const { contenedoresEnCurso } = indicadoresDeEmbarques(contexto.embarques);
  const conRetraso = enCamino.filter((e) => e.retraso !== undefined).length;
  return {
    titulo: `${formatCantidad(contenedoresEnCurso, "contenedor", "contenedores")} en curso · ${formatCantidad(conRetraso, "embarque", "embarques")} con retraso`,
    resumen:
      conRetraso > 0
        ? "Primero los que ya pasaron su fecha estimada de llegada sin tocar puerto."
        : "Todos vienen a tiempo; primero el que llega antes.",
    filas: conTope(enCamino.map(filaDeEmbarque)),
    fuentes: [PANTALLAS.embarques],
    faltantes: [],
  };
}

function filaDePedido(
  { pedido, motivo }: PedidoDetenido,
  contexto: ContextoDeAbasto,
): FilaDeRespuesta {
  const cliente = contexto.clientes.get(pedido.clienteId) ?? pedido.clienteId;
  return {
    etiqueta: `${pedido.folio} · ${cliente}`,
    valor: pedido.fechaEntrega
      ? `${motivo} · entrega ${formatFecha(pedido.fechaEntrega)}`
      : motivo,
  };
}

function detenidos(contexto: ContextoDeAbasto): RespuestaDelCopiloto {
  const titulo = "Pedidos detenidos";
  if (contexto.pedidos === undefined) return faltaPrender("ventas-y-crm", titulo);
  const resumen = pedidosDetenidos(contexto.pedidos, contexto.hoy);
  if (resumen.detenidos.length === 0) {
    return sinDato(titulo, "Ningún pedido abierto está detenido.");
  }
  return {
    titulo: formatCantidad(
      resumen.detenidos.length,
      "pedido detenido",
      "pedidos detenidos",
    ),
    resumen:
      "Cuento los pedidos abiertos con la entrega vencida o sin existencia suficiente, cada uno por el primer motivo que lo detiene.",
    filas: [
      ...resumen.porMotivo.map(({ motivo, cuantos }) => ({
        etiqueta: motivo,
        valor: formatCantidad(cuantos, "pedido", "pedidos"),
        tono: "ambar" as const,
      })),
      // Sin tope: la pantalla de pedidos no dice cuáles están detenidos ni por qué.
      ...resumen.detenidos.map((detenido) => filaDePedido(detenido, contexto)),
    ],
    fuentes: [PANTALLAS.pedidos],
    faltantes: [],
  };
}

export const INTENCIONES_DE_ABASTO: readonly Intencion<ContextoDeAbasto>[] = [
  {
    id: "bajo-cobertura",
    pregunta:
      "¿Qué productos están en riesgo de desabasto este mes y qué tengo que comprar?",
    grupo: "Abasto",
    claves: ["riesgo", "desabasto", "producto", "cobertura", "falta", "acaba"],
    perfiles: ["COMPRAS"],
    responder: bajoCobertura,
  },
  {
    id: "contenedores",
    pregunta: "¿Dónde vienen mis contenedores y cuáles llegan tarde?",
    grupo: "Embarques",
    claves: ["contenedor", "embarque", "tarde", "llega", "retras", "barco", "aduana"],
    perfiles: ["COMPRAS"],
    responder: contenedores,
  },
  {
    id: "pedidos-detenidos",
    pregunta: "¿Qué pedidos de clientes están detenidos y por qué?",
    grupo: "Pedidos",
    claves: ["pedido", "detenid", "cliente", "atorad", "entrega"],
    perfiles: ["COMPRAS"],
    responder: detenidos,
  },
  {
    id: "que-comprar",
    pregunta: "¿Qué compro esta semana?",
    grupo: "Abasto",
    claves: ["compr", "semana", "pedir", "surtir"],
    perfiles: ["COMPRAS"],
    responder: queComprar,
  },
];
