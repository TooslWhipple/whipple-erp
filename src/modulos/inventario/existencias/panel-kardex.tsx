"use client";

import { PanelDetalle, StatusChip } from "@/components/shared";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ETIQUETA_UNIDAD, type Producto } from "@/modulos/catalogos";
import { formatFecha, formatMoneda, formatNumero } from "@/nucleo/formato";

import { Dato } from "../comun/piezas";
import {
  TONO_CLASE_MOVIMIENTO,
  claseDeMovimiento,
  etiquetaDeMovimiento,
  kardex,
} from "../dominio/existencias";
import type { Almacen, Existencia, MovimientoInventario } from "../dominio/tipos";

function Cantidad({ valor }: { valor: number }) {
  return valor === 0 ? (
    <span className="text-texto-terciario">—</span>
  ) : (
    <span className="tabular-nums">{formatNumero(valor)}</span>
  );
}

/**
 * Inspector de una existencia: lo que hay, su costo promedio y su valor, y el
 * kárdex del producto en el almacén (del más reciente al más antiguo).
 */
export function PanelKardex({
  abierto,
  onCerrar,
  existencia,
  producto,
  almacen,
  movimientos,
}: {
  abierto: boolean;
  onCerrar: () => void;
  existencia: Existencia | undefined;
  producto: Producto | undefined;
  almacen: Almacen | undefined;
  movimientos: readonly MovimientoInventario[];
}) {
  if (!existencia) {
    return null;
  }
  const renglones = kardex(
    movimientos,
    existencia.productoId,
    existencia.almacenId,
  ).reverse();
  const unidad = producto ? ETIQUETA_UNIDAD[producto.unidad] : "";

  return (
    <PanelDetalle
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={
        producto ? `${producto.clave} · ${producto.descripcion}` : existencia.productoId
      }
      subtitulo={almacen ? `${almacen.clave} · ${almacen.nombre}` : undefined}
      estado={
        <StatusChip
          tono={existencia.cantidad > 0 ? "verde" : "neutro"}
          etiqueta={existencia.cantidad > 0 ? "Con existencia" : "Sin existencia"}
        />
      }
      secciones={[
        {
          titulo: "Existencia",
          contenido: (
            <dl>
              <Dato etiqueta="Cantidad">
                <span className="tabular-nums">
                  {formatNumero(existencia.cantidad)} {unidad}
                </span>
              </Dato>
              <Dato etiqueta="Costo promedio">
                <span className="tabular-nums">
                  {formatMoneda(existencia.costoPromedio)}
                </span>
              </Dato>
              <Dato etiqueta="Valor">
                <span className="font-medium tabular-nums">
                  {formatMoneda(existencia.valor)}
                </span>
              </Dato>
            </dl>
          ),
        },
        {
          titulo: `Kárdex (${formatNumero(renglones.length)} movimientos)`,
          contenido: (
            <div className="-mx-1 overflow-x-auto">
              <Table className="text-xs">
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead className="text-right">Entrada</TableHead>
                    <TableHead className="text-right">Salida</TableHead>
                    <TableHead className="text-right">Saldo</TableHead>
                    <TableHead className="text-right">Costo prom.</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {renglones.map((renglon) => (
                    <TableRow key={renglon.movimiento.id}>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        {formatFecha(renglon.movimiento.fecha)}
                      </TableCell>
                      <TableCell>
                        <span className="flex flex-col">
                          <StatusChip
                            tono={
                              TONO_CLASE_MOVIMIENTO[claseDeMovimiento(renglon.movimiento)]
                            }
                            etiqueta={etiquetaDeMovimiento(renglon.movimiento)}
                          />
                          <span className="mt-0.5 font-mono text-texto-secundario">
                            {renglon.movimiento.referencia}
                          </span>
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Cantidad valor={renglon.entrada} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Cantidad valor={renglon.salida} />
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatNumero(renglon.saldo)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoneda(renglon.costoPromedio)}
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
