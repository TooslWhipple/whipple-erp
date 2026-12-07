"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import { AccionesFormulario, CampoFormulario, CampoMoneda } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMutacion } from "@/nucleo/datos/hooks";
import type { Usuario } from "@/nucleo/sesion/tipos";

import { fijarMeta } from "../datos/servicios";
import type { MetaVendedor } from "../dominio/tipos";
import { metaDe } from "./agregados";
import { esquemaMetas, type MetasFormulario } from "./esquemas";

function valoresDelAnio(
  anio: number,
  metas: readonly MetaVendedor[],
  vendedores: readonly Usuario[],
): MetasFormulario {
  return {
    anio,
    metas: vendedores.map((vendedor) => ({
      vendedorId: vendedor.id,
      metaMensual: metaDe(metas, vendedor.id, anio) ?? Number.NaN,
    })),
  };
}

/** Meta mensual de cada vendedor por año; solo con `ventas.vendedores.editar-metas`. */
export function DialogoMetas({
  abierto,
  onAbiertoChange,
  metas,
  vendedores,
  anioActual,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  metas: readonly MetaVendedor[];
  /** Vendedores activos a los que se fija meta. */
  vendedores: readonly Usuario[];
  anioActual: number;
}) {
  const form = useForm<MetasFormulario>({
    resolver: zodResolver(esquemaMetas),
    defaultValues: valoresDelAnio(anioActual, metas, vendedores),
  });
  const { errors } = form.formState;
  const anio = useWatch({ control: form.control, name: "anio" });

  useEffect(() => {
    if (abierto) {
      form.reset(valoresDelAnio(anioActual, metas, vendedores));
    }
  }, [abierto, anioActual, metas, vendedores, form]);

  const guardar = useMutacion({
    ejecutar: async (valores: MetasFormulario) => {
      for (const fila of valores.metas) {
        if (metaDe(metas, fila.vendedorId, valores.anio) !== fila.metaMensual) {
          await fijarMeta({ ...fila, anio: valores.anio });
        }
      }
      return valores.anio;
    },
    exito: (guardado) => `Metas de ${guardado} guardadas.`,
  });

  async function enviar(valores: MetasFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  const anios = [anioActual - 1, anioActual, anioActual + 1];

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Metas de vendedores</DialogTitle>
          <DialogDescription>
            Meta mensual de venta con IVA de cada vendedor. La meta del equipo es la suma.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario etiqueta="Año" htmlFor="metas-anio" requerido>
            <Select
              items={Object.fromEntries(anios.map((a) => [String(a), String(a)]))}
              value={String(anio)}
              onValueChange={(valor) =>
                valor && form.reset(valoresDelAnio(Number(valor), metas, vendedores))
              }
            >
              <SelectTrigger id="metas-anio" className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {anios.map((a) => (
                  <SelectItem key={a} value={String(a)}>
                    {a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CampoFormulario>
          <div className="grid gap-3 sm:grid-cols-2">
            {vendedores.map((vendedor, i) => (
              <CampoFormulario
                key={vendedor.id}
                etiqueta={vendedor.nombre}
                htmlFor={`meta-${vendedor.id}`}
                requerido
                error={errors.metas?.[i]?.metaMensual?.message}
              >
                <Controller
                  control={form.control}
                  name={`metas.${i}.metaMensual`}
                  render={({ field }) => (
                    <CampoMoneda
                      id={`meta-${vendedor.id}`}
                      valor={Number.isFinite(field.value) ? field.value : undefined}
                      onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                      aria-invalid={errors.metas?.[i]?.metaMensual ? true : undefined}
                    />
                  )}
                />
              </CampoFormulario>
            ))}
          </div>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
            textoGuardar="Guardar metas"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
