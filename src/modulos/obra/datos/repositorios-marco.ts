import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatMoneda } from "@/nucleo/formato";

import type { ContratoMarco, PedidoDeContrato } from "../dominio/contratos-marco";
import { semillaContratosMarco, semillaPedidosDeContrato } from "./semillas-marco";

/*
 * Contratos marco del sub-plan 13b del catálogo 88. Globales: un contrato es
 * del cliente y sus pedidos pueden ser de cualquier sucursal (decisión 8).
 */

export const repoContratosMarco: Repositorio<ContratoMarco> =
  crearRepositorio<ContratoMarco>({
    coleccion: "obra.contratosMarco",
    etiqueta: "Contratos marco",
    prefijoId: "cm",
    semilla: semillaContratosMarco,
    describir: (contrato) =>
      `${contrato.folio} ${contrato.titulo} (máximo ${formatMoneda(contrato.montoMaximo)})`,
  });

export const repoPedidosDeContrato: Repositorio<PedidoDeContrato> =
  crearRepositorio<PedidoDeContrato>({
    coleccion: "obra.pedidosDeContrato",
    etiqueta: "Pedidos de contrato marco",
    prefijoId: "pdc",
    semilla: semillaPedidosDeContrato,
    describir: (vinculo) =>
      `Pedido ${vinculo.pedidoId} en el contrato ${vinculo.contratoId}`,
  });
