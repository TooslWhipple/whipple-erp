"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";

import { registrarVisita } from "../datos/servicios-reservas";

/** Sin datos personales sensibles: ni identificación, ni foto, ni teléfono (decisión 9). */
const esquemaVisita = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "Escribe el nombre del visitante.")
    .max(80, "Usa hasta 80 caracteres."),
  empresa: z.string().trim().max(80, "Usa hasta 80 caracteres."),
  anfitrion: z
    .string()
    .trim()
    .min(1, "Escribe a quién visita.")
    .max(80, "Usa hasta 80 caracteres."),
  motivo: z
    .string()
    .trim()
    .min(1, "Escribe el motivo de la visita.")
    .max(120, "Usa hasta 120 caracteres."),
  gafete: z.string().trim().max(12, "Usa hasta 12 caracteres."),
});

type VisitaFormulario = z.infer<typeof esquemaVisita>;

const VISITA_VACIA: VisitaFormulario = {
  nombre: "",
  empresa: "",
  anfitrion: "",
  motivo: "",
  gafete: "",
};

/** «Registrar visita»: la llegada queda con la hora del momento. */
export function DialogoVisita({
  abierto,
  onAbiertoChange,
  sedeId,
  sedeNombre,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  sedeId: string;
  sedeNombre: string;
}) {
  const form = useForm<VisitaFormulario>({
    resolver: zodResolver(esquemaVisita),
    defaultValues: VISITA_VACIA,
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset(VISITA_VACIA);
  }, [abierto, form]);

  const registrar = useMutacion({
    ejecutar: (valores: VisitaFormulario) => registrarVisita({ ...valores, sedeId }),
    exito: (visita) => `Llegada de ${visita.nombre} registrada.`,
  });

  async function enviar(valores: VisitaFormulario) {
    const resultado = await registrar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  const campos: {
    nombre: keyof VisitaFormulario;
    etiqueta: string;
    requerido?: boolean;
    ayuda?: string;
  }[] = [
    { nombre: "nombre", etiqueta: "Nombre del visitante", requerido: true },
    { nombre: "empresa", etiqueta: "Empresa" },
    {
      nombre: "anfitrion",
      etiqueta: "A quién visita",
      requerido: true,
      ayuda: "La persona u oficina que lo recibe.",
    },
    { nombre: "motivo", etiqueta: "Motivo", requerido: true },
    { nombre: "gafete", etiqueta: "Número de gafete" },
  ];

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar visita</DialogTitle>
          <DialogDescription>
            {`Llegada a ${sedeNombre}. No se capturan identificaciones ni fotos.`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          {campos.map((campo) => (
            <CampoFormulario
              key={campo.nombre}
              etiqueta={campo.etiqueta}
              htmlFor={`visita-${campo.nombre}`}
              requerido={campo.requerido}
              error={errors[campo.nombre]?.message}
              ayuda={campo.ayuda}
            >
              <Input
                id={`visita-${campo.nombre}`}
                aria-invalid={errors[campo.nombre] ? true : undefined}
                {...form.register(campo.nombre)}
              />
            </CampoFormulario>
          ))}
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={registrar.pendiente}
            textoGuardar="Registrar llegada"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
