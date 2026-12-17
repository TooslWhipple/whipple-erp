"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  ListaDesplegable,
} from "@/components/shared";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import type { Sucursal } from "@/nucleo/sesion/tipos";

import { guardarPromocion } from "../datos/servicios-promociones";
import {
  DESCUENTO_MAXIMO_PROMOCION,
  ETIQUETA_ORIGEN_DE_PROMOCION,
  ETIQUETA_TIPO_DE_PROMOCION,
  ORIGENES_DE_PROMOCION,
  TIPOS_DE_PROMOCION,
  type Promocion,
} from "../dominio/promociones";
import { DEPARTAMENTOS } from "./agregados";
import {
  entradaDePromocion,
  esquemaPromocion,
  formularioDePromocion,
  promocionVacia,
  type PromocionFormulario,
} from "./esquemas";

/** Alta o edición de una promoción; los errores de la regla salen en su campo. */
export function DialogoPromocion({
  abierto,
  onAbiertoChange,
  promocion,
  sucursales,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  /** Si viene, se edita. */
  promocion?: Promocion;
  sucursales: readonly Sucursal[];
}) {
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>
            {promocion ? `Editar «${promocion.nombre}»` : "Nueva promoción"}
          </DialogTitle>
          <DialogDescription>
            Sin departamentos ni sucursales elegidos, la promoción aplica en todos y
            todas.
          </DialogDescription>
        </DialogHeader>
        <FormularioPromocion
          promocion={promocion}
          sucursales={sucursales}
          onListo={() => onAbiertoChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

/** Nace con cada apertura del diálogo: su estado empieza en la promoción o vacío. */
function FormularioPromocion({
  promocion,
  sucursales,
  onListo,
}: {
  promocion?: Promocion;
  sucursales: readonly Sucursal[];
  onListo: () => void;
}) {
  const form = useForm<PromocionFormulario>({
    resolver: zodResolver(esquemaPromocion),
    defaultValues: promocion ? formularioDePromocion(promocion) : promocionVacia(hoy()),
  });
  const { errors } = form.formState;
  const guardar = useMutacion({
    ejecutar: (formulario: PromocionFormulario) =>
      guardarPromocion(entradaDePromocion(formulario), promocion?.id),
    exito: (guardada) => `Promoción «${guardada.nombre}» guardada.`,
  });

  async function enviar(valores: PromocionFormulario) {
    if ((await guardar.ejecutar(valores)).ok) onListo();
  }

  return (
    <form noValidate className="grid gap-4" onSubmit={form.handleSubmit(enviar)}>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoFormulario
          etiqueta="Nombre"
          htmlFor="promocion-nombre"
          requerido
          error={errors.nombre?.message}
        >
          <Input
            id="promocion-nombre"
            aria-invalid={errors.nombre ? true : undefined}
            {...form.register("nombre")}
          />
        </CampoFormulario>
        <CampoFormulario
          etiqueta="Descuento %"
          htmlFor="promocion-descuento"
          requerido
          error={errors.descuento?.message}
          ayuda={`De 0 a ${DESCUENTO_MAXIMO_PROMOCION}%; 0 en una promoción de plazos.`}
        >
          <Input
            id="promocion-descuento"
            type="number"
            inputMode="decimal"
            min={0}
            max={DESCUENTO_MAXIMO_PROMOCION}
            step={0.01}
            className="text-right tabular-nums"
            aria-invalid={errors.descuento ? true : undefined}
            {...form.register("descuento", { valueAsNumber: true })}
          />
        </CampoFormulario>
        <Controller
          control={form.control}
          name="tipo"
          render={({ field }) => (
            <ListaDesplegable
              id="promocion-tipo"
              etiqueta="Tipo de venta"
              opciones={TIPOS_DE_PROMOCION.map((t) => ({
                valor: t,
                etiqueta: ETIQUETA_TIPO_DE_PROMOCION[t],
              }))}
              valor={field.value}
              onChange={field.onChange}
            />
          )}
        />
        <Controller
          control={form.control}
          name="origen"
          render={({ field }) => (
            <ListaDesplegable
              id="promocion-origen"
              etiqueta="Origen"
              opciones={ORIGENES_DE_PROMOCION.map((o) => ({
                valor: o,
                etiqueta: ETIQUETA_ORIGEN_DE_PROMOCION[o],
              }))}
              valor={field.value}
              onChange={field.onChange}
            />
          )}
        />
        <CampoFormulario
          etiqueta="Inicio"
          htmlFor="promocion-inicio"
          requerido
          error={errors.inicio?.message}
        >
          <Input
            id="promocion-inicio"
            type="date"
            aria-invalid={errors.inicio ? true : undefined}
            {...form.register("inicio", { deps: ["fin"] })}
          />
        </CampoFormulario>
        <CampoFormulario
          etiqueta="Fin"
          htmlFor="promocion-fin"
          error={errors.fin?.message}
          ayuda="Vacío: sin fecha fin."
        >
          <Input
            id="promocion-fin"
            type="date"
            aria-invalid={errors.fin ? true : undefined}
            {...form.register("fin")}
          />
        </CampoFormulario>
      </div>
      <Controller
        control={form.control}
        name="departamentos"
        render={({ field }) => (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-xs font-medium text-texto-secundario">
              Departamentos
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {DEPARTAMENTOS.map((departamento, i) => (
                <label
                  key={departamento}
                  htmlFor={`promocion-departamento-${i}`}
                  className="flex items-center gap-2 text-sm"
                >
                  <Checkbox
                    id={`promocion-departamento-${i}`}
                    checked={field.value.includes(departamento)}
                    onCheckedChange={(incluir) =>
                      field.onChange(alternar(field.value, departamento, incluir))
                    }
                  />
                  {departamento}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      />
      <Controller
        control={form.control}
        name="sucursales"
        render={({ field }) => (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-xs font-medium text-texto-secundario">
              Sucursales
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {sucursales.map((sucursal) => (
                <label
                  key={sucursal.id}
                  htmlFor={`promocion-sucursal-${sucursal.id}`}
                  className="flex items-center gap-2 text-sm"
                >
                  <Checkbox
                    id={`promocion-sucursal-${sucursal.id}`}
                    checked={field.value.includes(sucursal.id)}
                    onCheckedChange={(incluir) =>
                      field.onChange(alternar(field.value, sucursal.id, incluir))
                    }
                  />
                  {sucursal.nombre}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      />
      <AccionesFormulario onCancelar={onListo} pendiente={guardar.pendiente} />
    </form>
  );
}

/** La lista con `valor` agregado o quitado. */
function alternar(lista: readonly string[], valor: string, incluir: boolean): string[] {
  return incluir ? [...lista, valor] : lista.filter((v) => v !== valor);
}
