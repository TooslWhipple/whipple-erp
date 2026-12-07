"use client";

import { History } from "lucide-react";
import { Controller, useWatch, type UseFormReturn } from "react-hook-form";

import {
  CampoFormulario,
  CampoMoneda,
  MoneyAmount,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import type { Moneda } from "@/nucleo/tipos";

import { numeroCapturado } from "../comun/numeros";
import {
  calcularLinea,
  camposReutilizables,
  ultimaLineaDeModelo,
} from "../dominio/solicitudes";
import type { CotizacionSolicitud, PartidaSolicitud } from "../dominio/tipos";
import type { CotizarFormulario } from "./esquemas";

type CampoImporte =
  "costoUnitario" | "impuestoImportacion" | "impuestoProducto" | "costoEnvio";

const IMPORTES: readonly { campo: CampoImporte; etiqueta: string }[] = [
  { campo: "costoUnitario", etiqueta: "Costo unitario" },
  { campo: "impuestoImportacion", etiqueta: "Imp. de importación" },
  { campo: "impuestoProducto", etiqueta: "Imp. de producto" },
  { campo: "costoEnvio", etiqueta: "Costo de envío" },
];

/**
 * Una línea por partida de la solicitud: proveedor, modelo y costos, con
 * precio, subtotal, IVA, total y ganancia en vivo. Si el modelo ya se cotizó,
 * ofrece reutilizar la última línea de ese modelo (decisión 16).
 */
export function LineaCotizacion({
  form,
  indice,
  partida,
  historial,
  moneda,
  tipoCambio,
  margen,
  tasaIva,
}: {
  form: UseFormReturn<CotizarFormulario>;
  indice: number;
  partida: PartidaSolicitud;
  /** Cotizaciones anteriores, para reutilizar líneas. */
  historial: readonly CotizacionSolicitud[];
  moneda: Moneda;
  /** Ya saneado por `DialogoCotizar`. */
  tipoCambio: number;
  /** Fracción, ya saneada por `DialogoCotizar`. */
  margen: number;
  /** Fracción, ya saneada por `DialogoCotizar`. */
  tasaIva: number;
}) {
  const linea = useWatch({ control: form.control, name: `lineas.${indice}` });
  const errores = form.formState.errors.lineas?.[indice];
  const id = `linea-${partida.numero}`;
  const calculo = calcularLinea(
    {
      cantidad: partida.cantidad,
      costoUnitario: numeroCapturado(linea.costoUnitario),
      impuestoImportacion: numeroCapturado(linea.impuestoImportacion),
      impuestoProducto: numeroCapturado(linea.impuestoProducto),
      costoEnvio: numeroCapturado(linea.costoEnvio),
    },
    moneda,
    tipoCambio,
    margen,
    tasaIva,
  );
  const anterior = ultimaLineaDeModelo(historial, linea.modelo);
  const fechaAnterior = anterior
    ? historial.find((c) => c.lineas.includes(anterior))?.fecha
    : undefined;
  const yaReutilizada =
    anterior !== undefined &&
    anterior.costoUnitario === linea.costoUnitario &&
    anterior.proveedor === linea.proveedor &&
    anterior.marca === linea.marca;

  function reutilizar() {
    if (!anterior) {
      return;
    }
    form.setValue(
      `lineas.${indice}`,
      { ...linea, ...camposReutilizables(anterior) },
      { shouldValidate: form.formState.isSubmitted },
    );
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-borde p-3">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium text-texto">
          {partida.numero}. {partida.descripcion}
        </h3>
        <span className="flex items-center gap-2 text-xs text-texto-secundario tabular-nums">
          {formatNumero(partida.cantidad)} {ETIQUETA_UNIDAD[partida.unidad].toLowerCase()}
          {partida.urgente ? <StatusChip tono="ambar" etiqueta="Urgente" /> : null}
        </span>
      </header>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CampoFormulario
          etiqueta="Modelo"
          htmlFor={`${id}-modelo`}
          requerido
          error={errores?.modelo?.message}
        >
          <Input
            id={`${id}-modelo`}
            autoComplete="off"
            aria-invalid={errores?.modelo ? true : undefined}
            {...form.register(`lineas.${indice}.modelo`)}
          />
        </CampoFormulario>
        <CampoFormulario
          etiqueta="Marca"
          htmlFor={`${id}-marca`}
          error={errores?.marca?.message}
        >
          <Input id={`${id}-marca`} {...form.register(`lineas.${indice}.marca`)} />
        </CampoFormulario>
        <CampoFormulario
          etiqueta="Proveedor"
          htmlFor={`${id}-proveedor`}
          error={errores?.proveedor?.message}
        >
          <Input
            id={`${id}-proveedor`}
            {...form.register(`lineas.${indice}.proveedor`)}
          />
        </CampoFormulario>
        <CampoFormulario
          etiqueta="Tiempo de entrega"
          htmlFor={`${id}-entrega`}
          error={errores?.tiempoEntrega?.message}
        >
          <Input
            id={`${id}-entrega`}
            {...form.register(`lineas.${indice}.tiempoEntrega`)}
          />
        </CampoFormulario>
        {IMPORTES.map(({ campo, etiqueta }) => (
          <CampoFormulario
            key={campo}
            etiqueta={etiqueta}
            htmlFor={`${id}-${campo}`}
            requerido={campo === "costoUnitario"}
            error={errores?.[campo]?.message}
          >
            <Controller
              control={form.control}
              name={`lineas.${indice}.${campo}`}
              render={({ field }) => (
                <CampoMoneda
                  id={`${id}-${campo}`}
                  moneda={moneda}
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  aria-invalid={errores?.[campo] ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
        ))}
      </div>
      {anterior && !yaReutilizada ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-superficie-hundida px-3 py-2 text-sm">
          <span className="text-texto-secundario">
            Ya cotizaste {anterior.modelo}
            {fechaAnterior ? ` el ${formatFecha(fechaAnterior)}` : ""}: {anterior.marca},{" "}
            {anterior.proveedor}.
          </span>
          <Button type="button" variant="outline" size="sm" onClick={reutilizar}>
            <History aria-hidden />
            Reutilizar última línea
          </Button>
        </div>
      ) : null}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-5">
        <div>
          <dt className="text-xs text-texto-secundario">Precio unitario</dt>
          <dd>
            <MoneyAmount valor={calculo.precioUnitario} moneda={moneda} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-texto-secundario">Subtotal MXN</dt>
          <dd>
            <MoneyAmount valor={calculo.subtotal} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-texto-secundario">IVA MXN</dt>
          <dd>
            <MoneyAmount valor={calculo.iva} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-texto-secundario">Total MXN</dt>
          <dd>
            <MoneyAmount valor={calculo.total} className="font-medium" />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-texto-secundario">Ganancia MXN</dt>
          <dd>
            <MoneyAmount
              valor={calculo.ganancia}
              className={calculo.ganancia < 0 ? "text-peligro" : undefined}
            />
          </dd>
        </div>
      </dl>
    </section>
  );
}
