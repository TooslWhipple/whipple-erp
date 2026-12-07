"use client";

import {
  BarraProgreso,
  MoneyAmount,
  PanelDetalle,
  StatusChip,
} from "@/components/shared";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ETIQUETA_PARTIDA, ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import { formatFecha, formatNumero, formatPorcentaje } from "@/nucleo/formato";

import { Dato, Indice } from "../comun/piezas";
import type { CorteSemanal } from "../dominio/tipos";
import {
  ETIQUETA_ESTADO_CONTRATO,
  TONO_ESTADO_CONTRATO,
  conceptosDeContrato,
  type FilaContrato,
} from "./agregados";

/** Inspector de un contrato: sus datos, sus conceptos y sus indicadores. */
export function PanelContrato({
  fila,
  cortes,
  onCerrar,
}: {
  fila: FilaContrato | undefined;
  cortes: readonly CorteSemanal[];
  onCerrar: () => void;
}) {
  if (!fila) {
    return null;
  }
  const { contrato } = fila;
  const conceptos = conceptosDeContrato(contrato, cortes);

  return (
    <PanelDetalle
      abierto
      onCerrar={onCerrar}
      titulo={contrato.folio}
      subtitulo={`${ETIQUETA_PARTIDA[contrato.partida]} · ${fila.contratista}`}
      estado={
        <StatusChip
          tono={TONO_ESTADO_CONTRATO[fila.estado]}
          etiqueta={ETIQUETA_ESTADO_CONTRATO[fila.estado]}
        />
      }
      secciones={[
        {
          titulo: "Datos del contrato",
          contenido: (
            <dl>
              <Dato etiqueta="Monto contratado">
                <MoneyAmount valor={fila.monto} />
              </Dato>
              <Dato etiqueta="Anticipo">
                <MoneyAmount valor={fila.anticipo} />{" "}
                <span className="text-texto-secundario">
                  ({formatPorcentaje(contrato.anticipoPct, 0)})
                </span>
              </Dato>
              <Dato etiqueta="Fondo de garantía">
                {formatPorcentaje(contrato.fondoGarantiaPct, 0)} de cada estimación
              </Dato>
              <Dato etiqueta="Periodo">
                {formatFecha(contrato.inicioPlan)} – {formatFecha(contrato.finPlan)}
              </Dato>
            </dl>
          ),
        },
        {
          titulo: "Indicadores",
          contenido: (
            <dl>
              <Dato etiqueta="Avance físico">
                <BarraProgreso valor={fila.avanceFisico} etiqueta="Avance físico" />
              </Dato>
              <Dato etiqueta="Avance planeado">
                <BarraProgreso
                  valor={fila.avancePlaneado}
                  tono="neutro"
                  etiqueta="Avance planeado"
                />
              </Dato>
              <Dato etiqueta="Valor ganado (EV)">
                <MoneyAmount valor={fila.ev} />
              </Dato>
              <Dato etiqueta="Valor planeado (PV)">
                <MoneyAmount valor={fila.pv} />
              </Dato>
              <Dato etiqueta="Costo real (AC)">
                <MoneyAmount valor={fila.ac} />
              </Dato>
              <Dato etiqueta="SPI">
                <Indice valor={fila.spi} />
              </Dato>
              <Dato etiqueta="CPI">
                <Indice valor={fila.cpi} />
              </Dato>
            </dl>
          ),
        },
        {
          titulo: "Conceptos",
          contenido: (
            <div className="overflow-x-auto rounded-lg border border-borde">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Concepto</TableHead>
                    <TableHead className="text-right">Contratado</TableHead>
                    <TableHead className="text-right">P. U.</TableHead>
                    <TableHead className="text-right">Importe</TableHead>
                    <TableHead className="text-right">Ejecutado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {conceptos.map(({ concepto, importe, ejecutado }) => (
                    <TableRow key={concepto.id}>
                      <TableCell className="max-w-48">
                        <span className="block font-mono text-xs text-texto-secundario">
                          {concepto.clave}
                        </span>
                        <span className="block truncate">{concepto.descripcion}</span>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums">
                        {formatNumero(concepto.volumenContratado)}{" "}
                        {ETIQUETA_UNIDAD[concepto.unidad]}
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyAmount valor={concepto.precioUnitario} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyAmount valor={importe} />
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums">
                        {formatNumero(ejecutado)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ),
        },
      ]}
    />
  );
}
