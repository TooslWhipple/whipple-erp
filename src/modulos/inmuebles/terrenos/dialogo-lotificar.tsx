"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Controller,
  useForm,
  useWatch,
  type UseFormRegisterReturn,
} from "react-hook-form";

import { AccionesFormulario, CampoFormulario, CampoMoneda } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";

import { lotificar } from "./datos/servicios";
import { ETIQUETA_USO, USOS_LOTE, lotesReemplazados } from "./dominio/lotes";
import type { Desarrollo, Lote } from "./dominio/tipos";
import {
  esquemaLotificacion,
  lotificacionVacia,
  type LotificacionFormulario,
} from "./esquemas";

const ITEMS_USO: Record<string, string> = { ...ETIQUETA_USO };

function CampoEntero({
  id,
  etiqueta,
  error,
  registro,
  ayuda,
}: {
  id: string;
  etiqueta: string;
  error?: string;
  registro: UseFormRegisterReturn;
  ayuda?: string;
}) {
  return (
    <CampoFormulario
      etiqueta={etiqueta}
      htmlFor={id}
      requerido
      error={error}
      ayuda={ayuda}
    >
      <Input id={id} type="number" inputMode="numeric" min={1} {...registro} />
    </CampoFormulario>
  );
}

/**
 * Lotificar un desarrollo (decisión 16): manzana inicial, manzanas y lotes por
 * manzana (hasta 20 por 20), superficie, uso y precio base. Reemplaza solo
 * manzanas sin lotes apartados, vendidos ni escriturados.
 */
export function DialogoLotificar({
  desarrollo,
  lotesDelDesarrollo,
  abierto,
  onAbiertoChange,
}: {
  desarrollo: Desarrollo;
  lotesDelDesarrollo: readonly Lote[];
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  const form = useForm<LotificacionFormulario>({
    resolver: zodResolver(esquemaLotificacion),
    defaultValues: lotificacionVacia(lotesDelDesarrollo),
  });
  const { errors } = form.formState;
  const valores = useWatch({ control: form.control });

  useEffect(() => {
    if (abierto) form.reset(lotificacionVacia(lotesDelDesarrollo));
  }, [abierto, form, lotesDelDesarrollo]);

  const guardar = useMutacion({
    ejecutar: (datos: LotificacionFormulario) => lotificar(desarrollo.id, datos),
    exito: (creados) => `Se crearon ${formatNumero(creados.length)} lotes.`,
  });

  const validos = esquemaLotificacion.safeParse(valores);
  const nuevos = validos.success
    ? validos.data.manzanas * validos.data.lotesPorManzana
    : 0;
  const reemplazados = validos.success
    ? lotesReemplazados(validos.data, lotesDelDesarrollo).length
    : 0;

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Lotificar {desarrollo.nombre}</DialogTitle>
          <DialogDescription>
            Crea los lotes disponibles de las manzanas indicadas. Las manzanas que ya
            tienen lotes se reemplazan solo si ninguno está apartado, vendido o
            escriturado.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4 sm:grid-cols-3"
          onSubmit={form.handleSubmit(async (datos) => {
            const resultado = await guardar.ejecutar(datos);
            if (resultado.ok) onAbiertoChange(false);
          })}
        >
          <CampoEntero
            id="lotificar-inicial"
            etiqueta="Manzana inicial"
            error={errors.manzanaInicial?.message}
            registro={form.register("manzanaInicial", { valueAsNumber: true })}
          />
          <CampoEntero
            id="lotificar-manzanas"
            etiqueta="Manzanas"
            error={errors.manzanas?.message}
            ayuda="Hasta 20."
            registro={form.register("manzanas", { valueAsNumber: true })}
          />
          <CampoEntero
            id="lotificar-lotes"
            etiqueta="Lotes por manzana"
            error={errors.lotesPorManzana?.message}
            ayuda="Hasta 20."
            registro={form.register("lotesPorManzana", { valueAsNumber: true })}
          />
          <CampoFormulario
            etiqueta="Superficie (m²)"
            htmlFor="lotificar-superficie"
            requerido
            error={errors.superficieM2?.message}
          >
            <Input
              id="lotificar-superficie"
              type="number"
              inputMode="decimal"
              min={1}
              step="any"
              {...form.register("superficieM2", { valueAsNumber: true })}
            />
          </CampoFormulario>
          <CampoFormulario etiqueta="Uso" htmlFor="lotificar-uso" requerido>
            <Controller
              control={form.control}
              name="uso"
              render={({ field }) => (
                <Select
                  items={ITEMS_USO}
                  value={field.value}
                  onValueChange={(valor) => {
                    const uso = USOS_LOTE.find((u) => u === valor);
                    if (uso) field.onChange(uso);
                  }}
                >
                  <SelectTrigger id="lotificar-uso" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {USOS_LOTE.map((uso) => (
                      <SelectItem key={uso} value={uso}>
                        {ETIQUETA_USO[uso]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Precio base"
            htmlFor="lotificar-precio"
            requerido
            error={errors.precio?.message}
          >
            <Controller
              control={form.control}
              name="precio"
              render={({ field }) => (
                <CampoMoneda
                  id="lotificar-precio"
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                />
              )}
            />
          </CampoFormulario>
          <p className="text-texto-secundario sm:col-span-3">
            Creará {formatNumero(nuevos)} lotes
            {reemplazados > 0 ? ` y reemplazará ${formatNumero(reemplazados)}` : ""}.
          </p>
          <div className="sm:col-span-3">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar="Lotificar"
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
