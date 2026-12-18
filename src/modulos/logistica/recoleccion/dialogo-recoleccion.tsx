"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";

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
import { sumar } from "@/nucleo/dinero";
import { formatKilos } from "@/nucleo/formato";

import { formatCo2e } from "./agregados";
import { registrarRecoleccion } from "./datos/servicios";
import { TIPO_DE_RESIDUO, co2eDe } from "./dominio/residuos";
import type { ServicioDeRecoleccion } from "./dominio/tipos";
import {
  esquemaRecoleccion,
  formularioDeRecoleccion,
  partidasDeFormulario,
  type RecoleccionFormulario,
} from "./esquemas";

/**
 * «Registrar recolección» (decisión 6): los kilos de cada tipo programado,
 * con el CO2e en vivo. Al guardar, el servicio pasa a «Recolectado».
 */
export function DialogoRecoleccion({
  servicio,
  abierto,
  onAbiertoChange,
}: {
  servicio: ServicioDeRecoleccion;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  const form = useForm<RecoleccionFormulario>({
    resolver: zodResolver(esquemaRecoleccion),
    defaultValues: formularioDeRecoleccion(servicio),
  });
  const { errors } = form.formState;
  const errorGeneral = errors.kilos?.message ?? errors.kilos?.root?.message;

  useEffect(() => {
    if (abierto) form.reset(formularioDeRecoleccion(servicio));
  }, [abierto, form, servicio]);

  const kilos = useWatch({ control: form.control, name: "kilos" });
  const validos = kilos.filter((k) => Number.isFinite(k.kg) && k.kg > 0);
  const totalKg = sumar(validos.map((k) => k.kg));
  const co2e = co2eDe(validos);

  const mutacion = useMutacion({
    ejecutar: (valores: RecoleccionFormulario) =>
      registrarRecoleccion(servicio.id, partidasDeFormulario(valores)),
    exito: (registrado) => `Se registró la recolección de ${registrado.folio}.`,
  });

  async function enviar(valores: RecoleccionFormulario) {
    const resultado = await mutacion.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar recolección</DialogTitle>
          <DialogDescription>
            Kilos pesados de cada residuo programado en {servicio.folio}. Deja en cero lo
            que no se recogió.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {servicio.tiposDeResiduo.map((tipo, i) => (
              <CampoFormulario
                key={tipo}
                etiqueta={`${TIPO_DE_RESIDUO[tipo].nombre} (kg)`}
                htmlFor={`recoleccion-kg-${tipo}`}
                error={errors.kilos?.[i]?.kg?.message}
              >
                <Input
                  id={`recoleccion-kg-${tipo}`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  aria-invalid={errors.kilos?.[i]?.kg ? true : undefined}
                  {...form.register(`kilos.${i}.kg`, {
                    setValueAs: (v: string) => (v === "" ? Number.NaN : Number(v)),
                    /* La regla «al menos un tipo con kilos» vive en el arreglo: sin
                       revalidarlo, su aviso seguiría visible tras capturar los kilos. */
                    deps: "kilos",
                  })}
                />
              </CampoFormulario>
            ))}
          </div>
          {errorGeneral ? (
            <p role="alert" className="text-xs text-peligro">
              {errorGeneral}
            </p>
          ) : null}
          <p className="text-sm text-texto-secundario" aria-live="polite">
            Total:{" "}
            <span className="font-medium text-texto tabular-nums">
              {formatKilos(totalKg)}
            </span>{" "}
            · Emisiones:{" "}
            <span className="font-medium text-texto tabular-nums">
              {formatCo2e(co2e)}
            </span>
          </p>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={mutacion.pendiente}
            textoGuardar="Registrar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
