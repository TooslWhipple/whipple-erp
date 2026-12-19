"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  SelectorBuscable,
  type OpcionSelector,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import type { FechaISO } from "@/nucleo/tipos";

import { guardarEmpleado } from "../datos/servicios";
import type { Empleado } from "../dominio/tipos";
import {
  datosDeEmpleado,
  esquemaEmpleado,
  formularioDeEmpleado,
  type EmpleadoFormulario,
  type EmpleadoValidado,
} from "./esquemas";

const ID_DEPARTAMENTOS = "empleado-departamentos-sugeridos";
const ID_ZONAS = "empleado-zonas-sugeridas";

/**
 * Alta y edición de un empleado (paso 8 del sub-plan 16b): departamento y
 * zona sugieren los ya usados; el usuario ligado es opcional y solo de
 * personal de la empresa. Quien lo usa lo monta al abrirlo.
 */
export function DialogoEmpleado({
  empleado,
  hoy,
  departamentos,
  zonas,
  usuarios,
  onCerrar,
  onGuardado,
}: {
  empleado: Empleado | undefined;
  hoy: FechaISO;
  /** Sugerencias de departamento y zona: los ya usados. */
  departamentos: readonly string[];
  zonas: readonly string[];
  /** Los usuarios que se pueden ligar: internos y sin otro empleado. */
  usuarios: readonly OpcionSelector[];
  onCerrar: () => void;
  onGuardado: (empleado: Empleado) => void;
}) {
  const form = useForm<EmpleadoFormulario, unknown, EmpleadoValidado>({
    resolver: zodResolver(esquemaEmpleado),
    defaultValues: formularioDeEmpleado(empleado, hoy),
  });
  const { errors } = form.formState;

  const guardar = useMutacion({
    ejecutar: (valores: EmpleadoValidado) =>
      guardarEmpleado(datosDeEmpleado(valores), empleado?.id),
    exito: (guardado) =>
      empleado
        ? `Se guardaron los datos de ${guardado.nombre}.`
        : `Se dio de alta a ${guardado.nombre} con el número ${guardado.numero}.`,
  });

  async function enviar(valores: EmpleadoValidado) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onGuardado(resultado.salida);
      onCerrar();
    }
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
          <DialogTitle>
            {empleado ? `Editar a ${empleado.nombre}` : "Nuevo empleado"}
          </DialogTitle>
          <DialogDescription>
            {empleado
              ? `Número ${empleado.numero}. Los cambios no mueven al empleado de sucursal.`
              : "Se da de alta en la sucursal activa con el número siguiente."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Nombre"
            htmlFor="empleado-nombre"
            requerido
            error={errors.nombre?.message}
          >
            <Input
              id="empleado-nombre"
              autoComplete="off"
              aria-invalid={errors.nombre ? true : undefined}
              {...form.register("nombre")}
            />
          </CampoFormulario>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Puesto"
              htmlFor="empleado-puesto"
              requerido
              error={errors.puesto?.message}
            >
              <Input
                id="empleado-puesto"
                autoComplete="off"
                aria-invalid={errors.puesto ? true : undefined}
                {...form.register("puesto")}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Departamento"
              htmlFor="empleado-departamento"
              requerido
              error={errors.departamento?.message}
              ayuda="Elige uno de los que ya existen o escribe uno nuevo."
            >
              <Input
                id="empleado-departamento"
                list={ID_DEPARTAMENTOS}
                autoComplete="off"
                aria-invalid={errors.departamento ? true : undefined}
                {...form.register("departamento")}
              />
            </CampoFormulario>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Zona"
              htmlFor="empleado-zona"
              requerido
              error={errors.zona?.message}
            >
              <Input
                id="empleado-zona"
                list={ID_ZONAS}
                autoComplete="off"
                aria-invalid={errors.zona ? true : undefined}
                {...form.register("zona")}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Fecha de ingreso"
              htmlFor="empleado-ingreso"
              requerido
              error={errors.ingreso?.message}
            >
              <Input
                id="empleado-ingreso"
                type="date"
                max={hoy}
                aria-invalid={errors.ingreso ? true : undefined}
                {...form.register("ingreso")}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Sueldo mensual"
            htmlFor="empleado-sueldo"
            requerido
            error={errors.sueldoMensual?.message}
            ayuda="Bruto, sin cargas sociales."
          >
            <Controller
              control={form.control}
              name="sueldoMensual"
              render={({ field }) => (
                <CampoMoneda
                  id="empleado-sueldo"
                  valor={field.value === "" ? undefined : field.value}
                  onChange={(valor) => field.onChange(valor ?? "")}
                  aria-invalid={errors.sueldoMensual ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Usuario ligado"
            htmlFor="empleado-usuario"
            error={errors.usuarioId?.message}
            ayuda="Opcional: el usuario con el que entra al sistema."
          >
            <Controller
              control={form.control}
              name="usuarioId"
              render={({ field }) => (
                <div className="flex flex-col items-start gap-1">
                  <SelectorBuscable
                    id="empleado-usuario"
                    opciones={usuarios}
                    valor={field.value || undefined}
                    onChange={field.onChange}
                    marcador="Sin usuario ligado"
                    vacio="No hay usuarios internos sin ligar."
                  />
                  {field.value ? (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={() => field.onChange("")}
                    >
                      Quitar el usuario ligado
                    </Button>
                  ) : null}
                </div>
              )}
            />
          </CampoFormulario>
          <datalist id={ID_DEPARTAMENTOS}>
            {departamentos.map((departamento) => (
              <option key={departamento} value={departamento} />
            ))}
          </datalist>
          <datalist id={ID_ZONAS}>
            {zonas.map((zona) => (
              <option key={zona} value={zona} />
            ))}
          </datalist>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={guardar.pendiente}
            textoGuardar={empleado ? "Guardar cambios" : "Dar de alta"}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
