"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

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
import { hoy } from "@/nucleo/fechas";

import { ETIQUETA_ORIGEN_DE_PROSPECTO, ORIGENES_DE_PROSPECTO } from "../dominio/campanas";
import type { Campana } from "../dominio/tipos";
import { guardarCampana } from "../datos/servicios-comisiones";

const esquemaCampana = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(1, "Escribe el nombre de la campaña.")
      .max(80, "Usa hasta 80 caracteres."),
    canal: z.enum(ORIGENES_DE_PROSPECTO),
    inicio: z.string().min(1, "Elige el inicio."),
    /** Vacío: la campaña sigue abierta. */
    fin: z.string(),
    inversion: z
      .number({ error: "Escribe la inversión; puede ser 0." })
      .min(0, "La inversión no puede ser negativa."),
  })
  .superRefine((valores, contexto) => {
    if (valores.fin && valores.fin < valores.inicio) {
      contexto.addIssue({
        code: "custom",
        path: ["fin"],
        message: "El fin no puede ser anterior al inicio.",
      });
    }
  });

type CampanaFormulario = z.infer<typeof esquemaCampana>;

const ITEMS_CANAL: Record<string, string> = { ...ETIQUETA_ORIGEN_DE_PROSPECTO };

function formularioDe(campana: Campana | undefined): CampanaFormulario {
  return campana
    ? {
        nombre: campana.nombre,
        canal: campana.canal,
        inicio: campana.inicio,
        fin: campana.fin ?? "",
        inversion: campana.inversion,
      }
    : { nombre: "", canal: "REDES", inicio: hoy(), fin: "", inversion: Number.NaN };
}

/** Alta o edición de una campaña: nombre, canal de origen, vigencia e inversión. */
export function DialogoCampana({
  abierto,
  onAbiertoChange,
  campana,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  /** Sin ella, es una campaña nueva de la sucursal activa. */
  campana: Campana | undefined;
}) {
  const form = useForm<CampanaFormulario>({
    resolver: zodResolver(esquemaCampana),
    defaultValues: formularioDe(campana),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset(formularioDe(campana));
  }, [abierto, form, campana]);

  const guardar = useMutacion({
    ejecutar: (valores: CampanaFormulario) =>
      guardarCampana(
        {
          nombre: valores.nombre,
          canal: valores.canal,
          inicio: valores.inicio,
          ...(valores.fin ? { fin: valores.fin } : {}),
          inversion: valores.inversion,
        },
        campana?.id,
      ),
    exito: (guardada) =>
      campana
        ? `Campaña ${guardada.nombre} actualizada.`
        : `Campaña ${guardada.nombre} creada.`,
  });

  async function enviar(valores: CampanaFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{campana ? "Editar campaña" : "Nueva campaña"}</DialogTitle>
          <DialogDescription>
            Los prospectos se ligan a la campaña desde su cotización.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Nombre"
            htmlFor="campana-nombre"
            requerido
            error={errors.nombre?.message}
          >
            <Input
              id="campana-nombre"
              autoComplete="off"
              aria-invalid={errors.nombre ? true : undefined}
              {...form.register("nombre")}
            />
          </CampoFormulario>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario etiqueta="Canal de origen" htmlFor="campana-canal" requerido>
              <Controller
                control={form.control}
                name="canal"
                render={({ field }) => (
                  <Select
                    items={ITEMS_CANAL}
                    value={field.value}
                    onValueChange={(valor) => {
                      const canal = ORIGENES_DE_PROSPECTO.find((o) => o === valor);
                      if (canal) field.onChange(canal);
                    }}
                  >
                    <SelectTrigger id="campana-canal" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ORIGENES_DE_PROSPECTO.map((origen) => (
                        <SelectItem key={origen} value={origen}>
                          {ETIQUETA_ORIGEN_DE_PROSPECTO[origen]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Inversión"
              htmlFor="campana-inversion"
              requerido
              error={errors.inversion?.message}
            >
              <Controller
                control={form.control}
                name="inversion"
                render={({ field }) => (
                  <CampoMoneda
                    id="campana-inversion"
                    valor={Number.isFinite(field.value) ? field.value : undefined}
                    onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                    aria-invalid={errors.inversion ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Inicio"
              htmlFor="campana-inicio"
              requerido
              error={errors.inicio?.message}
            >
              <Input
                id="campana-inicio"
                type="date"
                aria-invalid={errors.inicio ? true : undefined}
                {...form.register("inicio", { deps: ["fin"] })}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Fin"
              htmlFor="campana-fin"
              error={errors.fin?.message}
              ayuda="Opcional: sin fin, la campaña sigue abierta."
            >
              <Input
                id="campana-fin"
                type="date"
                aria-invalid={errors.fin ? true : undefined}
                {...form.register("fin")}
              />
            </CampoFormulario>
          </div>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
