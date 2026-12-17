import type { Unidad } from "@/modulos/catalogos";
import { importePartida, type Pedido } from "@/modulos/ventas";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { diasEntre } from "@/nucleo/fechas";
import { formatFecha } from "@/nucleo/formato";
import type { Entidad, FechaISO } from "@/nucleo/tipos";

/*
 * Contratos marco con clientes (sub-plan 13b del catálogo 88, decisiones 8 a
 * 10): monto máximo y precios pactados por producto, consumidos por los
 * pedidos que se le ligan. `Pedido` no cambia: el vínculo vive en su propia
 * colección. Todo es diseño propio, por validar con Allan.
 */

/** Un contrato vigente avisa «Por vencer» con estos días o menos para su fin. */
export const DIAS_POR_VENCER = 30;
/** Un contrato vigente avisa «Por agotarse» con un saldo de esta fracción o menos. */
export const PORCENTAJE_POR_AGOTARSE = 0.2;
/** Con estos días o menos para el fin, el aviso es urgente. */
export const DIAS_URGENTE_POR_VENCER = 7;
/** Con un saldo de esta fracción o menos, el aviso es urgente. */
export const PORCENTAJE_URGENTE_POR_AGOTARSE = 0.05;

export interface PartidaDeContrato {
  productoId: string;
  descripcion: string;
  unidad: Unidad;
  precioPactado: number;
}

export interface ContratoMarco extends Entidad {
  /** CM-AAAA-NNNN. */
  folio: string;
  clienteId: string;
  titulo: string;
  vigenciaInicio: FechaISO;
  vigenciaFin: FechaISO;
  /** En pesos, sin IVA. */
  montoMaximo: number;
  partidas: PartidaDeContrato[];
  notas?: string;
}

/** Liga un pedido de `ventas` a un contrato marco. */
export interface PedidoDeContrato extends Entidad {
  contratoId: string;
  pedidoId: string;
}

export type EstadoDeContrato = "POR_INICIAR" | "VIGENTE" | "VENCIDO" | "AGOTADO";
export type AvisoDeContrato = "POR_VENCER" | "POR_AGOTARSE";

export interface ConsumoDeContrato {
  consumido: number;
  saldo: number;
  fraccionConsumida: number;
  porPartida: {
    indice: number;
    cantidad: number;
    importe: number;
    precioDistinto: boolean;
  }[];
}

/** Lo que se captura de un contrato: todo menos los campos que ponen el repositorio y el folio. */
export type EntradaContratoMarco = Omit<ContratoMarco, keyof Entidad | "folio">;

export const ETIQUETA_ESTADO_CONTRATO_MARCO: Record<
  EstadoDeContrato,
  { etiqueta: string; tono: "verde" | "ambar" | "rojo" | "azul" | "neutro" }
> = {
  POR_INICIAR: { etiqueta: "Por iniciar", tono: "azul" },
  VIGENTE: { etiqueta: "Vigente", tono: "verde" },
  VENCIDO: { etiqueta: "Vencido", tono: "neutro" },
  AGOTADO: { etiqueta: "Agotado", tono: "rojo" },
};

export const ETIQUETA_AVISO_CONTRATO: Record<AvisoDeContrato, string> = {
  POR_VENCER: "Por vencer",
  POR_AGOTARSE: "Por agotarse",
};

/**
 * Lo que los pedidos ligados consumen del contrato: el importe neto de sus
 * partidas con un producto del contrato, solo de pedidos no cancelados. Una
 * partida ajena al contrato no consume. `precioDistinto` marca la partida
 * del contrato que algún pedido vendió a otro precio que el pactado.
 */
export function consumoDeContrato(
  contrato: Pick<ContratoMarco, "montoMaximo" | "partidas">,
  pedidos: readonly Pick<Pedido, "estado" | "partidas">[],
): ConsumoDeContrato {
  const porPartida = contrato.partidas.map((_, indice) => ({
    indice,
    cantidad: 0,
    importe: 0,
    precioDistinto: false,
  }));
  const indicePorProducto = new Map(
    contrato.partidas.map((partida, indice) => [partida.productoId, indice]),
  );
  for (const pedido of pedidos) {
    if (pedido.estado === "CANCELADO") continue;
    for (const partida of pedido.partidas) {
      const indice =
        partida.productoId === undefined
          ? undefined
          : indicePorProducto.get(partida.productoId);
      if (indice === undefined) continue;
      const acumulado = porPartida[indice];
      acumulado.cantidad += partida.cantidad;
      acumulado.importe = redondearCentavos(acumulado.importe + importePartida(partida));
      if (partida.precioUnitario !== contrato.partidas[indice].precioPactado) {
        acumulado.precioDistinto = true;
      }
    }
  }
  const consumido = sumar(porPartida.map((p) => p.importe));
  return {
    consumido,
    saldo: redondearCentavos(contrato.montoMaximo - consumido),
    fraccionConsumida: contrato.montoMaximo > 0 ? consumido / contrato.montoMaximo : 0,
    porPartida,
  };
}

/** Fracción del monto máximo que queda por consumir (negativa si se rebasó). */
export function fraccionDeSaldo(
  contrato: Pick<ContratoMarco, "montoMaximo">,
  consumo: Pick<ConsumoDeContrato, "saldo">,
): number {
  return contrato.montoMaximo > 0 ? consumo.saldo / contrato.montoMaximo : 0;
}

export type NivelDeSaldo = "HOLGADO" | "BAJO" | "CRITICO";

/** Holgado arriba del 20% de saldo, bajo hasta el 5% y crítico desde ahí. */
export function nivelDeSaldo(fraccion: number): NivelDeSaldo {
  if (fraccion <= PORCENTAJE_URGENTE_POR_AGOTARSE) return "CRITICO";
  return fraccion <= PORCENTAJE_POR_AGOTARSE ? "BAJO" : "HOLGADO";
}

/** Días de `hoy` al fin de la vigencia: 0 el último día y negativo si ya terminó. */
export function diasParaVencer(
  contrato: Pick<ContratoMarco, "vigenciaFin">,
  hoy: FechaISO,
): number {
  return diasEntre(hoy, contrato.vigenciaFin);
}

/** Por precedencia: vencido, agotado, por iniciar y si no, vigente (decisión 10). */
export function estadoDeContrato(
  contrato: Pick<ContratoMarco, "vigenciaInicio" | "vigenciaFin">,
  consumo: Pick<ConsumoDeContrato, "saldo">,
  hoy: FechaISO,
): EstadoDeContrato {
  if (hoy > contrato.vigenciaFin) return "VENCIDO";
  if (consumo.saldo <= 0) return "AGOTADO";
  if (hoy < contrato.vigenciaInicio) return "POR_INICIAR";
  return "VIGENTE";
}

/** Avisos de un contrato vigente; los demás estados no avisan. */
export function avisosDeContrato(
  contrato: Pick<ContratoMarco, "vigenciaInicio" | "vigenciaFin" | "montoMaximo">,
  consumo: Pick<ConsumoDeContrato, "saldo">,
  hoy: FechaISO,
): AvisoDeContrato[] {
  if (estadoDeContrato(contrato, consumo, hoy) !== "VIGENTE") return [];
  const avisos: AvisoDeContrato[] = [];
  if (diasParaVencer(contrato, hoy) <= DIAS_POR_VENCER) avisos.push("POR_VENCER");
  if (nivelDeSaldo(fraccionDeSaldo(contrato, consumo)) !== "HOLGADO") {
    avisos.push("POR_AGOTARSE");
  }
  return avisos;
}

/** El contrato es de un cliente. */
export function errorDeClienteDeContrato(clienteId: string): string | null {
  return clienteId === "" ? "Elige el cliente del contrato." : null;
}

/** Título no vacío. */
export function errorDeTituloDeContrato(titulo: string): string | null {
  return titulo.trim() === "" ? "Escribe el título del contrato." : null;
}

/** La vigencia tiene inicio. */
export function errorDeInicioDeVigencia(inicio: FechaISO): string | null {
  return inicio === "" ? "Elige el inicio de la vigencia." : null;
}

/**
 * La vigencia tiene fin y no es anterior al inicio (un contrato de un solo día
 * sí vale). Sin inicio no hay contra qué comparar: eso lo dice
 * `errorDeInicioDeVigencia`.
 */
export function errorDeFinDeVigencia(inicio: FechaISO, fin: FechaISO): string | null {
  if (fin === "") return "Elige el fin de la vigencia.";
  return fin < inicio ? "El fin de la vigencia no puede ser anterior al inicio." : null;
}

/** Monto máximo mayor que cero. */
export function errorDeMontoMaximo(monto: number): string | null {
  return !Number.isFinite(monto) || monto <= 0
    ? "El monto máximo debe ser mayor que cero."
    : null;
}

/** Al menos una partida, cada una con precio pactado mayor que cero y sin productos repetidos. */
export function errorDePartidasDeContrato(
  partidas: readonly Pick<PartidaDeContrato, "productoId" | "precioPactado">[],
): string | null {
  if (partidas.length === 0) return "Agrega al menos una partida con su precio pactado.";
  if (partidas.some((p) => p.productoId === ""))
    return "Elige el producto de cada partida.";
  if (partidas.some((p) => !Number.isFinite(p.precioPactado) || p.precioPactado <= 0)) {
    return "Cada precio pactado debe ser mayor que cero.";
  }
  const productos = partidas.map((p) => p.productoId);
  if (new Set(productos).size !== productos.length) {
    return "Un producto no puede ir en dos partidas del contrato.";
  }
  return null;
}

/** Por qué no se puede guardar el contrato, o `null`. */
export function errorDeContrato(entrada: EntradaContratoMarco): string | null {
  return (
    errorDeClienteDeContrato(entrada.clienteId) ??
    errorDeTituloDeContrato(entrada.titulo) ??
    errorDeInicioDeVigencia(entrada.vigenciaInicio) ??
    errorDeFinDeVigencia(entrada.vigenciaInicio, entrada.vigenciaFin) ??
    errorDeMontoMaximo(entrada.montoMaximo) ??
    errorDePartidasDeContrato(entrada.partidas)
  );
}

/** Algún producto del pedido está entre las partidas del contrato. */
function traeProductoDelContrato(
  contrato: Pick<ContratoMarco, "partidas">,
  pedido: Pick<Pedido, "partidas">,
): boolean {
  const productos = new Set(contrato.partidas.map((p) => p.productoId));
  return pedido.partidas.some(
    (p) => p.productoId !== undefined && productos.has(p.productoId),
  );
}

/**
 * Por qué no se puede ligar el pedido al contrato, o `null`: otro cliente,
 * fuera de vigencia, cancelado, ya ligado a cualquier contrato (también a
 * este) o sin ningún producto del contrato (decisiones 9 y 15).
 */
export function errorParaLigar(
  contrato: ContratoMarco,
  pedido: Pedido,
  vinculos: readonly PedidoDeContrato[],
): string | null {
  if (pedido.clienteId !== contrato.clienteId) return "El pedido es de otro cliente.";
  if (pedido.fecha < contrato.vigenciaInicio || pedido.fecha > contrato.vigenciaFin) {
    return `El pedido es del ${formatFecha(pedido.fecha)}, fuera de la vigencia del contrato.`;
  }
  if (pedido.estado === "CANCELADO") return "El pedido está cancelado.";
  const vinculo = vinculos.find((v) => v.pedidoId === pedido.id);
  if (vinculo) {
    return vinculo.contratoId === contrato.id
      ? "El pedido ya está ligado a este contrato."
      : "El pedido ya está ligado a otro contrato.";
  }
  if (!traeProductoDelContrato(contrato, pedido)) {
    return "Ningún producto del pedido está en el contrato.";
  }
  return null;
}

/**
 * Por qué no se puede editar un contrato con pedidos ligados, o `null`: no
 * cambia de cliente, ningún pedido ligado queda fuera de la vigencia ni sin
 * producto del contrato, y el monto máximo no baja del consumo.
 */
export function errorAlEditarContrato(
  actual: Pick<ContratoMarco, "clienteId">,
  entrada: EntradaContratoMarco,
  ligados: readonly Pedido[],
): string | null {
  if (ligados.length === 0) return null;
  if (entrada.clienteId !== actual.clienteId) {
    return "El contrato tiene pedidos ligados: no puede cambiar de cliente.";
  }
  const fuera = ligados.find(
    (p) => p.fecha < entrada.vigenciaInicio || p.fecha > entrada.vigenciaFin,
  );
  if (fuera) {
    return `El pedido ${fuera.folio} quedaría fuera de la vigencia: deslígalo antes.`;
  }
  const sinProducto = ligados.find((p) => !traeProductoDelContrato(entrada, p));
  if (sinProducto) {
    return `El pedido ${sinProducto.folio} quedaría sin productos del contrato: deslígalo antes.`;
  }
  const { consumido } = consumoDeContrato(entrada, ligados);
  if (entrada.montoMaximo < consumido) {
    return "El monto máximo no puede quedar debajo de lo ya consumido.";
  }
  return null;
}
