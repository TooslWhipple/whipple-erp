"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  SelectorBuscable,
  type OpcionSelector,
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
import { formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { programarParticipacion } from "../datos/servicios";
import { empleadosActivos } from "../dominio/plantilla";
import { tipoDeCurso } from "../dominio/vigencias";
import type { Curso, Empleado } from "../dominio/tipos";
import { esquemaProgramar, programarVacio, type ProgramarFormulario } from "./esquemas";

/**
 * Programar una participación (paso 10 del sub-plan 16b): un empleado activo,
 * un curso activo y una fecha de hoy en adelante. Quien lo usa lo monta al
 * abrirlo.
 */
export function DialogoProgramar({
  empleados,
  cursos,
  hoy,
  onCerrar,
}: {
  empleados: readonly Empleado[];
  cursos: readonly Curso[];
  hoy: FechaISO;
  onCerrar: () => void;
}) {
  const form = useForm<ProgramarFormulario>({
    resolver: zodResolver(esquemaProgramar),
    defaultValues: programarVacio(hoy),
  });
  const { errors } = form.formState;

  const opcionesEmpleado: OpcionSelector[] = empleadosActivos(empleados).map((e) => ({
    valor: e.id,
    etiqueta: e.nombre,
    descripcion: `${e.numero} · ${e.puesto} · ${e.departamento}`,
  }));
  const opcionesCurso: OpcionSelector[] = cursos
    .filter((curso) => curso.activo)
    .map((curso) => ({
      valor: curso.id,
      etiqueta: curso.nombre,
      descripcion: `${curso.clave} · ${tipoDeCurso(curso)}`,
    }));

  const programar = useMutacion({
    ejecutar: programarParticipacion,
    exito: (p) => {
      const empleado = empleados.find((e) => e.id === p.empleadoId);
      const curso = cursos.find((c) => c.id === p.cursoId);
      return `Se programó «${curso?.nombre ?? p.cursoId}» para ${empleado?.nombre ?? p.empleadoId} el ${formatFecha(p.programadaPara)}.`;
    },
  });

  async function enviar(valores: ProgramarFormulario) {
    const resultado = await programar.ejecutar(valores);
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
          <DialogTitle>Programar participación</DialogTitle>
          <DialogDescription>
            El curso queda programado en la sucursal del empleado. Su resultado se
            registra a partir de la fecha elegida.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Empleado"
            htmlFor="programar-empleado"
            requerido
            error={errors.empleadoId?.message}
          >
            <Controller
              control={form.control}
              name="empleadoId"
              render={({ field }) => (
                <SelectorBuscable
                  id="programar-empleado"
                  opciones={opcionesEmpleado}
                  valor={field.value || undefined}
                  onChange={field.onChange}
                  marcador="Elige el empleado"
                  vacio="No hay empleados activos."
                  aria-invalid={errors.empleadoId ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Curso"
            htmlFor="programar-curso"
            requerido
            error={errors.cursoId?.message}
          >
            <Controller
              control={form.control}
              name="cursoId"
              render={({ field }) => (
                <SelectorBuscable
                  id="programar-curso"
                  opciones={opcionesCurso}
                  valor={field.value || undefined}
                  onChange={field.onChange}
                  marcador="Elige el curso"
                  vacio="No hay cursos activos."
                  aria-invalid={errors.cursoId ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Fecha"
            htmlFor="programar-fecha"
            requerido
            error={errors.programadaPara?.message}
            ayuda="De hoy en adelante."
          >
            <Input
              id="programar-fecha"
              type="date"
              min={hoy}
              aria-invalid={errors.programadaPara ? true : undefined}
              {...form.register("programadaPara")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={programar.pendiente}
            textoGuardar="Programar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
