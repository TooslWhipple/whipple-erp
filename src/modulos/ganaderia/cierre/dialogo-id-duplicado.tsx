"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatCantidad } from "@/nucleo/formato";

import { resolverIdDuplicado } from "../datos/servicios-cierre";
import type { CicloDeEngorda } from "../dominio/tipos";
import {
  esquemaDeIdDuplicado,
  LARGO_MAXIMO_DE_NOTA,
  type IdDuplicadoFormulario,
} from "./esquemas";

/**
 * Resolver el ID duplicado de un ciclo (decisión 6 del sub-plan 19b): pide
 * una nota obligatoria que explique cómo se resolvió; el servicio deja los
 * IDs duplicados en cero y guarda la nota. Quien lo usa lo monta al abrirlo.
 */
export function DialogoIdDuplicado({
  ciclo,
  corral,
  onCerrar,
}: {
  ciclo: CicloDeEngorda;
  corral: string;
  onCerrar: () => void;
}) {
  const form = useForm<IdDuplicadoFormulario>({
    resolver: zodResolver(esquemaDeIdDuplicado),
    defaultValues: { nota: "" },
  });
  const { errors } = form.formState;

  const guardar = useMutacion({
    ejecutar: (valores: IdDuplicadoFormulario) =>
      resolverIdDuplicado(ciclo.id, valores.nota),
    exito: () => `Se resolvió el ID duplicado del corral ${corral}.`,
  });

  async function enviar(valores: IdDuplicadoFormulario) {
    const resultado = await guardar.ejecutar(valores);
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
          <DialogTitle>Resolver ID duplicado</DialogTitle>
          <DialogDescription>
            Corral {corral}, ciclo {ciclo.folio}:{" "}
            {formatCantidad(ciclo.idsDuplicados, "ID duplicado", "IDs duplicados")}.
            Explica cómo se resolvió; la nota queda en el ciclo.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Nota"
            htmlFor="id-duplicado-nota"
            requerido
            error={errors.nota?.message}
            ayuda={`Hasta ${formatCantidad(LARGO_MAXIMO_DE_NOTA, "carácter", "caracteres")}.`}
          >
            <Textarea
              id="id-duplicado-nota"
              rows={3}
              maxLength={LARGO_MAXIMO_DE_NOTA}
              aria-invalid={errors.nota ? true : undefined}
              {...form.register("nota")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={guardar.pendiente}
            textoGuardar="Resolver"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
