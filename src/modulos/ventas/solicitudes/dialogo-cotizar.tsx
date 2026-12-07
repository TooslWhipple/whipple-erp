"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  MoneyAmount,
  SegmentedControl,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import type { Moneda } from "@/nucleo/tipos";

import { numeroCapturado } from "../comun/numeros";
import { cotizarSolicitud } from "../datos/servicios";
import { totalesDeCotizacionSolicitud } from "../dominio/solicitudes";
import type { CotizacionSolicitud, SolicitudCotizacion } from "../dominio/tipos";
import {
  cotizarVacio,
  entradaDeCotizar,
  esquemaCotizar,
  type CotizarFormulario,
} from "./esquemas";
import { LineaCotizacion } from "./linea-cotizacion";

/**
 * Cotiza una solicitud (decisión 13): moneda, tipo de cambio (solo en USD),
 * margen e IVA en porcentaje, y una línea por partida con cálculo en vivo.
 */
export function DialogoCotizar({
  abierto,
  onAbiertoChange,
  solicitud,
  nombreCliente,
  historial,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  solicitud: SolicitudCotizacion;
  nombreCliente: string | undefined;
  /** Cotizaciones anteriores, para reutilizar líneas. */
  historial: readonly CotizacionSolicitud[];
}) {
  const form = useForm<CotizarFormulario>({
    resolver: zodResolver(esquemaCotizar),
    defaultValues: cotizarVacio(solicitud.partidas),
  });
  const { errors } = form.formState;
  const [moneda, tipoCambio, margenPorcentaje, ivaPorcentaje, lineas] = useWatch({
    control: form.control,
    name: ["moneda", "tipoCambio", "margenPorcentaje", "ivaPorcentaje", "lineas"],
  });

  useEffect(() => {
    if (abierto) {
      form.reset(cotizarVacio(solicitud.partidas));
    }
  }, [abierto, solicitud, form]);

  const cotizar = useMutacion({
    ejecutar: (valores: CotizarFormulario) =>
      cotizarSolicitud(entradaDeCotizar(solicitud.id, valores)),
    exito: `Solicitud ${solicitud.folio} cotizada.`,
  });

  async function enviar(valores: CotizarFormulario) {
    const resultado = await cotizar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  // Saneados una sola vez: el total y cada línea calculan con los mismos valores.
  // Un margen de 100% o más no da precio; mientras se corrige, se calcula sin margen.
  const cambio = numeroCapturado(tipoCambio);
  const margenCapturado = numeroCapturado(margenPorcentaje) / 100;
  const margen = margenCapturado < 1 ? margenCapturado : 0;
  const tasaIva = numeroCapturado(ivaPorcentaje) / 100;
  const totales = totalesDeCotizacionSolicitud({
    moneda,
    tipoCambio: cambio,
    margen,
    tasaIva,
    lineas: lineas.map((linea, i) => ({
      ...linea,
      cantidad: solicitud.partidas[i]?.cantidad ?? 0,
      costoUnitario: numeroCapturado(linea.costoUnitario),
      impuestoImportacion: numeroCapturado(linea.impuestoImportacion),
      impuestoProducto: numeroCapturado(linea.impuestoProducto),
      costoEnvio: numeroCapturado(linea.costoEnvio),
    })),
  });

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !cotizar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>Cotizar {solicitud.folio}</DialogTitle>
          <DialogDescription>
            {nombreCliente ?? "Cliente"} · el envío no entra al precio, solo resta de la
            ganancia.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="flex flex-col gap-4"
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="col-span-2 sm:col-span-4">
              <Controller
                control={form.control}
                name="moneda"
                render={({ field }) => (
                  <SegmentedControl<Moneda>
                    etiqueta="Moneda de los costos"
                    valor={field.value}
                    onChange={field.onChange}
                    opciones={[
                      { valor: "MXN", etiqueta: "Pesos (MXN)" },
                      { valor: "USD", etiqueta: "Dólares (USD)" },
                    ]}
                  />
                )}
              />
            </div>
            {moneda === "USD" ? (
              <CampoFormulario
                etiqueta="Tipo de cambio"
                htmlFor="cotizar-tipo-cambio"
                requerido
                error={errors.tipoCambio?.message}
                ayuda="Pesos por dólar, capturado a mano."
              >
                <Input
                  id="cotizar-tipo-cambio"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min={0}
                  className="text-right tabular-nums"
                  aria-invalid={errors.tipoCambio ? true : undefined}
                  {...form.register("tipoCambio", { valueAsNumber: true })}
                />
              </CampoFormulario>
            ) : null}
            <CampoFormulario
              etiqueta="Margen %"
              htmlFor="cotizar-margen"
              requerido
              error={errors.margenPorcentaje?.message}
            >
              <Input
                id="cotizar-margen"
                type="number"
                inputMode="decimal"
                min={0}
                max={99}
                className="text-right tabular-nums"
                aria-invalid={errors.margenPorcentaje ? true : undefined}
                {...form.register("margenPorcentaje", { valueAsNumber: true })}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="IVA %"
              htmlFor="cotizar-iva"
              requerido
              error={errors.ivaPorcentaje?.message}
            >
              <Input
                id="cotizar-iva"
                type="number"
                inputMode="decimal"
                min={0}
                max={99}
                className="text-right tabular-nums"
                aria-invalid={errors.ivaPorcentaje ? true : undefined}
                {...form.register("ivaPorcentaje", { valueAsNumber: true })}
              />
            </CampoFormulario>
          </div>

          <div className="flex flex-col gap-3">
            {solicitud.partidas.map((partida, i) => (
              <LineaCotizacion
                key={partida.numero}
                form={form}
                indice={i}
                partida={partida}
                historial={historial}
                moneda={moneda}
                tipoCambio={cambio}
                margen={margen}
                tasaIva={tasaIva}
              />
            ))}
          </div>

          <dl className="ml-auto grid min-w-64 grid-cols-[1fr_auto] gap-x-8 gap-y-1 text-sm">
            <dt className="text-texto-secundario">Subtotal MXN</dt>
            <dd className="text-right">
              <MoneyAmount valor={totales.subtotal} />
            </dd>
            <dt className="text-texto-secundario">IVA MXN</dt>
            <dd className="text-right">
              <MoneyAmount valor={totales.iva} />
            </dd>
            <dt className="font-medium text-texto">Total MXN</dt>
            <dd className="text-right font-semibold">
              <MoneyAmount valor={totales.total} />
            </dd>
            <dt className="text-texto-secundario">Ganancia MXN</dt>
            <dd className="text-right">
              <MoneyAmount valor={totales.ganancia} />
            </dd>
          </dl>

          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={cotizar.pendiente}
            textoGuardar="Guardar cotización"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
