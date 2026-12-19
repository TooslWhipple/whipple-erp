"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useMutacion } from "@/nucleo/datos/hooks";

import { guardarCurso } from "../datos/servicios";
import type { Curso } from "../dominio/tipos";
import { ROTULO_CERTIFICACION } from "../dominio/vigencias";
import {
  datosDeCurso,
  esquemaCurso,
  formularioDeCurso,
  type CursoFormulario,
} from "./esquemas";

/**
 * Alta y edición de un curso (paso 11 del sub-plan 16b): con vigencia en
 * meses es una certificación; sin ella, no vence. Los cursos son de la
 * empresa: no dependen de la sucursal. Quien lo usa lo monta al abrirlo.
 */
export function DialogoCurso({
  curso,
  onCerrar,
}: {
  curso: Curso | undefined;
  onCerrar: () => void;
}) {
  const form = useForm<CursoFormulario>({
    resolver: zodResolver(esquemaCurso),
    defaultValues: formularioDeCurso(curso),
  });
  const { errors } = form.formState;

  const guardar = useMutacion({
    ejecutar: (valores: CursoFormulario) =>
      guardarCurso(datosDeCurso(valores), curso?.id),
    exito: (guardado) =>
      curso
        ? `Se guardó el curso «${guardado.nombre}».`
        : `Se dio de alta «${guardado.nombre}».`,
  });

  async function enviar(valores: CursoFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) onCerrar();
  }

  return (
    <Dialog
      open
      onOpenChange={(abierto) => {
        if (!abierto) onCerrar();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{curso ? `Editar ${curso.nombre}` : "Nuevo curso"}</DialogTitle>
          <DialogDescription>
            Con vigencia en meses el curso es una {ROTULO_CERTIFICACION.toLowerCase()} y
            avisa antes de vencer. Los obligatorios cuentan para todo empleado activo.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
            <CampoFormulario
              etiqueta="Clave"
              htmlFor="curso-clave"
              requerido
              error={errors.clave?.message}
            >
              <Input
                id="curso-clave"
                autoComplete="off"
                aria-invalid={errors.clave ? true : undefined}
                {...form.register("clave")}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Nombre"
              htmlFor="curso-nombre"
              requerido
              error={errors.nombre?.message}
            >
              <Input
                id="curso-nombre"
                autoComplete="off"
                aria-invalid={errors.nombre ? true : undefined}
                {...form.register("nombre")}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Vigencia en meses"
            htmlFor="curso-vigencia"
            error={errors.vigenciaMeses?.message}
            ayuda="Vacía si el curso no vence."
          >
            <Controller
              control={form.control}
              name="vigenciaMeses"
              render={({ field }) => (
                <Input
                  id="curso-vigencia"
                  type="number"
                  inputMode="numeric"
                  step={1}
                  min={1}
                  aria-invalid={errors.vigenciaMeses ? true : undefined}
                  value={field.value}
                  onChange={(e) =>
                    field.onChange(e.target.value === "" ? "" : Number(e.target.value))
                  }
                  onBlur={field.onBlur}
                />
              )}
            />
          </CampoFormulario>
          <div className="flex flex-col gap-2">
            <Controller
              control={form.control}
              name="obligatorio"
              render={({ field }) => (
                <label className="flex items-center gap-2 text-sm text-texto">
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                  Obligatorio para todo empleado activo
                </label>
              )}
            />
            <Controller
              control={form.control}
              name="activo"
              render={({ field }) => (
                <label className="flex items-center gap-2 text-sm text-texto">
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                  Activo: se puede programar y cuenta en la cobertura
                </label>
              )}
            />
          </div>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={guardar.pendiente}
            textoGuardar={curso ? "Guardar curso" : "Dar de alta"}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
