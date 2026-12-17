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

import type { Caja } from "../dominio/tipos";
import { guardarCaja } from "../datos/servicios-caja";
import { CAJA_VACIA, datosDeCaja, esquemaCaja, type CajaFormulario } from "./esquemas";

const SIN_ASIGNAR = "sin-asignar";

/** Alta o edición de una caja de la sucursal: nombre, persona asignada y límite de efectivo. */
export function DialogoCaja({
  abierto,
  onAbiertoChange,
  caja,
  usuarios,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  /** Sin ella, una caja nueva. */
  caja?: Caja;
  /** Las personas activas de la sucursal que se pueden asignar. */
  usuarios: readonly Usuario[];
}) {
  const form = useForm<CajaFormulario>({
    resolver: zodResolver(esquemaCaja),
    defaultValues: CAJA_VACIA,
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(
        caja
          ? {
              nombre: caja.nombre,
              usuarioId: caja.usuarioId ?? "",
              limiteDeEfectivo: caja.limiteDeEfectivo,
            }
          : CAJA_VACIA,
      );
    }
  }, [abierto, caja, form]);

  const guardar = useMutacion({
    ejecutar: (valores: CajaFormulario) => guardarCaja(datosDeCaja(valores), caja?.id),
    exito: (guardada) => `${guardada.nombre} guardada.`,
  });

  async function enviar(valores: CajaFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  const opciones: Record<string, string> = {
    [SIN_ASIGNAR]: "Sin asignar",
    ...Object.fromEntries(usuarios.map((usuario) => [usuario.id, usuario.nombre])),
  };

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{caja ? `Editar ${caja.nombre}` : "Nueva caja"}</DialogTitle>
          <DialogDescription>
            Una caja asignada solo la abre esa persona.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Nombre"
            htmlFor="caja-nombre"
            requerido
            error={errors.nombre?.message}
          >
            <Input id="caja-nombre" {...form.register("nombre")} />
          </CampoFormulario>
          <CampoFormulario etiqueta="Persona asignada" htmlFor="caja-usuario">
            <Controller
              control={form.control}
              name="usuarioId"
              render={({ field }) => (
                <Select
                  items={opciones}
                  value={field.value || SIN_ASIGNAR}
                  onValueChange={(valor) =>
                    field.onChange(
                      valor === null || valor === SIN_ASIGNAR ? "" : String(valor),
                    )
                  }
                >
                  <SelectTrigger id="caja-usuario" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(opciones).map(([valor, etiqueta]) => (
                      <SelectItem key={valor} value={valor}>
                        {etiqueta}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Límite de efectivo"
            htmlFor="caja-limite"
            requerido
            error={errors.limiteDeEfectivo?.message}
            ayuda="Arriba de este monto la caja pide un retiro."
          >
            <Controller
              control={form.control}
              name="limiteDeEfectivo"
              render={({ field }) => (
                <CampoMoneda
                  id="caja-limite"
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                />
              )}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
            textoGuardar="Guardar caja"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
