"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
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
import type { Cliente } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";

import {
  ETIQUETA_TIPO_SOLICITUD,
  type SolicitudDeCredito,
  type TipoSolicitud,
} from "../dominio/solicitudes-credito";
import { guardarSolicitud } from "../datos/servicios-solicitudes";
import {
  entradaDeSolicitud,
  esquemaSolicitud,
  formularioDeSolicitud,
  solicitudVacia,
  type SolicitudFormulario,
} from "./esquemas";

const OPCIONES_TIPO: { valor: TipoSolicitud; etiqueta: string }[] = [
  { valor: "NUEVO", etiqueta: "Cliente nuevo" },
  { valor: "AMPLIACION", etiqueta: ETIQUETA_TIPO_SOLICITUD.AMPLIACION },
];

/**
 * Alta o edición de una solicitud en borrador: de un cliente nuevo o de una
 * ampliación de un cliente existente (que toma su nombre, RFC y contacto).
 * Se guarda aunque falten datos; se exigen al enviar a revisión.
 */
export function DialogoSolicitud({
  abierto,
  onAbiertoChange,
  solicitud,
  clientes,
  onGuardada,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  solicitud?: SolicitudDeCredito;
  clientes: readonly Cliente[];
  onGuardada?: (solicitud: SolicitudDeCredito) => void;
}) {
  const form = useForm<SolicitudFormulario>({
    resolver: zodResolver(esquemaSolicitud),
    defaultValues: solicitud ? formularioDeSolicitud(solicitud) : solicitudVacia(),
  });
  const { errors } = form.formState;
  const tipo = useWatch({ control: form.control, name: "tipo" });

  useEffect(() => {
    if (abierto) {
      form.reset(solicitud ? formularioDeSolicitud(solicitud) : solicitudVacia());
    }
  }, [abierto, solicitud, form]);

  const guardar = useMutacion({
    ejecutar: (valores: SolicitudFormulario) =>
      guardarSolicitud(entradaDeSolicitud(valores, solicitud?.id)),
    exito: (guardada) => `Solicitud ${guardada.folio} guardada como borrador.`,
  });

  async function enviar(valores: SolicitudFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
      onGuardada?.(resultado.salida);
    }
  }

  /** Una ampliación toma los datos del cliente elegido. */
  function elegirCliente(clienteId: string) {
    const cliente = clientes.find((c) => c.id === clienteId);
    form.setValue("clienteId", clienteId, { shouldValidate: true });
    if (cliente) {
      form.setValue("nombre", cliente.nombre);
      form.setValue("rfc", cliente.rfc);
      form.setValue("telefono", cliente.telefono ?? "");
      form.setValue("correo", cliente.correo ?? "");
    }
  }

  const opcionesCliente = clientes
    .filter((cliente) => cliente.activo)
    .map((cliente) => ({
      valor: cliente.id,
      etiqueta: cliente.nombre,
      descripcion: cliente.rfc,
    }));

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>
            {solicitud ? `Editar ${solicitud.folio}` : "Nueva solicitud de crédito"}
          </DialogTitle>
          <DialogDescription>
            Queda como borrador. Al enviarla a revisión se valida la identidad y se
            sugiere la línea.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="flex flex-col gap-4"
        >
          {solicitud ? null : (
            <Controller
              control={form.control}
              name="tipo"
              render={({ field }) => (
                <SegmentedControl<TipoSolicitud>
                  etiqueta="Tipo de solicitud"
                  opciones={OPCIONES_TIPO}
                  valor={field.value}
                  onChange={(valor) => {
                    field.onChange(valor);
                    if (valor === "NUEVO") form.setValue("clienteId", "");
                  }}
                />
              )}
            />
          )}
          {tipo === "AMPLIACION" ? (
            <CampoFormulario
              etiqueta="Cliente"
              htmlFor="solicitud-cliente"
              requerido
              error={errors.clienteId?.message}
            >
              <Controller
                control={form.control}
                name="clienteId"
                render={({ field, fieldState }) => (
                  <SelectorBuscable
                    id="solicitud-cliente"
                    opciones={opcionesCliente}
                    valor={field.value || undefined}
                    onChange={elegirCliente}
                    marcador="Busca un cliente"
                    aria-invalid={fieldState.error ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          ) : null}
          <CampoFormulario
            etiqueta="Nombre o razón social"
            htmlFor="solicitud-nombre"
            requerido
            error={errors.nombre?.message}
          >
            <Input id="solicitud-nombre" {...form.register("nombre")} />
          </CampoFormulario>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="RFC"
              htmlFor="solicitud-rfc"
              error={errors.rfc?.message}
            >
              <Input id="solicitud-rfc" className="uppercase" {...form.register("rfc")} />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Teléfono"
              htmlFor="solicitud-telefono"
              error={errors.telefono?.message}
            >
              <Input id="solicitud-telefono" type="tel" {...form.register("telefono")} />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Correo"
            htmlFor="solicitud-correo"
            error={errors.correo?.message}
          >
            <Input id="solicitud-correo" type="email" {...form.register("correo")} />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Domicilio"
            htmlFor="solicitud-domicilio"
            error={errors.domicilio?.message}
          >
            <Input id="solicitud-domicilio" {...form.register("domicilio")} />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Ventas mensuales estimadas"
            htmlFor="solicitud-ventas"
            ayuda="Base de la línea sugerida: se multiplica por un factor según el score de buró."
            error={errors.ventasMensuales?.message}
          >
            <Controller
              control={form.control}
              name="ventasMensuales"
              render={({ field, fieldState }) => (
                <CampoMoneda
                  id="solicitud-ventas"
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  aria-invalid={fieldState.error ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
            textoGuardar="Guardar borrador"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
