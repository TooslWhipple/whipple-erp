"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { CampoFormulario } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";

import { descartarProveedor } from "../datos/servicios";
import { proveedoresActivos } from "../dominio/licitacion";
import type { Licitacion } from "../dominio/tipos";
import { nombreProveedor, type ProveedorNombrado } from "./agregados";
import { esquemaDescarte, type DescarteFormulario } from "./esquemas";

/** Saca a un contratista de la competencia con el motivo. */
export function DialogoDescarte({
  abierto,
  onAbiertoChange,
  licitacion,
  proveedores,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  licitacion: Licitacion;
  proveedores: readonly ProveedorNombrado[];
}) {
  const activos = proveedoresActivos(licitacion);
  const esquema = useMemo(() => esquemaDescarte(licitacion), [licitacion]);
  const form = useForm<DescarteFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: { proveedorId: "", motivo: "" },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset({ proveedorId: "", motivo: "" });
  }, [abierto, form]);

  const descartar = useMutacion({
    ejecutar: (valores: DescarteFormulario) =>
      descartarProveedor(licitacion.id, valores.proveedorId, valores.motivo),
    exito: "Contratista descartado.",
  });

  async function enviar(valores: DescarteFormulario) {
    const resultado = await descartar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !descartar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Descartar contratista</DialogTitle>
          <DialogDescription>
            Ya no participa en las siguientes rondas ni puede ganar. Queda registrado con
            el motivo.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Contratista"
            htmlFor="descarte-proveedor"
            requerido
            error={errors.proveedorId?.message}
          >
            <Controller
              control={form.control}
              name="proveedorId"
              render={({ field }) => (
                <Select
                  items={Object.fromEntries(
                    activos.map((id) => [id, nombreProveedor(proveedores, id)]),
                  )}
                  value={field.value === "" ? null : field.value}
                  onValueChange={(valor) =>
                    field.onChange(valor === null ? "" : String(valor))
                  }
                >
                  <SelectTrigger id="descarte-proveedor" className="w-full">
                    <SelectValue placeholder="Elige el contratista" />
                  </SelectTrigger>
                  <SelectContent>
                    {activos.map((id) => (
                      <SelectItem key={id} value={id}>
                        {nombreProveedor(proveedores, id)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Motivo"
            htmlFor="descarte-motivo"
            requerido
            error={errors.motivo?.message}
          >
            <Textarea
              id="descarte-motivo"
              rows={3}
              aria-invalid={errors.motivo ? true : undefined}
              {...form.register("motivo")}
            />
          </CampoFormulario>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onAbiertoChange(false)}
              disabled={descartar.pendiente}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={descartar.pendiente}>
              Descartar contratista
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
