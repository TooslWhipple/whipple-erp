"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario, CampoMoneda } from "@/components/shared";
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
import { useMutacion } from "@/nucleo/datos/hooks";
import type { Usuario } from "@/nucleo/sesion/tipos";

import { crearProspecto, editarProspecto } from "../datos/servicios";
import { ETIQUETA_ORIGEN, ORIGENES_PROSPECTO } from "../dominio/prospectos";
import type { Prospecto } from "../dominio/tipos";
import {
  datosDeProspecto,
  esquemaProspecto,
  formularioDeProspecto,
  prospectoVacio,
  type ProspectoFormulario,
} from "./esquemas";

/** Alta y edición de un prospecto. `prospecto` indefinido es un alta. */
export function DialogoProspecto({
  abierto,
  onAbiertoChange,
  prospecto,
  vendedores,
  vendedorPorOmision,
  puedeElegirVendedor,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  prospecto?: Prospecto;
  vendedores: readonly Usuario[];
  /** Vendedor de un alta: el propio usuario si vende o, si no, el primer vendedor activo. */
  vendedorPorOmision: string;
  /** Solo quien ve al equipo asigna el prospecto a otro vendedor. */
  puedeElegirVendedor: boolean;
}) {
  const form = useForm<ProspectoFormulario>({
    resolver: zodResolver(esquemaProspecto),
    defaultValues: prospecto
      ? formularioDeProspecto(prospecto)
      : prospectoVacio(vendedorPorOmision),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(
        prospecto ? formularioDeProspecto(prospecto) : prospectoVacio(vendedorPorOmision),
      );
    }
  }, [abierto, prospecto, vendedorPorOmision, form]);

  const guardar = useMutacion({
    ejecutar: (valores: ProspectoFormulario) => {
      const datos = datosDeProspecto(valores);
      return prospecto ? editarProspecto(prospecto.id, datos) : crearProspecto(datos);
    },
    exito: prospecto ? "Prospecto actualizado." : "Prospecto creado.",
  });

  async function enviar(valores: ProspectoFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  const opcionesVendedor = vendedores.filter(
    (usuario) => usuario.activo || usuario.id === prospecto?.vendedorId,
  );

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>{prospecto ? "Editar prospecto" : "Nuevo prospecto"}</DialogTitle>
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
              etiqueta="Empresa"
              htmlFor="prospecto-empresa"
              requerido
              error={errors.empresa?.message}
            >
              <Input
                id="prospecto-empresa"
                aria-invalid={errors.empresa ? true : undefined}
                {...form.register("empresa")}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Contacto"
            htmlFor="prospecto-contacto"
            requerido
            error={errors.contacto?.message}
          >
            <Input
              id="prospecto-contacto"
              aria-invalid={errors.contacto ? true : undefined}
              {...form.register("contacto")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Teléfono"
            htmlFor="prospecto-telefono"
            error={errors.telefono?.message}
          >
            <Input
              id="prospecto-telefono"
              type="tel"
              aria-invalid={errors.telefono ? true : undefined}
              {...form.register("telefono")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Correo"
            htmlFor="prospecto-correo"
            error={errors.correo?.message}
          >
            <Input
              id="prospecto-correo"
              type="email"
              aria-invalid={errors.correo ? true : undefined}
              {...form.register("correo")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Origen"
            htmlFor="prospecto-origen"
            requerido
            error={errors.origen?.message}
          >
            <Controller
              control={form.control}
              name="origen"
              render={({ field }) => (
                <Select
                  items={ETIQUETA_ORIGEN}
                  value={field.value}
                  onValueChange={(valor) => valor && field.onChange(valor)}
                >
                  <SelectTrigger id="prospecto-origen" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ORIGENES_PROSPECTO.map((origen) => (
                      <SelectItem key={origen} value={origen}>
                        {ETIQUETA_ORIGEN[origen]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Valor estimado"
            htmlFor="prospecto-valor"
            requerido
            error={errors.valorEstimado?.message}
            ayuda="Lo que podría comprar, con IVA."
          >
            <Controller
              control={form.control}
              name="valorEstimado"
              render={({ field }) => (
                <CampoMoneda
                  id="prospecto-valor"
                  valor={field.value}
                  onChange={(valor) => field.onChange(valor)}
                  aria-invalid={errors.valorEstimado ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          {puedeElegirVendedor ? (
            <CampoFormulario
              etiqueta="Vendedor"
              htmlFor="prospecto-vendedor"
              requerido
              error={errors.vendedorId?.message}
            >
              <Controller
                control={form.control}
                name="vendedorId"
                render={({ field }) => (
                  <Select
                    items={Object.fromEntries(
                      opcionesVendedor.map((usuario) => [usuario.id, usuario.nombre]),
                    )}
                    value={field.value}
                    onValueChange={(valor) => valor && field.onChange(valor)}
                  >
                    <SelectTrigger id="prospecto-vendedor" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {opcionesVendedor.map((usuario) => (
                        <SelectItem key={usuario.id} value={usuario.id}>
                          {usuario.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
          ) : null}
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={prospecto ? "Guardar cambios" : "Crear prospecto"}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
