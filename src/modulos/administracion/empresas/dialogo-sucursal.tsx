"use client";

import { useEffect } from "react";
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
import { repoEmpresas, repoSucursales } from "@/nucleo/sesion/repositorios";
import type { Empresa, Sucursal } from "@/nucleo/sesion/tipos";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { codigoEnUso } from "./agregados";
import { esquemaSucursal, type SucursalFormulario } from "./esquemas";

function valoresDe(
  sucursal: Sucursal | undefined,
  empresaPorDefecto: string,
): SucursalFormulario {
  return sucursal
    ? {
        codigo: sucursal.codigo,
        nombre: sucursal.nombre,
        ciudad: sucursal.ciudad,
        empresaId: sucursal.empresaId,
      }
    : { codigo: "", nombre: "", ciudad: "", empresaId: empresaPorDefecto };
}

/** Alta y edición de una sucursal. Solo ofrece empresas activas (más la actual al editar). */
export function DialogoSucursal({
  abierto,
  onAbiertoChange,
  sucursal,
  empresas,
  sucursales,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  sucursal?: Sucursal;
  empresas: readonly Empresa[];
  sucursales: readonly Sucursal[];
}) {
  const opcionesEmpresa = empresas.filter(
    (empresa) => empresa.activa || empresa.id === sucursal?.empresaId,
  );
  const empresaPorDefecto = opcionesEmpresa.length === 1 ? opcionesEmpresa[0].id : "";

  const form = useForm<SucursalFormulario>({
    resolver: zodResolver(esquemaSucursal),
    defaultValues: valoresDe(sucursal, empresaPorDefecto),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(valoresDe(sucursal, empresaPorDefecto));
    }
  }, [abierto, sucursal, empresaPorDefecto, form]);

  const guardar = useMutacion({
    ejecutar: async (valores: SucursalFormulario) => {
      const [actuales, empresasActuales] = await Promise.all([
        repoSucursales.listarTodas(),
        repoEmpresas.listarTodas(),
      ]);
      if (codigoEnUso(valores.codigo, actuales, sucursal?.id)) {
        throw new ErrorDeNegocio("Ya existe una sucursal con ese código.");
      }
      const empresa = empresasActuales.find((e) => e.id === valores.empresaId);
      if (!empresa?.activa && valores.empresaId !== sucursal?.empresaId) {
        throw new ErrorDeNegocio("Elige una empresa activa.");
      }
      const datos = { ...valores, codigo: valores.codigo.toUpperCase() };
      return sucursal
        ? repoSucursales.actualizar(sucursal.id, datos)
        : repoSucursales.crear({ ...datos, activa: true });
    },
    exito: sucursal ? "Sucursal actualizada." : "Sucursal creada.",
  });

  async function enviar(valores: SucursalFormulario) {
    if (codigoEnUso(valores.codigo, sucursales, sucursal?.id)) {
      form.setError("codigo", { message: "Ya existe una sucursal con ese código." });
      return;
    }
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
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>{sucursal ? "Editar sucursal" : "Nueva sucursal"}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <CampoFormulario
            etiqueta="Código"
            htmlFor="sucursal-codigo"
            requerido
            error={errors.codigo?.message}
            ayuda="Va en las claves de proyecto, por ejemplo PRY-MTY-2026-0001."
          >
            <Input
              id="sucursal-codigo"
              className="font-mono uppercase"
              maxLength={6}
              aria-invalid={errors.codigo ? true : undefined}
              {...form.register("codigo")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Ciudad"
            htmlFor="sucursal-ciudad"
            requerido
            error={errors.ciudad?.message}
          >
            <Input
              id="sucursal-ciudad"
              aria-invalid={errors.ciudad ? true : undefined}
              {...form.register("ciudad")}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Nombre"
              htmlFor="sucursal-nombre"
              requerido
              error={errors.nombre?.message}
            >
              <Input
                id="sucursal-nombre"
                aria-invalid={errors.nombre ? true : undefined}
                {...form.register("nombre")}
              />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Empresa"
              htmlFor="sucursal-empresa"
              requerido
              error={errors.empresaId?.message}
            >
              <Controller
                control={form.control}
                name="empresaId"
                render={({ field }) => (
                  <Select
                    items={Object.fromEntries(
                      opcionesEmpresa.map((empresa) => [empresa.id, empresa.razonSocial]),
                    )}
                    value={field.value}
                    onValueChange={(valor) => field.onChange(valor ?? "")}
                  >
                    <SelectTrigger
                      id="sucursal-empresa"
                      className="w-full"
                      aria-invalid={errors.empresaId ? true : undefined}
                    >
                      <SelectValue placeholder="Elige una empresa" />
                    </SelectTrigger>
                    <SelectContent>
                      {opcionesEmpresa.map((empresa) => (
                        <SelectItem key={empresa.id} value={empresa.id}>
                          {empresa.razonSocial}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={sucursal ? "Guardar cambios" : "Crear sucursal"}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
