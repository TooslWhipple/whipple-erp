"use client";

import { useId } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Controller, type FieldArrayWithId, type UseFormReturn } from "react-hook-form";

import {
  CampoFormulario,
  MoneyAmount,
  MotivoDeshabilitado,
  SelectorBuscable,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ETIQUETA_UNIDAD, type Producto } from "@/modulos/catalogos";
import { redondearCentavos } from "@/nucleo/dinero";
import { formatMoneda } from "@/nucleo/formato";

import { numeroCapturado } from "../comun/numeros";
import { precioListaDeLinea } from "../dominio/cotizador";
import type { CotizadorFormulario, LineaFormulario } from "./esquemas";

const ID_MOTIVO = "cotizador-lineas-motivo";

/**
 * Editor de líneas del cotizador: producto del catálogo y cantidad, con el
 * precio de lista en pesos a la vista (el anterior si se recotizó). Las
 * líneas son un `useFieldArray` del formulario del cotizador; los valores
 * llegan ya observados para no volver a suscribirse.
 */
export function EditorLineas({
  form,
  campos,
  valores,
  onAgregar,
  onQuitar,
  productos,
  tipoCambio,
  motivoDeshabilitado,
}: {
  form: UseFormReturn<CotizadorFormulario>;
  campos: readonly FieldArrayWithId<CotizadorFormulario, "lineas">[];
  /** Los valores en vivo de las líneas, en el orden de `campos`. */
  valores: readonly LineaFormulario[];
  onAgregar: () => void;
  onQuitar: (indice: number) => void;
  /** Productos activos del catálogo. */
  productos: readonly Producto[];
  tipoCambio: number;
  motivoDeshabilitado?: string;
}) {
  const idBase = useId();
  const deshabilitado = motivoDeshabilitado !== undefined;
  const { errors } = form.formState;
  const porId = new Map(productos.map((p) => [p.id, p]));
  const opciones = productos.map((producto) => ({
    valor: producto.id,
    etiqueta: `${producto.clave} · ${producto.descripcion}`,
    descripcion: `${formatMoneda(producto.precioVenta, producto.moneda)} por ${ETIQUETA_UNIDAD[producto.unidad].toLowerCase()}`,
  }));
  const errorLineas = errors.lineas?.message ?? errors.lineas?.root?.message;

  return (
    <div className="flex flex-col gap-3">
      {campos.length === 0 ? (
        <p className="rounded-lg border border-dashed border-borde px-4 py-6 text-center text-sm text-texto-secundario">
          Sin productos todavía: agrega el primero del catálogo.
        </p>
      ) : (
        <ol className="flex flex-col divide-y divide-borde rounded-lg border border-borde">
          {campos.map((campo, i) => {
            const id = `${idBase}-linea-${i}`;
            const linea = valores[i];
            const producto = linea ? porId.get(linea.productoId) : undefined;
            const cantidad = numeroCapturado(linea?.cantidad ?? Number.NaN);
            const precio = producto
              ? precioListaDeLinea(
                  { producto, cantidad, precioLista: linea?.precioLista },
                  tipoCambio,
                )
              : undefined;
            const errorLinea = errors.lineas?.[i];
            return (
              <li key={campo.id} className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-12">
                <div className="col-span-2 sm:col-span-6">
                  <CampoFormulario
                    etiqueta={`Producto ${i + 1}`}
                    htmlFor={`${id}-producto`}
                    requerido
                    error={errorLinea?.productoId?.message}
                    ayuda={
                      linea?.precioLista !== undefined
                        ? "Con el precio de la cotización anterior."
                        : undefined
                    }
                  >
                    <Controller
                      control={form.control}
                      name={`lineas.${i}.productoId`}
                      // Un producto en dólares exige el tipo de cambio.
                      rules={{ deps: ["tipoCambio"] }}
                      render={({ field }) => (
                        <SelectorBuscable
                          id={`${id}-producto`}
                          opciones={opciones}
                          valor={field.value || undefined}
                          onChange={(productoId) => {
                            field.onChange(productoId);
                            form.setValue(`lineas.${i}.precioLista`, undefined, {
                              shouldDirty: true,
                            });
                          }}
                          marcador="Buscar en el catálogo"
                          disabled={deshabilitado}
                          aria-invalid={errorLinea?.productoId ? true : undefined}
                        />
                      )}
                    />
                  </CampoFormulario>
                </div>
                <div className="sm:col-span-2">
                  <CampoFormulario
                    etiqueta="Cantidad"
                    htmlFor={`${id}-cantidad`}
                    requerido
                    error={errorLinea?.cantidad?.message}
                  >
                    <Input
                      id={`${id}-cantidad`}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      className="text-right tabular-nums"
                      aria-invalid={errorLinea?.cantidad ? true : undefined}
                      disabled={deshabilitado}
                      {...form.register(`lineas.${i}.cantidad`, { valueAsNumber: true })}
                    />
                  </CampoFormulario>
                </div>
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <span className="text-xs font-medium text-texto-secundario">
                    Precio de lista
                  </span>
                  {precio === undefined ? (
                    <span className="h-8 leading-8 text-texto-terciario">—</span>
                  ) : (
                    <MoneyAmount valor={precio} className="block h-8 leading-8" />
                  )}
                </div>
                <div className="col-span-2 flex items-end justify-between gap-2 sm:col-span-2">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-texto-secundario">
                      Lista
                    </span>
                    {precio === undefined ? (
                      <span className="h-8 leading-8 text-texto-terciario">—</span>
                    ) : (
                      <MoneyAmount
                        valor={redondearCentavos(precio * cantidad)}
                        className="block h-8 leading-8 font-medium"
                      />
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar el producto ${i + 1}`}
                    disabled={deshabilitado}
                    onClick={() => onQuitar(i)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {errorLineas ? <p className="text-xs text-peligro">{errorLineas}</p> : null}
      <div className="flex flex-col items-start gap-1">
        <Button
          type="button"
          variant="outline"
          disabled={deshabilitado}
          aria-describedby={deshabilitado ? ID_MOTIVO : undefined}
          onClick={onAgregar}
        >
          <Plus aria-hidden />
          Agregar producto
        </Button>
        {motivoDeshabilitado ? (
          <MotivoDeshabilitado id={ID_MOTIVO} motivo={motivoDeshabilitado} />
        ) : null}
      </div>
    </div>
  );
}
