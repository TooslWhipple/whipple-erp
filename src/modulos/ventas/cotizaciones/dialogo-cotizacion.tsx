"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  SegmentedControl,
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
import { Textarea } from "@/components/ui/textarea";
import type { Cliente, Producto } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import type { Usuario } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";

import { guardarCotizacion } from "../datos/servicios";
import type { Cotizacion, Prospecto } from "../dominio/tipos";
import { EditorPartidas } from "./editor-partidas";
import {
  cotizacionVacia,
  datosDeCotizacion,
  esquemaCotizacion,
  formularioDeCotizacion,
  type CotizacionFormulario,
  type Destinatario,
} from "./esquemas";

/** Alta y edición de un borrador de cotización. `cotizacion` indefinida es un alta. */
export function DialogoCotizacion({
  abierto,
  onAbiertoChange,
  cotizacion,
  clientes,
  prospectos,
  productos,
  vendedores,
  vendedorPorOmision,
  puedeElegirVendedor,
  hoy,
  clienteIdInicial,
  onGuardada,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cotizacion?: Cotizacion;
  /** Clientes activos. */
  clientes: readonly Cliente[];
  /** Prospectos abiertos que ve el usuario. */
  prospectos: readonly Prospecto[];
  /** Productos vendibles: activos y en MXN. */
  productos: readonly Producto[];
  vendedores: readonly Usuario[];
  vendedorPorOmision: string;
  puedeElegirVendedor: boolean;
  hoy: FechaISO;
  /** En un alta, el cliente que ya viene elegido (por ejemplo, desde la ficha 360). */
  clienteIdInicial?: string;
  onGuardada?: (cotizacion: Cotizacion) => void;
}) {
  const form = useForm<CotizacionFormulario>({
    resolver: zodResolver(esquemaCotizacion),
    defaultValues: cotizacion
      ? formularioDeCotizacion(cotizacion)
      : cotizacionVacia(hoy, vendedorPorOmision, clienteIdInicial),
  });
  const { errors } = form.formState;
  const destinatario = useWatch({ control: form.control, name: "destinatario" });
  const tasaIva = useWatch({ control: form.control, name: "tasaIva" });

  useEffect(() => {
    if (abierto) {
      form.reset(
        cotizacion
          ? formularioDeCotizacion(cotizacion)
          : cotizacionVacia(hoy, vendedorPorOmision, clienteIdInicial),
      );
    }
  }, [abierto, cotizacion, hoy, vendedorPorOmision, clienteIdInicial, form]);

  const guardar = useMutacion({
    ejecutar: (valores: CotizacionFormulario) =>
      guardarCotizacion(datosDeCotizacion(valores), cotizacion?.id),
    exito: (salida) =>
      cotizacion ? "Cotización actualizada." : `Cotización ${salida.folio} creada.`,
  });

  async function enviar(valores: CotizacionFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
      onGuardada?.(resultado.salida);
    }
  }

  const opcionesVendedor = vendedores.filter(
    (usuario) => usuario.activo || usuario.id === cotizacion?.vendedorId,
  );

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>
            {cotizacion ? `Editar ${cotizacion.folio}` : "Nueva cotización"}
          </DialogTitle>
          <DialogDescription>
            Se guarda como borrador; la envías desde su detalle. Importes en MXN.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <Controller
              control={form.control}
              name="destinatario"
              render={({ field }) => (
                <SegmentedControl<Destinatario>
                  etiqueta="Destinatario"
                  valor={field.value}
                  onChange={field.onChange}
                  opciones={[
                    { valor: "cliente", etiqueta: "Cliente" },
                    { valor: "prospecto", etiqueta: "Prospecto" },
                  ]}
                />
              )}
            />
          </div>
          {destinatario === "cliente" ? (
            <CampoFormulario
              etiqueta="Cliente"
              htmlFor="cotizacion-cliente"
              requerido
              error={errors.clienteId?.message}
            >
              <Controller
                control={form.control}
                name="clienteId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="cotizacion-cliente"
                    opciones={clientes.map((c) => ({
                      valor: c.id,
                      etiqueta: c.nombre,
                      descripcion: c.rfc,
                    }))}
                    valor={field.value || undefined}
                    onChange={field.onChange}
                    marcador="Buscar cliente"
                    aria-invalid={errors.clienteId ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          ) : (
            <CampoFormulario
              etiqueta="Prospecto"
              htmlFor="cotizacion-prospecto"
              requerido
              error={errors.prospectoId?.message}
              ayuda="Para crear el pedido tendrás que ligarla a un cliente."
            >
              <Controller
                control={form.control}
                name="prospectoId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="cotizacion-prospecto"
                    opciones={prospectos.map((p) => ({
                      valor: p.id,
                      etiqueta: p.empresa,
                      descripcion: p.contacto,
                    }))}
                    valor={field.value || undefined}
                    onChange={field.onChange}
                    marcador="Buscar prospecto"
                    aria-invalid={errors.prospectoId ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          )}
          {puedeElegirVendedor ? (
            <CampoFormulario
              etiqueta="Vendedor"
              htmlFor="cotizacion-vendedor"
              requerido
              error={errors.vendedorId?.message}
            >
              <Controller
                control={form.control}
                name="vendedorId"
                render={({ field }) => (
                  <Select
                    items={Object.fromEntries(
                      opcionesVendedor.map((u) => [u.id, u.nombre]),
                    )}
                    value={field.value}
                    onValueChange={(valor) => valor && field.onChange(valor)}
                  >
                    <SelectTrigger id="cotizacion-vendedor" className="w-full">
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
          ) : (
            <span aria-hidden className="max-sm:hidden" />
          )}
          <CampoFormulario
            etiqueta="Fecha"
            htmlFor="cotizacion-fecha"
            requerido
            error={errors.fecha?.message}
          >
            <Input
              id="cotizacion-fecha"
              type="date"
              aria-invalid={errors.fecha ? true : undefined}
              {...form.register("fecha")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Vigencia"
            htmlFor="cotizacion-vigencia"
            requerido
            error={errors.vigencia?.message}
            ayuda="Por omisión, 15 días."
          >
            <Input
              id="cotizacion-vigencia"
              type="date"
              aria-invalid={errors.vigencia ? true : undefined}
              {...form.register("vigencia")}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <Controller
              control={form.control}
              name="partidas"
              render={({ field }) => (
                <EditorPartidas
                  partidas={field.value}
                  onChange={field.onChange}
                  tasaIva={tasaIva}
                  onTasaIvaChange={(tasa) => form.setValue("tasaIva", tasa)}
                  productos={productos}
                  errores={errors.partidas}
                />
              )}
            />
          </div>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Notas"
              htmlFor="cotizacion-notas"
              error={errors.notas?.message}
            >
              <Textarea
                id="cotizacion-notas"
                placeholder="Condiciones de pago, tiempos de entrega…"
                aria-invalid={errors.notas ? true : undefined}
                {...form.register("notas")}
              />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={cotizacion ? "Guardar cambios" : "Crear cotización"}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
