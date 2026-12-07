"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMutacion } from "@/nucleo/datos/hooks";
import { repoRoles } from "@/nucleo/sesion/repositorios";
import type { Rol } from "@/nucleo/sesion/tipos";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { nombreEnUso } from "./agregados";
import { esquemaRolNuevo, type RolNuevoFormulario } from "./esquemas";

export const ETIQUETA_ALCANCE: Record<Rol["alcance"], string> = {
  SUCURSAL: "Solo su sucursal",
  GLOBAL: "Todas las sucursales",
};

const VALORES: RolNuevoFormulario = { nombre: "", descripcion: "", alcance: "SUCURSAL" };

/** Alta de un rol: nace sin permisos y sin pantalla de inicio. */
export function DialogoRol({
  abierto,
  onAbiertoChange,
  onCreado,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  onCreado: (rol: Rol) => void;
}) {
  const form = useForm<RolNuevoFormulario>({
    resolver: zodResolver(esquemaRolNuevo),
    defaultValues: VALORES,
  });
  const { errors } = form.formState;

  const crear = useMutacion({
    ejecutar: async (valores: RolNuevoFormulario) => {
      const roles = await repoRoles.listarTodas();
      if (nombreEnUso(valores.nombre, roles)) {
        throw new ErrorDeNegocio("Ya existe un rol con ese nombre.");
      }
      return repoRoles.crear({
        ...valores,
        deSistema: false,
        permisos: [],
        rutaInicial: "",
      });
    },
    exito: "Rol creado. Marca sus permisos y guarda.",
  });

  function cambiarAbierto(abrir: boolean) {
    if (crear.pendiente) return;
    if (!abrir) {
      form.reset(VALORES);
    }
    onAbiertoChange(abrir);
  }

  async function enviar(valores: RolNuevoFormulario) {
    const resultado = await crear.ejecutar(valores);
    if (resultado.ok) {
      form.reset(VALORES);
      onAbiertoChange(false);
      onCreado(resultado.salida);
    }
  }

  return (
    <Dialog open={abierto} onOpenChange={cambiarAbierto}>
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Nuevo rol</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Nombre"
            htmlFor="rol-nombre"
            requerido
            error={errors.nombre?.message}
          >
            <Input
              id="rol-nombre"
              aria-invalid={errors.nombre ? true : undefined}
              {...form.register("nombre")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Descripción"
            htmlFor="rol-descripcion"
            error={errors.descripcion?.message}
          >
            <Input id="rol-descripcion" {...form.register("descripcion")} />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Alcance"
            htmlFor="rol-alcance"
            ayuda="Un rol de alcance global puede ver todas las sucursales."
          >
            <Controller
              control={form.control}
              name="alcance"
              render={({ field }) => (
                <Select
                  items={ETIQUETA_ALCANCE}
                  value={field.value}
                  onValueChange={(valor) => field.onChange(valor ?? "SUCURSAL")}
                >
                  <SelectTrigger id="rol-alcance" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SUCURSAL">{ETIQUETA_ALCANCE.SUCURSAL}</SelectItem>
                    <SelectItem value="GLOBAL">{ETIQUETA_ALCANCE.GLOBAL}</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => cambiarAbierto(false)}
            pendiente={crear.pendiente}
            textoGuardar="Crear rol"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
