"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  ListaDesplegable,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { ahora, sumarDias } from "@/nucleo/fechas";
import { formatFecha } from "@/nucleo/formato";

import { agendarCita } from "../datos/servicios";
import { DIAS_MAXIMOS_PARA_AGENDAR, horariosDisponibles } from "../dominio/citas";
import type { DatosDeSalud } from "../dominio/tipos";
import {
  AGENDAR_VACIO,
  MINIMO_MOTIVO,
  entradaDeCita,
  esquemaAgendar,
  type AgendarFormulario,
} from "./esquemas";

/**
 * «Agendar cita» (decisión 4 del sub-plan 20b): médico, fecha de hoy a 30 días,
 * uno de los horarios libres y el motivo. Se monta al abrirse, así siempre
 * empieza vacío; cambiar de médico o de fecha limpia la hora elegida.
 */
export function DialogoAgendar({
  datos,
  hoy,
  onCerrar,
}: {
  datos: DatosDeSalud;
  hoy: string;
  onCerrar: () => void;
}) {
  const form = useForm<AgendarFormulario>({
    resolver: zodResolver(esquemaAgendar),
    defaultValues: AGENDAR_VACIO,
  });
  const { errors } = form.formState;
  const medicoId = useWatch({ control: form.control, name: "medicoId" });
  const fecha = useWatch({ control: form.control, name: "fecha" });
  const hora = useWatch({ control: form.control, name: "hora" });
  const medico = datos.medicos.find((m) => m.id === medicoId);
  const horarios =
    medico && fecha ? horariosDisponibles(medico, datos.ocupados, fecha, ahora()) : [];

  const agendar = useMutacion({
    ejecutar: (valores: AgendarFormulario) =>
      agendarCita(datos.paciente.id, entradaDeCita(valores)),
    exito: (cita) => `Cita agendada el ${formatFecha(cita.fecha)} a las ${cita.hora}.`,
  });

  async function enviar(valores: AgendarFormulario) {
    const resultado = await agendar.ejecutar(valores);
    if (resultado.ok) onCerrar();
  }

  return (
    <Dialog
      open
      onOpenChange={(abierto) => {
        if (!abierto) onCerrar();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Agendar cita</DialogTitle>
          <DialogDescription>
            Elige tu médico, el día y uno de sus horarios libres.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Controller
              control={form.control}
              name="medicoId"
              render={({ field }) => (
                <ListaDesplegable
                  id="cita-medico"
                  etiqueta="Médico *"
                  opciones={[
                    { valor: "", etiqueta: "Elige un médico" },
                    ...datos.medicos.map((m) => ({
                      valor: m.id,
                      etiqueta: `${m.nombre} · ${m.especialidad}`,
                    })),
                  ]}
                  valor={field.value}
                  onChange={(valor) => {
                    field.onChange(valor);
                    form.setValue("hora", "");
                  }}
                />
              )}
            />
            {errors.medicoId ? (
              <p role="alert" className="text-xs text-peligro">
                {errors.medicoId.message}
              </p>
            ) : null}
          </div>
          <CampoFormulario
            etiqueta="Fecha"
            htmlFor="cita-fecha"
            requerido
            error={errors.fecha?.message}
          >
            <Input
              id="cita-fecha"
              type="date"
              min={hoy}
              max={sumarDias(hoy, DIAS_MAXIMOS_PARA_AGENDAR)}
              aria-invalid={errors.fecha ? true : undefined}
              {...form.register("fecha", { onChange: () => form.setValue("hora", "") })}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Horario"
            htmlFor="cita-hora"
            requerido
            error={errors.hora?.message}
          >
            {!medico || !fecha ? (
              <p id="cita-hora" className="text-xs text-texto-secundario">
                Elige médico y fecha para ver los horarios.
              </p>
            ) : horarios.length === 0 ? (
              <p id="cita-hora" className="text-xs text-texto-secundario">
                Ese día no hay horarios con este médico: elige otra fecha
              </p>
            ) : (
              <div
                id="cita-hora"
                role="group"
                aria-label="Horarios disponibles"
                className="flex flex-wrap gap-2"
              >
                {horarios.map((horario) => (
                  <Button
                    key={horario}
                    type="button"
                    size="sm"
                    variant={horario === hora ? "default" : "outline"}
                    aria-pressed={horario === hora}
                    onClick={() =>
                      form.setValue("hora", horario, { shouldValidate: true })
                    }
                  >
                    {horario}
                  </Button>
                ))}
              </div>
            )}
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Motivo"
            htmlFor="cita-motivo"
            requerido
            error={errors.motivo?.message}
            ayuda={`Al menos ${MINIMO_MOTIVO} caracteres.`}
          >
            <Textarea
              id="cita-motivo"
              rows={3}
              aria-invalid={errors.motivo ? true : undefined}
              {...form.register("motivo")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={agendar.pendiente}
            textoGuardar="Agendar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
