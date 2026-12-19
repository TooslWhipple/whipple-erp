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

import {
  ETIQUETA_CUANDO,
  ETIQUETA_MODO_REGLA,
  ETIQUETA_TIPO_REGLA,
  PORCENTAJE_FIJO_MAXIMO,
  PUNTOS_MAXIMOS,
  TIPOS_REGLA,
  describirRegla,
} from "../dominio/precios";
import type { CuandoAplica, ModoRegla, ReglaActualizacion } from "../dominio/tipos";
import {
  esquemaRegla,
  formularioDeRegla,
  reglaDeFormulario,
  type ReglaFormulario,
} from "./esquemas";

const OPCIONES_MODO: readonly { valor: ModoRegla; etiqueta: string }[] = [
  { valor: "AUTOMATICO", etiqueta: ETIQUETA_MODO_REGLA.AUTOMATICO },
  { valor: "SEMIAUTOMATICO", etiqueta: ETIQUETA_MODO_REGLA.SEMIAUTOMATICO },
];

const OPCIONES_CUANDO: readonly { valor: CuandoAplica; etiqueta: string }[] = [
  { valor: "ENERO", etiqueta: ETIQUETA_CUANDO.ENERO },
  { valor: "ANIVERSARIO", etiqueta: ETIQUETA_CUANDO.ANIVERSARIO },
];

/**
 * Editor de una regla de actualización (la propia de un local o la de una
 * plaza): tipo con su parámetro, modo y cuándo se aplica. `onGuardar` devuelve
 * si se guardó, para cerrar el diálogo solo entonces.
 */
export function EditorRegla({
  titulo,
  descripcion,
  regla,
  abierto,
  onAbiertoChange,
  onGuardar,
  pendiente,
}: {
  titulo: string;
  descripcion: string;
  regla: ReglaActualizacion;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  onGuardar: (regla: ReglaActualizacion) => Promise<boolean>;
  pendiente: boolean;
}) {
  const form = useForm<ReglaFormulario>({
    resolver: zodResolver(esquemaRegla),
    defaultValues: formularioDeRegla(regla),
  });
  const { errors } = form.formState;
  const valores = useWatch({ control: form.control });
  const tipo = useWatch({ control: form.control, name: "tipo" });
  const vistaPrevia = esquemaRegla.safeParse(valores);

  useEffect(() => {
    if (abierto) form.reset(formularioDeRegla(regla));
  }, [abierto, form, regla]);

  async function enviar(datos: ReglaFormulario) {
    if (await onGuardar(reglaDeFormulario(datos))) onAbiertoChange(false);
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descripcion}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario etiqueta="Tipo de incremento" htmlFor="regla-tipo" requerido>
              <Controller
                control={form.control}
                name="tipo"
                render={({ field }) => (
                  <Select
                    items={ETIQUETA_TIPO_REGLA}
                    value={field.value}
                    onValueChange={(valor) => {
                      const elegido = TIPOS_REGLA.find((t) => t === valor);
                      if (elegido) field.onChange(elegido);
                    }}
                  >
                    <SelectTrigger id="regla-tipo" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TIPOS_REGLA.map((t) => (
                        <SelectItem key={t} value={t}>
                          {ETIQUETA_TIPO_REGLA[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
            {tipo === "INPC_PTS" ? (
              <CampoFormulario
                etiqueta="Puntos sobre el INPC"
                htmlFor="regla-puntos"
                requerido
                error={errors.puntos?.message}
                ayuda={`De más de 0 a ${PUNTOS_MAXIMOS} puntos.`}
              >
                <Input
                  id="regla-puntos"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  aria-invalid={errors.puntos ? true : undefined}
                  {...form.register("puntos", { valueAsNumber: true })}
                />
              </CampoFormulario>
            ) : null}
            {tipo === "VALOR_FIJO" ? (
              <CampoFormulario
                etiqueta="Porcentaje anual"
                htmlFor="regla-porcentaje"
                requerido
                error={errors.porcentajeFijo?.message}
                ayuda={`De más de 0 a ${PORCENTAJE_FIJO_MAXIMO}%.`}
              >
                <Input
                  id="regla-porcentaje"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  aria-invalid={errors.porcentajeFijo ? true : undefined}
                  {...form.register("porcentajeFijo", { valueAsNumber: true })}
                />
              </CampoFormulario>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-texto-secundario">Modo</span>
              <Controller
                control={form.control}
                name="modo"
                render={({ field }) => (
                  <SegmentedControl<ModoRegla>
                    etiqueta="Modo de la regla"
                    opciones={OPCIONES_MODO}
                    valor={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-texto-secundario">Cuándo</span>
              <Controller
                control={form.control}
                name="cuando"
                render={({ field }) => (
                  <SegmentedControl<CuandoAplica>
                    etiqueta="Cuándo se aplica"
                    opciones={OPCIONES_CUANDO}
                    valor={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>
          </div>
          <p className="text-sm text-texto-secundario">
            {vistaPrevia.success
              ? `Quedará: ${describirRegla(reglaDeFormulario(vistaPrevia.data))}.`
              : "Revisa el parámetro de la regla."}{" "}
            Semiautomático deja cada cambio anual por aprobar; el aniversario se aplica
            con la cobranza de rentas.
          </p>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={pendiente}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
