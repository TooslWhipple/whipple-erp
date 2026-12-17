"use client";

import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Link2, PencilLine, Unlink } from "lucide-react";

import {
  BarraProgreso,
  DataTable,
  DialogoConfirmar,
  MoneyAmount,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";
import type { Pedido } from "@/modulos/ventas";

import {
  desligarPedido,
  type ContratoConConsumo,
} from "../datos/servicios-contratos-marco";
import {
  ETIQUETA_AVISO_CONTRATO,
  ETIQUETA_ESTADO_CONTRATO_MARCO,
  consumoDeContrato,
  fraccionDeSaldo,
  type PartidaDeContrato,
} from "../dominio/contratos-marco";
import { textoDeVigencia, tonoDeBarra } from "./agregados";
import { DialogoLigarPedido } from "./dialogo-ligar-pedido";

interface FilaDePartida {
  partida: PartidaDeContrato;
  cantidad: number;
  importe: number;
  precioDistinto: boolean;
}

const COLUMNAS_DE_PARTIDAS: ColumnDef<FilaDePartida>[] = [
  {
    id: "producto",
    header: "Producto",
    accessorFn: (f) => f.partida.descripcion,
    cell: ({ row }) => (
      <div className="flex min-w-0 flex-col">
        <span className="break-words">{row.original.partida.descripcion}</span>
        {row.original.precioDistinto ? (
          <span className="text-xs text-atencion">Precio distinto al pactado</span>
        ) : null}
      </div>
    ),
  },
  {
    id: "precio",
    header: "Precio pactado",
    accessorFn: (f) => f.partida.precioPactado,
    cell: ({ row }) => <MoneyAmount valor={row.original.partida.precioPactado} />,
  },
  {
    id: "cantidad",
    header: "Cantidad",
    accessorFn: (f) => f.cantidad,
    cell: ({ row }) => (
      <span className="tabular-nums">{formatNumero(row.original.cantidad)}</span>
    ),
  },
  {
    id: "importe",
    header: "Consumido",
    accessorFn: (f) => f.importe,
    cell: ({ row }) => <MoneyAmount valor={row.original.importe} />,
  },
];

/**
 * Detalle de un contrato marco: cliente, vigencia, estado y avisos; monto
 * máximo, consumido y saldo con su barra; las partidas con lo consumido y
 * los pedidos ligados (como texto: la pantalla de pedidos no lee `?id=`).
 */
export function PanelContratoMarco({
  fila,
  cliente,
  hoy,
  onCerrar,
  onEditar,
}: {
  fila?: ContratoConConsumo;
  cliente: string;
  hoy: FechaISO;
  onCerrar: () => void;
  onEditar: () => void;
}) {
  if (!fila) {
    return <PanelDetalle abierto={false} onCerrar={onCerrar} titulo="" secciones={[]} />;
  }
  return (
    <PanelAbierto
      fila={fila}
      cliente={cliente}
      hoy={hoy}
      onCerrar={onCerrar}
      onEditar={onEditar}
    />
  );
}

function PanelAbierto({
  fila,
  cliente,
  hoy,
  onCerrar,
  onEditar,
}: {
  fila: ContratoConConsumo;
  cliente: string;
  hoy: FechaISO;
  onCerrar: () => void;
  onEditar: () => void;
}) {
  const { contrato, consumo, estado, avisos, pedidos } = fila;
  const [ligando, setLigando] = useState(false);
  const [desligando, setDesligando] = useState<Pedido | undefined>();
  const desligar = useMutacion({
    ejecutar: (pedido: Pedido) => desligarPedido(contrato.id, pedido.id),
    exito: "Pedido desligado: ya no consume el saldo del contrato.",
  });

  const etiquetaEstado = ETIQUETA_ESTADO_CONTRATO_MARCO[estado];
  const saldo = fraccionDeSaldo(contrato, consumo);
  const filas: FilaDePartida[] = contrato.partidas.map((partida, indice) => {
    const delConsumo = consumo.porPartida[indice];
    return {
      partida,
      cantidad: delConsumo.cantidad,
      importe: delConsumo.importe,
      precioDistinto: delConsumo.precioDistinto,
    };
  });

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={contrato.folio}
        subtitulo={`${cliente} · ${contrato.titulo}`}
        estado={
          <div className="flex flex-wrap gap-1">
            <StatusChip tono={etiquetaEstado.tono} etiqueta={etiquetaEstado.etiqueta} />
            {avisos.map((aviso) => (
              <StatusChip
                key={aviso}
                tono="ambar"
                etiqueta={ETIQUETA_AVISO_CONTRATO[aviso]}
              />
            ))}
          </div>
        }
        secciones={[
          {
            titulo: "Contrato",
            contenido: (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                <dt className="text-texto-secundario">Cliente</dt>
                <dd className="break-words">{cliente}</dd>
                <dt className="text-texto-secundario">Vigencia</dt>
                <dd>
                  {formatFecha(contrato.vigenciaInicio)} al{" "}
                  {formatFecha(contrato.vigenciaFin)}
                  <span className="block text-texto-secundario">
                    {textoDeVigencia(contrato, hoy)}
                  </span>
                </dd>
                {contrato.notas ? (
                  <>
                    <dt className="text-texto-secundario">Notas</dt>
                    <dd className="break-words">{contrato.notas}</dd>
                  </>
                ) : null}
              </dl>
            ),
          },
          {
            titulo: "Saldo",
            contenido: (
              <div className="flex flex-col gap-2">
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                  <dt className="text-texto-secundario">Monto máximo</dt>
                  <dd className="text-right">
                    <MoneyAmount valor={contrato.montoMaximo} />
                  </dd>
                  <dt className="text-texto-secundario">Consumido</dt>
                  <dd className="text-right">
                    <MoneyAmount valor={consumo.consumido} />
                  </dd>
                  <dt className="text-texto-secundario">Saldo</dt>
                  <dd className="text-right font-medium">
                    <MoneyAmount valor={consumo.saldo} />
                  </dd>
                </dl>
                <BarraProgreso
                  valor={consumo.fraccionConsumida}
                  tono={tonoDeBarra(saldo)}
                  etiqueta="Consumido del monto máximo"
                />
              </div>
            ),
          },
          {
            titulo: "Partidas",
            contenido: (
              <DataTable
                columnas={COLUMNAS_DE_PARTIDAS}
                datos={filas}
                idDeFila={(f) => f.partida.productoId}
                ocultarEnMovil={["precio"]}
              />
            ),
          },
          {
            titulo: "Pedidos ligados",
            contenido:
              pedidos.length === 0 ? (
                <span className="text-texto-secundario">
                  Ningún pedido ligado todavía.
                </span>
              ) : (
                <ul className="flex flex-col divide-y divide-borde">
                  {pedidos.map((pedido) => (
                    <li
                      key={pedido.id}
                      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5"
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="font-mono text-sm">{pedido.folio}</span>
                        <span className="text-xs text-texto-secundario">
                          {formatFecha(pedido.fecha)} · consume{" "}
                          <MoneyAmount
                            valor={consumoDeContrato(contrato, [pedido]).consumido}
                          />
                        </span>
                      </span>
                      <SoloConPermiso permiso="obra.contratos-marco.ligar">
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={desligar.pendiente}
                          onClick={() => setDesligando(pedido)}
                        >
                          <Unlink aria-hidden />
                          Desligar
                        </Button>
                      </SoloConPermiso>
                    </li>
                  ))}
                </ul>
              ),
          },
        ]}
        acciones={
          <div className="flex flex-wrap gap-2">
            <SoloConPermiso permiso="obra.contratos-marco.ligar">
              <Button onClick={() => setLigando(true)}>
                <Link2 aria-hidden />
                Ligar pedido
              </Button>
            </SoloConPermiso>
            <SoloConPermiso permiso="obra.contratos-marco.editar">
              <Button variant="outline" onClick={onEditar}>
                <PencilLine aria-hidden />
                Editar
              </Button>
            </SoloConPermiso>
          </div>
        }
      />
      <DialogoLigarPedido
        abierto={ligando}
        onAbiertoChange={setLigando}
        contrato={contrato}
        cliente={cliente}
      />
      <DialogoConfirmar
        abierto={desligando !== undefined}
        onAbiertoChange={(abrir) => !abrir && setDesligando(undefined)}
        titulo={`¿Desligar ${desligando?.folio ?? ""}?`}
        descripcion="El pedido deja de consumir el saldo del contrato. Se puede volver a ligar después."
        textoConfirmar="Desligar"
        destructivo
        onConfirmar={async () => {
          if (desligando && (await desligar.ejecutar(desligando)).ok) {
            setDesligando(undefined);
          }
        }}
      />
    </>
  );
}
