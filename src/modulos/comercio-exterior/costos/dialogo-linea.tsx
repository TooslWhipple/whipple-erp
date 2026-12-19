"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  ListaDesplegable,
  MotivoDeshabilitado,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda } from "@/nucleo/formato";

import { guardarLineaDeCosto } from "../datos/servicios-costos";
import {
  ETIQUETA_CONCEPTO_DE_COSTO,
  MONEDAS_DE_COSTO,
  lineaEnPesos,
} from "../dominio/costos";
import type { ConceptoDeCosto, Embarque, LineaDeCosto } from "../dominio/tipos";
import {
  entradaDeLinea,
  esquemaLineaDeCosto,
  formularioDeLinea,
  tipoDeCambioAlCambiarMoneda,
  type LineaFormulario,
} from "./esquemas";

const ID_MOTIVO_TIPO_CAMBIO = "linea-tipo-cambio-motivo";

const OPCIONES_MONEDA = MONEDAS_DE_COSTO.map((moneda) => ({
  valor: moneda,
  etiqueta: moneda === "MXN" ? "Pesos (MXN)" : "Dólares (USD)",
}));

/**
 * Captura del presupuesto y el costo real de un concepto (decisiones 9 y
 * 10): en dólares pide su tipo de cambio, que se propone con el de omisión
 * de ventas, y muestra el equivalente en pesos. Quien lo usa lo monta al
 * abrirlo, así que siempre arranca con los valores de la línea.
 */
export function DialogoLineaDeCosto({
  embarque,
  concepto,
  linea,
  onCerrar,
}: {
  embarque: Embarque;
  concepto: ConceptoDeCosto;
  linea: LineaDeCosto | undefined;
  onCerrar: () => void;
}) {
  const form = useForm<LineaFormulario>({
    resolver: zodResolver(esquemaLineaDeCosto),
    defaultValues: formularioDeLinea(linea),
  });
  const { errors } = form.formState;
  const [moneda, tipoCambio, presupuesto, real] = useWatch({
    control: form.control,
    name: ["moneda", "tipoCambio", "presupuesto", "real"],
  });

  const mutacion = useMutacion({
    ejecutar: (valores: LineaFormulario) =>
      guardarLineaDeCosto(entradaDeLinea(embarque.id, concepto, valores)),
    exito: (guardada) =>
      `Se guardó ${ETIQUETA_CONCEPTO_DE_COSTO[guardada.concepto].toLowerCase()} de ${embarque.referencia}.`,
  });

  async function enviar(valores: LineaFormulario) {
    const resultado = await mutacion.ejecutar(valores);
    if (resultado.ok) onCerrar();
  }

  const enPesos =
    Number.isFinite(tipoCambio) && Number.isFinite(presupuesto)
      ? lineaEnPesos({ moneda, tipoCambio, presupuesto, real })
      : undefined;
  const motivoTipoCambio =
    moneda === "MXN" ? "En pesos el tipo de cambio es 1." : undefined;

  return (
    <Dialog
      open
      onOpenChange={(abierto) => {
        if (!abierto) onCerrar();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {ETIQUETA_CONCEPTO_DE_COSTO[concepto]} · {embarque.referencia}
          </DialogTitle>
          <DialogDescription>
            El costo real se compara contra el presupuesto en pesos. Déjalo vacío hasta
            que el concepto se facture.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="moneda"
              render={({ field }) => (
                <ListaDesplegable
                  id="linea-moneda"
                  etiqueta="Moneda"
                  opciones={OPCIONES_MONEDA}
                  valor={field.value}
                  onChange={(nueva) => {
                    field.onChange(nueva);
                    form.setValue(
                      "tipoCambio",
                      tipoDeCambioAlCambiarMoneda(nueva, form.getValues("tipoCambio")),
                      { shouldValidate: form.formState.isSubmitted },
                    );
                  }}
                />
              )}
            />
            <CampoFormulario
              etiqueta="Tipo de cambio"
              htmlFor="linea-tipo-cambio"
              requerido
              error={errors.tipoCambio?.message}
              ayuda={
                motivoTipoCambio ? (
                  <MotivoDeshabilitado
                    id={ID_MOTIVO_TIPO_CAMBIO}
                    motivo={motivoTipoCambio}
                  />
                ) : (
                  "Pesos por dólar de esta línea."
                )
              }
            >
              <Controller
                control={form.control}
                name="tipoCambio"
                render={({ field }) => (
                  <Input
                    id="linea-tipo-cambio"
                    type="number"
                    inputMode="decimal"
                    step="0.0001"
                    min={0}
                    disabled={motivoTipoCambio !== undefined}
                    aria-describedby={
                      motivoTipoCambio ? ID_MOTIVO_TIPO_CAMBIO : undefined
                    }
                    aria-invalid={errors.tipoCambio ? true : undefined}
                    value={Number.isFinite(field.value) ? field.value : ""}
                    onChange={(e) =>
                      field.onChange(
                        e.target.value === "" ? Number.NaN : Number(e.target.value),
                      )
                    }
                    onBlur={field.onBlur}
                  />
                )}
              />
            </CampoFormulario>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Presupuesto"
              htmlFor="linea-presupuesto"
              requerido
              error={errors.presupuesto?.message}
              ayuda={
                enPesos && moneda === "USD"
                  ? `Equivale a ${formatMoneda(enPesos.presupuestoMxn)}.`
                  : undefined
              }
            >
              <Controller
                control={form.control}
                name="presupuesto"
                render={({ field }) => (
                  <CampoMoneda
                    id="linea-presupuesto"
                    moneda={moneda}
                    valor={Number.isFinite(field.value) ? field.value : undefined}
                    onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                    aria-invalid={errors.presupuesto ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Costo real"
              htmlFor="linea-real"
              error={errors.real?.message}
              ayuda={
                enPesos?.realMxn !== undefined && moneda === "USD"
                  ? `Equivale a ${formatMoneda(enPesos.realMxn)}.`
                  : "Opcional: vacío hasta que se facture."
              }
            >
              <Controller
                control={form.control}
                name="real"
                render={({ field }) => (
                  <CampoMoneda
                    id="linea-real"
                    moneda={moneda}
                    valor={field.value}
                    onChange={field.onChange}
                    aria-invalid={errors.real ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          </div>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={mutacion.pendiente}
            textoGuardar="Guardar concepto"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
