"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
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
import type { Usuario } from "@/nucleo/sesion/tipos";

import type { EsquemaDeComisiones } from "../dominio/tipos";
import { guardarEsquemaDeComisiones } from "../datos/servicios-comisiones";

const MENSAJE_PORCENTAJE = "Va de 0 a 100%.";

const campoPorcentaje = z
  .number({ error: "Escribe el porcentaje; puede ser 0." })
  .min(0, MENSAJE_PORCENTAJE)
  .max(100, MENSAJE_PORCENTAJE);

const esquemaFormulario = z
  .object({
    asesorPct: campoPorcentaje,
    bonoSinExcepcionPct: campoPorcentaje,
    mandoMedioPct: campoPorcentaje,
    mandosMedios: z.array(z.string()),
  })
  .superRefine((valores, contexto) => {
    if (valores.asesorPct + valores.bonoSinExcepcionPct + valores.mandoMedioPct <= 0) {
      contexto.addIssue({
        code: "custom",
        path: ["asesorPct"],
        message: "Captura al menos un porcentaje mayor que cero.",
      });
    }
  });

type EsquemaFormulario = z.infer<typeof esquemaFormulario>;

type Porcentaje = "asesorPct" | "bonoSinExcepcionPct" | "mandoMedioPct";

const CAMPOS: readonly { nombre: Porcentaje; etiqueta: string; ayuda: string }[] = [
  { nombre: "asesorPct", etiqueta: "Asesor", ayuda: "Para quien cerró el contrato." },
  {
    nombre: "bonoSinExcepcionPct",
    etiqueta: "Bono sin excepción",
    ayuda: "Si la renta no necesitó una excepción de precio autorizada.",
  },
  {
    nombre: "mandoMedioPct",
    etiqueta: "Mando medio",
    ayuda: "Para cada mando medio que no sea el vendedor.",
  },
];

function formularioDe(esquema: EsquemaFormulario): EsquemaFormulario {
  return {
    asesorPct: esquema.asesorPct,
    bonoSinExcepcionPct: esquema.bonoSinExcepcionPct,
    mandoMedioPct: esquema.mandoMedioPct,
    mandosMedios: [...esquema.mandosMedios],
  };
}

/**
 * El esquema de comisiones de la sucursal activa (decisión 13): asesor, bono
 * sin excepción, mando medio y quiénes son mandos medios. Los cambios solo
 * aplican a las firmas que vengan: las comisiones generadas son una foto fija.
 */
export function DialogoEsquema({
  abierto,
  onAbiertoChange,
  esquema,
  usuarios,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  esquema: Pick<
    EsquemaDeComisiones,
    "asesorPct" | "bonoSinExcepcionPct" | "mandoMedioPct" | "mandosMedios"
  >;
  /** Quienes pueden ser mando medio. */
  usuarios: readonly Usuario[];
}) {
  const form = useForm<EsquemaFormulario>({
    resolver: zodResolver(esquemaFormulario),
    defaultValues: formularioDe(esquema),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset(formularioDe(esquema));
  }, [abierto, form, esquema]);

  const guardar = useMutacion({
    ejecutar: (valores: EsquemaFormulario) => guardarEsquemaDeComisiones(valores),
    exito: "Esquema de comisiones guardado. Aplica a las firmas que vengan.",
  });

  async function enviar(valores: EsquemaFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Esquema de comisiones</DialogTitle>
          <DialogDescription>
            Los cambios solo aplican a los contratos que se firmen después; las comisiones
            ya generadas no se recalculan.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {CAMPOS.map((campo) => (
              <CampoFormulario
                key={campo.nombre}
                etiqueta={`${campo.etiqueta} (%)`}
                htmlFor={`esquema-${campo.nombre}`}
                requerido
                error={errors[campo.nombre]?.message}
                ayuda={campo.ayuda}
              >
                <Input
                  id={`esquema-${campo.nombre}`}
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min={0}
                  max={100}
                  aria-invalid={errors[campo.nombre] ? true : undefined}
                  {...form.register(campo.nombre, {
                    valueAsNumber: true,
                    deps: CAMPOS.map((otro) => otro.nombre).filter(
                      (n) => n !== campo.nombre,
                    ),
                  })}
                />
              </CampoFormulario>
            ))}
          </div>
          <Controller
            control={form.control}
            name="mandosMedios"
            render={({ field }) => (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1.5 text-xs font-medium text-texto">
                  Mandos medios
                </legend>
                {usuarios.map((usuario) => (
                  <label
                    key={usuario.id}
                    className="flex cursor-pointer items-center gap-2 text-sm text-texto"
                  >
                    <Checkbox
                      checked={field.value.includes(usuario.id)}
                      onCheckedChange={(marcado) =>
                        field.onChange(
                          marcado === true
                            ? [...field.value, usuario.id]
                            : field.value.filter((id) => id !== usuario.id),
                        )
                      }
                    />
                    {usuario.nombre}
                    <span className="text-xs text-texto-secundario">{usuario.cargo}</span>
                  </label>
                ))}
              </fieldset>
            )}
          />
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
