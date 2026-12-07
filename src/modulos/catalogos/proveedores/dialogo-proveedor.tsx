"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { repoProveedores } from "../datos/repositorios";
import { ETIQUETA_PARTIDA, PARTIDAS_OBRA, rfcEnUso } from "../dominio/reglas";
import type { Proveedor } from "../dominio/tipos";
import {
  PROVEEDOR_VACIO,
  datosDeProveedor,
  esquemaProveedor,
  formularioDeProveedor,
  type ProveedorFormulario,
  type ProveedorValidado,
} from "./esquemas";

/** Alta y edición de un proveedor o contratista. `proveedor` indefinido es un alta. */
export function DialogoProveedor({
  abierto,
  onAbiertoChange,
  proveedor,
  proveedores,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  proveedor?: Proveedor;
  /** Padrón vigente, para validar que el RFC no se repita. */
  proveedores: readonly Proveedor[];
}) {
  const esquema = useMemo(
    () => esquemaProveedor(proveedores, proveedor?.id),
    [proveedores, proveedor?.id],
  );
  const form = useForm<ProveedorFormulario, unknown, ProveedorValidado>({
    resolver: zodResolver(esquema),
    defaultValues: proveedor ? formularioDeProveedor(proveedor) : PROVEEDOR_VACIO,
  });
  const { errors } = form.formState;
  const esContratista = useWatch({ control: form.control, name: "esContratista" });

  useEffect(() => {
    if (abierto) {
      form.reset(proveedor ? formularioDeProveedor(proveedor) : PROVEEDOR_VACIO);
    }
  }, [abierto, proveedor, form]);

  const guardar = useMutacion({
    ejecutar: async (valores: ProveedorValidado) => {
      const datos = datosDeProveedor(valores);
      // Se revalida contra los datos más recientes, no contra los de la pantalla.
      if (rfcEnUso(datos.rfc, await repoProveedores.listarTodas(), proveedor?.id)) {
        throw new ErrorDeNegocio("Ya hay un proveedor con ese RFC.");
      }
      return proveedor
        ? repoProveedores.actualizar(proveedor.id, datos)
        : repoProveedores.crear({ ...datos, activo: true });
    },
    exito: proveedor ? "Proveedor actualizado." : "Proveedor creado.",
  });

  async function enviar(valores: ProveedorValidado) {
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
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>{proveedor ? "Editar proveedor" : "Nuevo proveedor"}</DialogTitle>
          <DialogDescription>
            Los campos con asterisco son obligatorios.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Nombre o razón social"
              htmlFor="proveedor-nombre"
              requerido
              error={errors.nombre?.message}
            >
              <Input
                id="proveedor-nombre"
                aria-invalid={errors.nombre ? true : undefined}
                {...form.register("nombre")}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="RFC"
            htmlFor="proveedor-rfc"
            requerido
            error={errors.rfc?.message}
            ayuda="12 caracteres para persona moral; 13 para persona física."
          >
            <Input
              id="proveedor-rfc"
              className="font-mono uppercase"
              autoComplete="off"
              aria-invalid={errors.rfc ? true : undefined}
              {...form.register("rfc")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Días de crédito"
            htmlFor="proveedor-dias-credito"
            requerido
            error={errors.diasCredito?.message}
            ayuda="Plazo que nos da para pagarle; 0 es de contado."
          >
            <Input
              id="proveedor-dias-credito"
              type="number"
              inputMode="numeric"
              min={0}
              max={180}
              className="tabular-nums"
              aria-invalid={errors.diasCredito ? true : undefined}
              {...form.register("diasCredito", { valueAsNumber: true })}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Contacto"
            htmlFor="proveedor-contacto"
            error={errors.contacto?.message}
          >
            <Input
              id="proveedor-contacto"
              aria-invalid={errors.contacto ? true : undefined}
              {...form.register("contacto")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Teléfono"
            htmlFor="proveedor-telefono"
            error={errors.telefono?.message}
          >
            <Input
              id="proveedor-telefono"
              type="tel"
              aria-invalid={errors.telefono ? true : undefined}
              {...form.register("telefono")}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Correo"
              htmlFor="proveedor-correo"
              error={errors.correo?.message}
            >
              <Input
                id="proveedor-correo"
                type="email"
                aria-invalid={errors.correo ? true : undefined}
                {...form.register("correo")}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Banco"
            htmlFor="proveedor-banco"
            error={errors.banco?.message}
          >
            <Input
              id="proveedor-banco"
              aria-invalid={errors.banco ? true : undefined}
              {...form.register("banco")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Cuenta CLABE"
            htmlFor="proveedor-cuenta"
            error={errors.cuentaBancaria?.message}
            ayuda="18 dígitos."
          >
            <Input
              id="proveedor-cuenta"
              inputMode="numeric"
              autoComplete="off"
              className="font-mono"
              aria-invalid={errors.cuentaBancaria ? true : undefined}
              {...form.register("cuentaBancaria")}
            />
          </CampoFormulario>

          <fieldset className="flex flex-col gap-3 rounded-lg border border-borde p-4 sm:col-span-2">
            <legend className="sr-only">Contratista de obra</legend>
            <Controller
              control={form.control}
              name="esContratista"
              render={({ field }) => (
                <Label className="text-sm font-normal">
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(marcado) => {
                      field.onChange(marcado);
                      if (!marcado) {
                        form.setValue("partidasObra", [], { shouldValidate: true });
                      }
                    }}
                  />
                  Es contratista de obra (se le puede invitar a licitaciones)
                </Label>
              )}
            />
            {esContratista ? (
              <Controller
                control={form.control}
                name="partidasObra"
                render={({ field }) => (
                  <div className="flex flex-col gap-2">
                    <p
                      id="proveedor-partidas-etiqueta"
                      className="text-xs font-medium text-texto"
                    >
                      Partidas que atiende
                      <span aria-hidden className="text-peligro">
                        *
                      </span>
                    </p>
                    <div
                      role="group"
                      aria-labelledby="proveedor-partidas-etiqueta"
                      className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2"
                    >
                      {PARTIDAS_OBRA.map((partida) => (
                        <Label key={partida} className="text-sm font-normal">
                          <Checkbox
                            checked={field.value.includes(partida)}
                            aria-invalid={errors.partidasObra ? true : undefined}
                            onCheckedChange={(marcado) =>
                              field.onChange(
                                marcado
                                  ? PARTIDAS_OBRA.filter(
                                      (p) => p === partida || field.value.includes(p),
                                    )
                                  : field.value.filter((p) => p !== partida),
                              )
                            }
                          />
                          {ETIQUETA_PARTIDA[partida]}
                        </Label>
                      ))}
                    </div>
                    {errors.partidasObra?.message ? (
                      <p role="alert" className="text-xs text-peligro">
                        {errors.partidasObra.message}
                      </p>
                    ) : null}
                  </div>
                )}
              />
            ) : null}
          </fieldset>

          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Notas"
              htmlFor="proveedor-notas"
              error={errors.notas?.message}
            >
              <Textarea
                id="proveedor-notas"
                placeholder="Condiciones de entrega, horarios, especialidad…"
                aria-invalid={errors.notas ? true : undefined}
                {...form.register("notas")}
              />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={proveedor ? "Guardar cambios" : "Crear proveedor"}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
