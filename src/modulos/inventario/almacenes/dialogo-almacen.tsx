"use client";

import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { Power, PowerOff } from "lucide-react";

import {
  AccionesFormulario,
  CampoFormulario,
  DialogoConfirmar,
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
import { repoProyectos } from "@/modulos/proyectos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { SelectOpcional } from "../comun/piezas";
import type { Almacen } from "../dominio/tipos";
import { desactivarAlmacen, guardarAlmacen, reactivarAlmacen } from "../datos/servicios";
import {
  ALMACEN_VACIO,
  datosDeAlmacen,
  esquemaAlmacen,
  formularioDeAlmacen,
  type AlmacenFormulario,
  type AlmacenValidado,
} from "./esquemas";

/**
 * Alta y edición de un almacén. Con proyecto es almacén de obra. Al editar,
 * también lo desactiva (solo sin existencias) o lo reactiva.
 */
export function DialogoAlmacen({
  abierto,
  onAbiertoChange,
  almacen,
  almacenes,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  almacen?: Almacen;
  almacenes: readonly Almacen[];
}) {
  const proyectos = useLista(repoProyectos);
  const conProyectos = useModuloActivo("proyectos");
  const puedeEditar = usePermiso("inventario.almacenes.editar");
  const [confirmando, setConfirmando] = useState(false);

  const esquema = useMemo(
    () => esquemaAlmacen(almacenes, almacen?.id),
    [almacenes, almacen?.id],
  );
  const form = useForm<AlmacenFormulario, unknown, AlmacenValidado>({
    resolver: zodResolver(esquema),
    defaultValues: almacen ? formularioDeAlmacen(almacen) : ALMACEN_VACIO,
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(almacen ? formularioDeAlmacen(almacen) : ALMACEN_VACIO);
    }
  }, [abierto, almacen, form]);

  const opcionesProyecto = proyectos.datos
    .filter(
      (p) =>
        (almacen === undefined || p.sucursalId === almacen.sucursalId) &&
        (p.estado !== "CANCELADO" || p.id === almacen?.proyectoId),
    )
    .map((p) => ({ valor: p.id, etiqueta: `${p.clave} · ${p.nombre}` }));

  const guardar = useMutacion({
    ejecutar: (valores: AlmacenValidado) =>
      guardarAlmacen(datosDeAlmacen(valores), almacen?.id),
    exito: (salida) =>
      almacen
        ? `Almacén ${salida.clave} actualizado.`
        : `Almacén ${salida.clave} creado.`,
  });
  const cambiarEstado = useMutacion({
    ejecutar: (objetivo: Almacen) =>
      objetivo.activo ? desactivarAlmacen(objetivo.id) : reactivarAlmacen(objetivo.id),
    exito: (salida) => (salida.activo ? "Almacén reactivado." : "Almacén desactivado."),
  });

  async function enviar(valores: AlmacenValidado) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>
            {almacen ? `Editar almacén ${almacen.clave}` : "Nuevo almacén"}
          </DialogTitle>
          <DialogDescription>
            {almacen
              ? "Los campos con asterisco son obligatorios."
              : "Se crea en la sucursal activa, o en la del proyecto si es de obra."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Clave"
            htmlFor="almacen-clave"
            requerido
            error={errors.clave?.message}
          >
            <Input
              id="almacen-clave"
              className="font-mono uppercase"
              autoComplete="off"
              aria-invalid={errors.clave ? true : undefined}
              {...form.register("clave")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Nombre"
            htmlFor="almacen-nombre"
            requerido
            error={errors.nombre?.message}
          >
            <Input
              id="almacen-nombre"
              aria-invalid={errors.nombre ? true : undefined}
              {...form.register("nombre")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Ubicación"
            htmlFor="almacen-ubicacion"
            error={errors.ubicacion?.message}
          >
            <Input id="almacen-ubicacion" {...form.register("ubicacion")} />
          </CampoFormulario>
          {conProyectos ? (
            <CampoFormulario
              etiqueta="Proyecto"
              htmlFor="almacen-proyecto"
              ayuda="Con proyecto es un almacén de obra, de la sucursal del proyecto."
            >
              <Controller
                control={form.control}
                name="proyectoId"
                render={({ field }) => (
                  <SelectOpcional
                    id="almacen-proyecto"
                    valor={field.value}
                    onChange={field.onChange}
                    opciones={opcionesProyecto}
                    ninguna="Almacén general (sin proyecto)"
                  />
                )}
              />
            </CampoFormulario>
          ) : null}

          {almacen && puedeEditar ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-borde px-4 py-3">
              <p className="text-sm text-texto-secundario">
                {almacen.activo
                  ? "Está activo: recibe movimientos."
                  : "Está inactivo: no recibe movimientos."}
              </p>
              <Button
                type="button"
                variant={almacen.activo ? "destructive" : "outline"}
                onClick={() => setConfirmando(true)}
              >
                {almacen.activo ? <PowerOff aria-hidden /> : <Power aria-hidden />}
                {almacen.activo ? "Desactivar" : "Reactivar"}
              </Button>
            </div>
          ) : null}

          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
            textoGuardar={almacen ? "Guardar cambios" : "Crear almacén"}
          />
        </form>

        {almacen ? (
          <DialogoConfirmar
            abierto={confirmando}
            onAbiertoChange={setConfirmando}
            destructivo={almacen.activo}
            titulo={
              almacen.activo
                ? `¿Desactivar el almacén ${almacen.clave}?`
                : `¿Reactivar el almacén ${almacen.clave}?`
            }
            descripcion={
              almacen.activo
                ? "Dejará de recibir entradas y traspasos. Solo se puede desactivar si no tiene existencias."
                : "Volverá a recibir entradas y traspasos."
            }
            textoConfirmar={almacen.activo ? "Desactivar almacén" : "Reactivar almacén"}
            onConfirmar={async () => {
              const resultado = await cambiarEstado.ejecutar(almacen);
              if (resultado.ok) {
                setConfirmando(false);
                onAbiertoChange(false);
              }
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
