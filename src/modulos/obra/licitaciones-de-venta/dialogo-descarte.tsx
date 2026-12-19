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

import { decidirLicitacion } from "../datos/servicios-licitaciones-de-venta";
import type { LicitacionDeVenta } from "../dominio/licitaciones-de-venta";
import { MAXIMO_DE_NOTA, esquemaDescarte, type DescarteFormulario } from "./esquemas";

/**
 * Descartar una licitación con su motivo. Que el motivo no venga vacío lo
 * decide la regla del servicio; su error se muestra en el campo sin cerrar.
 */
export function DialogoDescarte({
  abierto,
  onAbiertoChange,
  licitacion,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  licitacion: LicitacionDeVenta;
}) {
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Descartar {licitacion.folio}</DialogTitle>
          <DialogDescription>
            La licitación queda descartada y ya no admite otra decisión. El motivo queda
            en la bitácora.
          </DialogDescription>
        </DialogHeader>
        {abierto ? (
          <FormularioDescarte
            licitacion={licitacion}
            onListo={() => onAbiertoChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** Nace con cada apertura: el motivo empieza vacío. */
function FormularioDescarte({
  licitacion,
  onListo,
}: {
  licitacion: LicitacionDeVenta;
  onListo: () => void;
}) {
  const form = useForm<DescarteFormulario>({
    resolver: zodResolver(esquemaDescarte),
    defaultValues: { motivo: "" },
  });
  const { errors } = form.formState;
  const descartar = useMutacion({
    ejecutar: ({ motivo }: DescarteFormulario) =>
      decidirLicitacion(licitacion.id, "DESCARTAR", { nota: motivo }),
    exito: (descartada) => `Licitación ${descartada.folio} descartada.`,
  });

  async function enviar(valores: DescarteFormulario) {
    const resultado = await descartar.ejecutar(valores);
    if (resultado.ok) onListo();
    else form.setError("motivo", { message: resultado.error.message });
  }

  return (
    <form noValidate className="grid gap-4" onSubmit={form.handleSubmit(enviar)}>
      <CampoFormulario
        etiqueta="Motivo del descarte"
        htmlFor="descarte-motivo"
        requerido
        error={errors.motivo?.message}
        ayuda={`Hasta ${MAXIMO_DE_NOTA} caracteres.`}
      >
        <Textarea
          id="descarte-motivo"
          placeholder="Por qué no conviene participar"
          aria-invalid={errors.motivo ? true : undefined}
          {...form.register("motivo")}
        />
      </CampoFormulario>
      <AccionesFormulario
        onCancelar={onListo}
        pendiente={descartar.pendiente}
        textoGuardar="Descartar"
      />
    </form>
  );
}
