"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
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
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { esRfcValido, tipoPersonaDeRfc } from "@/nucleo/rfc";
import type { Usuario } from "@/nucleo/sesion/tipos";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { repoClientes } from "../datos/repositorios";
import { ETIQUETA_TIPO_PERSONA, rfcEnUso } from "../dominio/reglas";
import type { Cliente } from "../dominio/tipos";
import {
  CLIENTE_VACIO,
  SIN_VENDEDOR,
  datosDeCliente,
  esquemaCliente,
  formularioDeCliente,
  type ClienteFormulario,
} from "./esquemas";

/** Alta y edición de un cliente. `cliente` indefinido es un alta. */
export function DialogoCliente({
  abierto,
  onAbiertoChange,
  cliente,
  clientes,
  vendedores,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cliente?: Cliente;
  /** Padrón vigente, para validar que el RFC no se repita. */
  clientes: readonly Cliente[];
  /** Usuarios que se pueden asignar como vendedor. */
  vendedores: readonly Usuario[];
}) {
  const esquema = useMemo(
    () => esquemaCliente(clientes, cliente?.id),
    [clientes, cliente?.id],
  );
  const form = useForm<ClienteFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: cliente ? formularioDeCliente(cliente) : CLIENTE_VACIO,
  });
  const { errors } = form.formState;
  const rfc = useWatch({ control: form.control, name: "rfc" });

  useEffect(() => {
    if (abierto) {
      form.reset(cliente ? formularioDeCliente(cliente) : CLIENTE_VACIO);
    }
  }, [abierto, cliente, form]);

  const opcionesVendedor = vendedores.filter(
    (usuario) => usuario.activo || usuario.id === cliente?.vendedorId,
  );
  const itemsVendedor = {
    [SIN_VENDEDOR]: "Sin vendedor",
    ...Object.fromEntries(
      opcionesVendedor.map((usuario) => [usuario.id, usuario.nombre]),
    ),
  };

  const guardar = useMutacion({
    ejecutar: async (valores: ClienteFormulario) => {
      const datos = datosDeCliente(valores);
      // Se revalida contra los datos más recientes, no contra los de la pantalla.
      if (rfcEnUso(datos.rfc, await repoClientes.listarTodas(), cliente?.id)) {
        throw new ErrorDeNegocio("Ya hay un cliente con ese RFC.");
      }
      return cliente
        ? repoClientes.actualizar(cliente.id, datos)
        : repoClientes.crear({ ...datos, activo: true });
    },
    exito: cliente ? "Cliente actualizado." : "Cliente creado.",
  });

  async function enviar(valores: ClienteFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  const ayudaRfc = esRfcValido(rfc)
    ? `Persona ${ETIQUETA_TIPO_PERSONA[tipoPersonaDeRfc(rfc)].toLowerCase()}.`
    : "12 caracteres para persona moral; 13 para persona física.";

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>{cliente ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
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
              htmlFor="cliente-nombre"
              requerido
              error={errors.nombre?.message}
            >
              <Input
                id="cliente-nombre"
                aria-invalid={errors.nombre ? true : undefined}
                {...form.register("nombre")}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="RFC"
            htmlFor="cliente-rfc"
            requerido
            error={errors.rfc?.message}
            ayuda={ayudaRfc}
          >
            <Input
              id="cliente-rfc"
              className="font-mono uppercase"
              autoComplete="off"
              aria-invalid={errors.rfc ? true : undefined}
              {...form.register("rfc")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Días de crédito"
            htmlFor="cliente-dias-credito"
            requerido
            error={errors.diasCredito?.message}
            ayuda="0 es de contado."
          >
            <Input
              id="cliente-dias-credito"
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
            htmlFor="cliente-contacto"
            error={errors.contacto?.message}
          >
            <Input
              id="cliente-contacto"
              aria-invalid={errors.contacto ? true : undefined}
              {...form.register("contacto")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Teléfono"
            htmlFor="cliente-telefono"
            error={errors.telefono?.message}
          >
            <Input
              id="cliente-telefono"
              type="tel"
              aria-invalid={errors.telefono ? true : undefined}
              {...form.register("telefono")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Correo"
            htmlFor="cliente-correo"
            error={errors.correo?.message}
          >
            <Input
              id="cliente-correo"
              type="email"
              aria-invalid={errors.correo ? true : undefined}
              {...form.register("correo")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Vendedor"
            htmlFor="cliente-vendedor"
            error={errors.vendedorId?.message}
          >
            <Controller
              control={form.control}
              name="vendedorId"
              render={({ field }) => (
                <Select
                  items={itemsVendedor}
                  value={field.value}
                  onValueChange={(valor) => field.onChange(valor ?? SIN_VENDEDOR)}
                >
                  <SelectTrigger id="cliente-vendedor" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={SIN_VENDEDOR}>Sin vendedor</SelectItem>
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
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Notas"
              htmlFor="cliente-notas"
              error={errors.notas?.message}
            >
              <Textarea
                id="cliente-notas"
                placeholder="Condiciones de facturación, horarios de recepción…"
                aria-invalid={errors.notas ? true : undefined}
                {...form.register("notas")}
              />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={cliente ? "Guardar cambios" : "Crear cliente"}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
