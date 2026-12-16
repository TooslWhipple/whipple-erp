"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  SelectorBuscable,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { repoProveedores } from "@/modulos/catalogos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";

import { repoSedes, repoTiposDeEquipo } from "../datos/repositorios";
import { crearActivo, editarActivo } from "../datos/servicios-activos";
import type { Activo } from "../dominio/tipos";
import {
  entradaDeActivo,
  esquemaActivo,
  formularioDeActivo,
  type ActivoFormulario,
} from "./esquemas";

/** Sin componente: el activo es un equipo completo. */
const EQUIPO_COMPLETO = "";

/** Alta (en un almacén de la sucursal) y edición de un activo; su ubicación cambia solo con los flujos de taller. */
export function DialogoActivo({
  abierto,
  onAbiertoChange,
  activo,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  activo?: Activo;
}) {
  const tipos = useLista(repoTiposDeEquipo);
  const sedes = useLista(repoSedes);
  const proveedores = useLista(repoProveedores);
  const form = useForm<ActivoFormulario>({
    resolver: zodResolver(esquemaActivo),
    defaultValues: formularioDeActivo(activo),
  });
  const { errors } = form.formState;
  const tipoClave = useWatch({ control: form.control, name: "tipoClave" });
  const guardar = useMutacion({
    ejecutar: (valores: ActivoFormulario) =>
      activo
        ? editarActivo(activo.id, entradaDeActivo(valores))
        : crearActivo(entradaDeActivo(valores), valores.almacenId),
    exito: (guardado) => `Se guardó el activo ${guardado.serie}.`,
  });

  useEffect(() => {
    if (abierto) form.reset(formularioDeActivo(activo));
  }, [abierto, activo, form]);

  async function enviar(valores: ActivoFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  const tipo = tipos.datos.find((t) => t.clave === tipoClave);
  const almacenes = sedes.datos.filter((s) => s.tipo === "ALMACEN");
  const itemsTipo = Object.fromEntries(tipos.datos.map((t) => [t.clave, t.nombre]));
  const itemsComponente = {
    [EQUIPO_COMPLETO]: "Equipo completo",
    ...Object.fromEntries((tipo?.componentes ?? []).map((c) => [c.clave, c.nombre])),
  };
  const itemsAlmacen = Object.fromEntries(almacenes.map((a) => [a.id, a.nombre]));
  const fecha = (
    nombre: "fechaCompra" | "fechaFabricacion" | "garantiaHasta" | "certificacionHasta",
    etiqueta: string,
    requerido = false,
  ) => (
    <CampoFormulario
      etiqueta={etiqueta}
      htmlFor={`activo-${nombre}`}
      requerido={requerido}
      error={errors[nombre]?.message}
    >
      <Input id={`activo-${nombre}`} type="date" {...form.register(nombre)} />
    </CampoFormulario>
  );

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>
            {activo ? `Editar ${activo.serie}` : "Alta de activo"}
          </DialogTitle>
          <DialogDescription>
            {activo
              ? "Datos del activo; su ubicación y estatus cambian con el taller."
              : "El activo entra disponible a un almacén de la sucursal."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Número de serie"
              htmlFor="activo-serie"
              requerido
              error={errors.serie?.message}
            >
              <Input id="activo-serie" autoComplete="off" {...form.register("serie")} />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Descripción"
              htmlFor="activo-descripcion"
              requerido
              error={errors.descripcion?.message}
            >
              <Input
                id="activo-descripcion"
                autoComplete="off"
                {...form.register("descripcion")}
              />
            </CampoFormulario>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Tipo de equipo"
              htmlFor="activo-tipo"
              requerido
              error={errors.tipoClave?.message}
            >
              <Controller
                control={form.control}
                name="tipoClave"
                render={({ field }) => (
                  <Select
                    items={itemsTipo}
                    value={field.value || null}
                    onValueChange={(valor) => {
                      field.onChange(valor ?? "");
                      form.setValue("componenteClave", EQUIPO_COMPLETO);
                    }}
                  >
                    <SelectTrigger id="activo-tipo" className="w-full">
                      <SelectValue placeholder="Elige el tipo" />
                    </SelectTrigger>
                    <SelectContent>
                      {tipos.datos.map((t) => (
                        <SelectItem key={t.clave} value={t.clave}>
                          {t.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
            <CampoFormulario etiqueta="Pieza" htmlFor="activo-componente">
              <Controller
                control={form.control}
                name="componenteClave"
                render={({ field }) => (
                  <Select
                    items={itemsComponente}
                    value={field.value}
                    onValueChange={(valor) => field.onChange(valor ?? EQUIPO_COMPLETO)}
                    disabled={!tipo || tipo.componentes.length === 0}
                  >
                    <SelectTrigger id="activo-componente" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={EQUIPO_COMPLETO}>Equipo completo</SelectItem>
                      {(tipo?.componentes ?? []).map((c) => (
                        <SelectItem key={c.clave} value={c.clave}>
                          {c.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {fecha("fechaCompra", "Fecha de compra", true)}
            {fecha("fechaFabricacion", "Fecha de fabricación")}
            {fecha("garantiaHasta", "Garantía hasta")}
            {fecha("certificacionHasta", "Certificación hasta")}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario etiqueta="Proveedor" htmlFor="activo-proveedor">
              <Controller
                control={form.control}
                name="proveedorId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="activo-proveedor"
                    opciones={proveedores.datos.map((p) => ({
                      valor: p.id,
                      etiqueta: p.nombre,
                    }))}
                    valor={field.value || undefined}
                    marcador="Sin proveedor"
                    onChange={field.onChange}
                  />
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Horas de uso"
              htmlFor="activo-horas"
              error={errors.horasDeUso?.message}
            >
              <Input
                id="activo-horas"
                type="number"
                inputMode="numeric"
                min={0}
                {...form.register("horasDeUso", {
                  setValueAs: (v: string) => (v === "" ? undefined : Number(v)),
                })}
              />
            </CampoFormulario>
          </div>
          {activo ? null : (
            <CampoFormulario etiqueta="Almacén" htmlFor="activo-almacen" requerido>
              <Controller
                control={form.control}
                name="almacenId"
                render={({ field }) => (
                  <Select
                    items={itemsAlmacen}
                    value={field.value || null}
                    onValueChange={(valor) => field.onChange(valor ?? "")}
                  >
                    <SelectTrigger id="activo-almacen" className="w-full">
                      <SelectValue placeholder="Elige el almacén" />
                    </SelectTrigger>
                    <SelectContent>
                      {almacenes.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
          )}
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
