"use client";

import { useId } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { FieldErrors } from "react-hook-form";

import {
  CampoFormulario,
  CampoMoneda,
  MoneyAmount,
  SelectorBuscable,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ETIQUETA_UNIDAD,
  UNIDADES,
  type Producto,
  type Unidad,
} from "@/modulos/catalogos";
import { formatMoneda, formatPorcentaje } from "@/nucleo/formato";

import {
  TASAS_IVA_DOCUMENTO,
  importePartida,
  totalesDeDocumento,
} from "../dominio/documentos";
import { numeroCapturado } from "../comun/numeros";
import type { PartidaVenta } from "../dominio/tipos";
import { PARTIDA_VACIA, SIN_PRODUCTO, type PartidaFormulario } from "./esquemas";

export type ErroresPartidas = FieldErrors<{ partidas: PartidaFormulario[] }>["partidas"];

function partidaParaCalculo(partida: PartidaFormulario): PartidaVenta {
  return {
    descripcion: partida.descripcion,
    cantidad: numeroCapturado(partida.cantidad),
    unidad: partida.unidad,
    precioUnitario: numeroCapturado(partida.precioUnitario),
    descuento: numeroCapturado(partida.descuento),
  };
}

const ITEMS_TASA = Object.fromEntries(
  TASAS_IVA_DOCUMENTO.map((tasa) => [String(tasa), formatPorcentaje(tasa, 0)]),
);

/**
 * Editor de partidas de un documento de venta: elegir un producto (solo los
 * de MXN) llena descripción, unidad y precio; la tasa de IVA es del documento
 * (decisión 17) y elegir un producto no la cambia. Importes y totales en vivo.
 */
export function EditorPartidas({
  partidas,
  onChange,
  tasaIva,
  onTasaIvaChange,
  productos,
  errores,
}: {
  partidas: PartidaFormulario[];
  onChange: (partidas: PartidaFormulario[]) => void;
  tasaIva: number;
  onTasaIvaChange: (tasa: number) => void;
  /** Productos vendibles: activos y en MXN. */
  productos: readonly Producto[];
  errores: ErroresPartidas;
}) {
  const idBase = useId();
  const totales = totalesDeDocumento(partidas.map(partidaParaCalculo), tasaIva);
  const opcionesProducto = productos.map((producto) => ({
    valor: producto.id,
    etiqueta: `${producto.clave} · ${producto.descripcion}`,
    descripcion: `${formatMoneda(producto.precioVenta)} por ${ETIQUETA_UNIDAD[producto.unidad].toLowerCase()}`,
  }));
  const errorGeneral = errores?.message ?? errores?.root?.message;

  function cambiar(indice: number, cambios: Partial<PartidaFormulario>) {
    onChange(partidas.map((p, i) => (i === indice ? { ...p, ...cambios } : p)));
  }

  function elegirProducto(indice: number, productoId: string) {
    const producto = productos.find((p) => p.id === productoId);
    if (!producto) {
      return;
    }
    cambiar(indice, {
      productoId,
      descripcion: producto.descripcion,
      unidad: producto.unidad,
      precioUnitario: producto.precioVenta,
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col divide-y divide-borde rounded-lg border border-borde">
        {partidas.map((partida, i) => {
          const id = `${idBase}-partida-${i}`;
          const error = errores?.[i];
          return (
            <li key={i} className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-12">
              <div className="col-span-2 sm:col-span-5">
                <CampoFormulario
                  etiqueta={`Producto ${i + 1}`}
                  htmlFor={`${id}-producto`}
                >
                  <SelectorBuscable
                    id={`${id}-producto`}
                    opciones={opcionesProducto}
                    valor={
                      partida.productoId === SIN_PRODUCTO ? undefined : partida.productoId
                    }
                    onChange={(valor) => elegirProducto(i, valor)}
                    marcador="Elegir del catálogo (opcional)"
                  />
                </CampoFormulario>
              </div>
              <div className="col-span-2 sm:col-span-7">
                <CampoFormulario
                  etiqueta="Descripción"
                  htmlFor={`${id}-descripcion`}
                  requerido
                  error={error?.descripcion?.message}
                >
                  <Input
                    id={`${id}-descripcion`}
                    value={partida.descripcion}
                    aria-invalid={error?.descripcion ? true : undefined}
                    onChange={(e) => cambiar(i, { descripcion: e.target.value })}
                  />
                </CampoFormulario>
              </div>
              <div className="sm:col-span-2">
                <CampoFormulario
                  etiqueta="Cantidad"
                  htmlFor={`${id}-cantidad`}
                  requerido
                  error={error?.cantidad?.message}
                >
                  <Input
                    id={`${id}-cantidad`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    className="text-right tabular-nums"
                    value={Number.isFinite(partida.cantidad) ? partida.cantidad : ""}
                    aria-invalid={error?.cantidad ? true : undefined}
                    onChange={(e) => cambiar(i, { cantidad: e.target.valueAsNumber })}
                  />
                </CampoFormulario>
              </div>
              <div className="sm:col-span-2">
                <CampoFormulario etiqueta="Unidad" htmlFor={`${id}-unidad`} requerido>
                  <Select
                    items={ETIQUETA_UNIDAD}
                    value={partida.unidad}
                    onValueChange={(valor) =>
                      valor && cambiar(i, { unidad: valor as Unidad })
                    }
                  >
                    <SelectTrigger id={`${id}-unidad`} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {UNIDADES.map((unidad) => (
                        <SelectItem key={unidad} value={unidad}>
                          {ETIQUETA_UNIDAD[unidad]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </CampoFormulario>
              </div>
              <div className="sm:col-span-3">
                <CampoFormulario
                  etiqueta="Precio unitario"
                  htmlFor={`${id}-precio`}
                  requerido
                  error={error?.precioUnitario?.message}
                >
                  <CampoMoneda
                    id={`${id}-precio`}
                    valor={
                      Number.isFinite(partida.precioUnitario)
                        ? partida.precioUnitario
                        : undefined
                    }
                    onChange={(valor) =>
                      cambiar(i, { precioUnitario: valor ?? Number.NaN })
                    }
                    aria-invalid={error?.precioUnitario ? true : undefined}
                  />
                </CampoFormulario>
              </div>
              <div className="sm:col-span-2">
                <CampoFormulario
                  etiqueta="Descuento %"
                  htmlFor={`${id}-descuento`}
                  error={error?.descuento?.message}
                >
                  <Input
                    id={`${id}-descuento`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    className="text-right tabular-nums"
                    value={Number.isFinite(partida.descuento) ? partida.descuento : ""}
                    aria-invalid={error?.descuento ? true : undefined}
                    onChange={(e) => cambiar(i, { descuento: e.target.valueAsNumber })}
                  />
                </CampoFormulario>
              </div>
              <div className="col-span-2 flex items-end justify-between gap-2 sm:col-span-3">
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-texto-secundario">
                    Importe
                  </span>
                  <MoneyAmount
                    valor={importePartida(partidaParaCalculo(partida))}
                    className="block h-8 leading-8 font-medium"
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Quitar la partida ${i + 1}`}
                  disabled={partidas.length === 1}
                  onClick={() => onChange(partidas.filter((_, j) => j !== i))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      {errorGeneral ? <p className="text-xs text-peligro">{errorGeneral}</p> : null}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <Button
          type="button"
          variant="outline"
          onClick={() => onChange([...partidas, { ...PARTIDA_VACIA }])}
        >
          <Plus aria-hidden />
          Agregar partida
        </Button>
        <dl className="grid min-w-64 grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 text-sm">
          <dt className="text-texto-secundario">Subtotal</dt>
          <dd className="text-right">
            <MoneyAmount valor={totales.subtotal} />
          </dd>
          <dt className="text-texto-secundario">Descuento</dt>
          <dd className="text-right">
            <MoneyAmount valor={totales.descuento} />
          </dd>
          <dt className="flex items-center gap-2 text-texto-secundario">
            <label htmlFor={`${idBase}-tasa`}>IVA</label>
            <Select
              items={ITEMS_TASA}
              value={String(tasaIva)}
              onValueChange={(valor) => valor !== null && onTasaIvaChange(Number(valor))}
            >
              <SelectTrigger id={`${idBase}-tasa`} size="sm" className="w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TASAS_IVA_DOCUMENTO.map((tasa) => (
                  <SelectItem key={tasa} value={String(tasa)}>
                    {formatPorcentaje(tasa, 0)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </dt>
          <dd className="text-right">
            <MoneyAmount valor={totales.iva} />
          </dd>
          <dt className="font-medium text-texto">Total</dt>
          <dd className="text-right text-base font-semibold">
            <MoneyAmount valor={totales.total} />
          </dd>
        </dl>
      </div>
    </div>
  );
}
