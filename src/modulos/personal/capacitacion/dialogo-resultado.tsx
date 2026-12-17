"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  ListaDesplegable,
  type OpcionLista,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";

import { registrarResultado } from "../datos/servicios";
import {
  CAUSAS,
  ETIQUETA_CAUSA,
  ETIQUETA_RESULTADO,
  RESULTADOS,
} from "../dominio/cumplimiento";
import type { CausaDeIncumplimiento, ResultadoDeParticipacion } from "../dominio/tipos";
import {
  RESULTADO_VACIO,
  causaDeFormulario,
  esquemaResultado,
  type ResultadoFormulario,
} from "./esquemas";
import type { FilaParticipacion } from "./agregados";

const OPCIONES_RESULTADO: readonly OpcionLista<ResultadoDeParticipacion>[] =
  RESULTADOS.map((resultado) => ({
    valor: resultado,
    etiqueta: ETIQUETA_RESULTADO[resultado],
  }));

const OPCIONES_CAUSA: readonly OpcionLista<CausaDeIncumplimiento | "">[] = [
  { valor: "", etiqueta: "Elige la causa" },
  ...CAUSAS.map((causa) => ({ valor: causa, etiqueta: ETIQUETA_CAUSA[causa] })),
];

/**
 * Registrar el resultado de una participación (paso 10 del sub-plan 16b):
 * cumplió sí o no y, si no, la causa obligatoria. Quien lo usa lo monta al
 * abrirlo.
 */
export function DialogoResultado({
  fila,
  onCerrar,
}: {
  fila: FilaParticipacion;
  onCerrar: () => void;
}) {
  const form = useForm<ResultadoFormulario>({
    resolver: zodResolver(esquemaResultado),
    defaultValues: RESULTADO_VACIO,
  });
  const { errors, isSubmitted } = form.formState;
  const resultado = useWatch({ control: form.control, name: "resultado" });

  const registrar = useMutacion({
    ejecutar: registrarResultado,
    exito: `Se registró el resultado de «${fila.curso}» de ${fila.empleado}.`,
  });

  async function enviar(valores: ResultadoFormulario) {
    const respuesta = await registrar.ejecutar({
      id: fila.participacion.id,
      resultado: valores.resultado,
      causa: causaDeFormulario(valores),
    });
    if (respuesta.ok) onCerrar();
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
          <DialogTitle>Registrar resultado</DialogTitle>
          <DialogDescription>
            {fila.empleado} · {fila.curso} ·{" "}
            {formatFecha(fila.participacion.programadaPara)}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <Controller
            control={form.control}
            name="resultado"
            render={({ field }) => (
              <ListaDesplegable
                id="resultado-cumplio"
                etiqueta="¿Se cumplió?"
                opciones={OPCIONES_RESULTADO}
                valor={field.value}
                onChange={(nuevo) => {
                  field.onChange(nuevo);
                  if (nuevo === "CUMPLIDA") {
                    form.setValue("causa", "", { shouldValidate: isSubmitted });
                  }
                }}
              />
            )}
          />
          <div className="flex flex-col gap-1.5">
            <Controller
              control={form.control}
              name="causa"
              render={({ field }) => (
                <ListaDesplegable
                  id="resultado-causa"
                  etiqueta="Causa"
                  opciones={OPCIONES_CAUSA}
                  valor={field.value}
                  onChange={field.onChange}
                  motivo={
                    resultado === "CUMPLIDA"
                      ? "La causa solo se pide si no se cumplió."
                      : undefined
                  }
                />
              )}
            />
            {errors.causa ? (
              <p role="alert" className="text-xs text-peligro">
                {errors.causa.message}
              </p>
            ) : null}
          </div>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={registrar.pendiente}
            textoGuardar="Registrar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
