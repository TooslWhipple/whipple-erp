"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  SegmentedControl,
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
import { useMutacion } from "@/nucleo/datos/hooks";
import type { Usuario } from "@/nucleo/sesion/tipos";

import { guardarObligacion } from "../datos/servicios";
import { ETIQUETA_PERIODICIDAD } from "../dominio/cumplimiento";
import type { Obligacion, Periodicidad } from "../dominio/tipos";
import {
  esquemaObligacion,
  formularioDeObligacion,
  obligacionVacia,
  type ObligacionFormulario,
  type ObligacionValidada,
} from "./esquemas";

const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

const ITEMS_MES = Object.fromEntries(
  MESES.map((nombre, indice) => [String(indice + 1), nombre]),
);

const OPCIONES_PERIODICIDAD = (["MENSUAL", "ANUAL"] as const).map((valor) => ({
  valor,
  etiqueta: ETIQUETA_PERIODICIDAD[valor],
}));

/**
 * Alta y edición de una obligación fiscal: nombre, periodicidad, día límite,
 * días de gracia, responsable y, solo en las anuales, el mes límite.
 */
export function DialogoObligacion({
  abierto,
  onAbiertoChange,
  obligacion,
  usuarios,
  responsablePorOmision,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  obligacion?: Obligacion;
  usuarios: readonly Usuario[];
  responsablePorOmision: string;
}) {
  const form = useForm<ObligacionFormulario, unknown, ObligacionValidada>({
    resolver: zodResolver(esquemaObligacion),
    defaultValues: obligacion
      ? formularioDeObligacion(obligacion)
      : obligacionVacia(responsablePorOmision),
  });
  const { errors } = form.formState;
  const periodicidad = useWatch({ control: form.control, name: "periodicidad" });

  useEffect(() => {
    if (abierto) {
      form.reset(
        obligacion
          ? formularioDeObligacion(obligacion)
          : obligacionVacia(responsablePorOmision),
      );
    }
  }, [abierto, obligacion, responsablePorOmision, form]);

  const guardar = useMutacion({
    ejecutar: (valores: ObligacionValidada) =>
      guardarObligacion({ ...valores, id: obligacion?.id }),
    exito: obligacion ? "Obligación actualizada." : "Obligación creada.",
  });

  async function enviar(valores: ObligacionValidada) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  const itemsUsuario = Object.fromEntries(
    usuarios.map((usuario) => [usuario.id, `${usuario.nombre} · ${usuario.cargo}`]),
  );

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>
            {obligacion ? "Editar obligación" : "Nueva obligación"}
          </DialogTitle>
          <DialogDescription>
            Una mensual vence el mes siguiente a su periodo; una anual, en su mes límite
            del año siguiente.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Nombre"
            htmlFor="obligacion-nombre"
            requerido
            error={errors.nombre?.message}
          >
            <Input
              id="obligacion-nombre"
              aria-invalid={errors.nombre ? true : undefined}
              {...form.register("nombre")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Periodicidad"
            htmlFor="obligacion-periodicidad"
            requerido
          >
            <div id="obligacion-periodicidad">
              <Controller
                control={form.control}
                name="periodicidad"
                render={({ field }) => (
                  <SegmentedControl<Periodicidad>
                    etiqueta="Periodicidad"
                    opciones={OPCIONES_PERIODICIDAD}
                    valor={field.value}
                    onChange={(valor) => {
                      field.onChange(valor);
                      if (valor === "MENSUAL") {
                        form.setValue("mesLimite", null);
                        form.clearErrors("mesLimite");
                      }
                    }}
                  />
                )}
              />
            </div>
          </CampoFormulario>
          <div className="grid gap-4 sm:grid-cols-3">
            {periodicidad === "ANUAL" ? (
              <CampoFormulario
                etiqueta="Mes límite"
                htmlFor="obligacion-mes"
                requerido
                error={errors.mesLimite?.message}
              >
                <Controller
                  control={form.control}
                  name="mesLimite"
                  render={({ field }) => (
                    <Select
                      items={ITEMS_MES}
                      value={field.value === null ? null : String(field.value)}
                      onValueChange={(valor) =>
                        field.onChange(valor === null ? null : Number(valor))
                      }
                    >
                      <SelectTrigger
                        id="obligacion-mes"
                        className="w-full"
                        aria-invalid={errors.mesLimite ? true : undefined}
                      >
                        <SelectValue placeholder="Elige el mes" />
                      </SelectTrigger>
                      <SelectContent>
                        {MESES.map((nombre, indice) => (
                          <SelectItem key={nombre} value={String(indice + 1)}>
                            {nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </CampoFormulario>
            ) : null}
            <CampoFormulario
              etiqueta="Día límite"
              htmlFor="obligacion-dia"
              requerido
              error={errors.diaLimite?.message}
              ayuda="Si el mes es más corto, vence el último día."
            >
              <Input
                id="obligacion-dia"
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                aria-invalid={errors.diaLimite ? true : undefined}
                {...form.register("diaLimite", { valueAsNumber: true })}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Días de gracia"
              htmlFor="obligacion-gracia"
              requerido
              error={errors.diasGracia?.message}
              ayuda="Días hábiles."
            >
              <Input
                id="obligacion-gracia"
                type="number"
                inputMode="numeric"
                min={0}
                max={30}
                aria-invalid={errors.diasGracia ? true : undefined}
                {...form.register("diasGracia", { valueAsNumber: true })}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Responsable"
            htmlFor="obligacion-responsable"
            requerido
            error={errors.responsableId?.message}
          >
            <Controller
              control={form.control}
              name="responsableId"
              render={({ field }) => (
                <Select
                  items={itemsUsuario}
                  value={field.value || null}
                  onValueChange={(valor) =>
                    field.onChange(valor === null ? "" : String(valor))
                  }
                >
                  <SelectTrigger
                    id="obligacion-responsable"
                    className="w-full"
                    aria-invalid={errors.responsableId ? true : undefined}
                  >
                    <SelectValue placeholder="Elige al responsable" />
                  </SelectTrigger>
                  <SelectContent>
                    {usuarios.map((usuario) => (
                      <SelectItem key={usuario.id} value={usuario.id}>
                        {itemsUsuario[usuario.id]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
            textoGuardar={obligacion ? "Guardar cambios" : "Crear obligación"}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
