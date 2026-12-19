"use client";

import { useEffect, useId } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  CampoFormulario,
  CampoMoneda,
  MoneyAmount,
  MotivoDeshabilitado,
  SectionCard,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  ETIQUETA_FORMA_DE_COBRO,
  FORMAS_DE_COBRO,
  cambioDeEfectivo,
  nombreDeBanco,
  type CuentaBancaria,
} from "@/modulos/finanzas";
import { formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";
import { cn } from "@/lib/utils";

import { validarCobroDeVenta, type CobroDeMostrador } from "../dominio/venta";
import {
  COBRO_DE_MOSTRADOR_VACIO,
  datosDeCobroDeMostrador,
  type CobroDeMostradorFormulario,
} from "../mostrador/esquemas";

type CampoDeTexto =
  "claveRastreo" | "ultimosCuatro" | "autorizacion" | "bancoEmisor" | "numeroCheque";

/**
 * Cobro de la venta (decisiones 2 y 21 del sub-plan 14): las cuatro formas con
 * sus datos y el cambio en vivo, o «Dejar por cobrar» si el cliente tiene
 * días de crédito. Valida con las reglas de cobranza antes de enviar.
 */
export function PanelDeCobro({
  total,
  bancos,
  vencimiento,
  motivoDeshabilitado,
  pendiente,
  onPorCobrarChange,
  onCobrar,
}: {
  /** Total de la venta; `undefined` sin artículos. */
  total: number | undefined;
  /** Bancos activos en pesos de la sucursal: se propone el primero. */
  bancos: readonly CuentaBancaria[];
  /** Con él se ofrece «Dejar por cobrar»: el vencimiento de la cuenta. */
  vencimiento?: FechaISO;
  motivoDeshabilitado?: string;
  pendiente: boolean;
  /** Avisa al cambiar entre cobrar y dejar por cobrar (la promoción se recalcula). */
  onPorCobrarChange?: (porCobrar: boolean) => void;
  onCobrar: (cobro: CobroDeMostrador | undefined) => void;
}) {
  const idMotivo = useId();
  const form = useForm<CobroDeMostradorFormulario>({
    defaultValues: { ...COBRO_DE_MOSTRADOR_VACIO, cuentaBancariaId: bancos[0]?.id ?? "" },
  });
  const { errors } = form.formState;
  const [forma, porCobrar, montoRecibido] = useWatch({
    control: form.control,
    name: ["forma", "porCobrar", "montoRecibido"],
  });
  const efectivo = forma === "EFECTIVO";
  const cambio =
    efectivo && total !== undefined && montoRecibido !== undefined
      ? cambioDeEfectivo(total, montoRecibido)
      : undefined;

  useEffect(() => {
    if (vencimiento === undefined && form.getValues("porCobrar")) {
      form.setValue("porCobrar", false);
      onPorCobrarChange?.(false);
    }
  }, [vencimiento, form, onPorCobrarChange]);

  function enviar(valores: CobroDeMostradorFormulario) {
    if (total === undefined) return;
    const cobro = datosDeCobroDeMostrador(valores, total);
    if (cobro) {
      const validacion = validarCobroDeVenta(cobro, total);
      if (!validacion.valido) {
        form.setError("root", { message: validacion.motivo });
        return;
      }
    }
    onCobrar(cobro);
  }

  const campoTexto = (
    id: string,
    etiqueta: string,
    campo: CampoDeTexto,
    extra: { inputMode?: "numeric"; maxLength?: number } = {},
  ) => (
    <CampoFormulario etiqueta={etiqueta} htmlFor={id} requerido>
      <Input id={id} {...extra} {...form.register(campo)} />
    </CampoFormulario>
  );

  const deshabilitado =
    motivoDeshabilitado ??
    (total === undefined ? "Agrega al menos un artículo." : undefined);

  return (
    <SectionCard titulo="Cobro">
      <form
        onSubmit={form.handleSubmit(enviar)}
        onChange={() => form.clearErrors("root")}
        noValidate
        className="flex flex-col gap-4"
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm text-texto-secundario">Total a cobrar</span>
          <MoneyAmount valor={total ?? 0} className="text-xl font-semibold" />
        </div>

        {vencimiento !== undefined ? (
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              Dejar por cobrar
              <span className="block text-xs text-texto-secundario">
                Vence el {formatFecha(vencimiento)}
              </span>
            </span>
            <Controller
              control={form.control}
              name="porCobrar"
              render={({ field }) => (
                <Switch
                  checked={field.value}
                  onCheckedChange={(valor) => {
                    field.onChange(valor);
                    onPorCobrarChange?.(valor);
                  }}
                  aria-label="Dejar por cobrar"
                />
              )}
            />
          </label>
        ) : null}

        {porCobrar ? null : (
          <>
            <fieldset className="flex flex-col gap-2">
              <legend className="pb-1 text-sm font-medium">Forma de pago</legend>
              <div className="grid grid-cols-2 gap-2">
                {FORMAS_DE_COBRO.map((opcion) => {
                  const elegida = forma === opcion;
                  return (
                    <button
                      key={opcion}
                      type="button"
                      aria-pressed={elegida}
                      onClick={() => form.setValue("forma", opcion)}
                      className={cn(
                        "rounded-lg border px-3 py-2.5 text-sm transition-colors",
                        elegida
                          ? "border-marca bg-marca-sutil font-medium"
                          : "border-borde bg-superficie",
                      )}
                    >
                      {ETIQUETA_FORMA_DE_COBRO[opcion]}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="grid gap-4">
              {efectivo ? (
                <CampoFormulario etiqueta="Recibido" htmlFor="cobro-recibido" requerido>
                  <Controller
                    control={form.control}
                    name="montoRecibido"
                    render={({ field }) => (
                      <CampoMoneda
                        id="cobro-recibido"
                        valor={field.value}
                        onChange={field.onChange}
                      />
                    )}
                  />
                </CampoFormulario>
              ) : null}
              {forma === "TRANSFERENCIA"
                ? campoTexto("cobro-rastreo", "Clave de rastreo", "claveRastreo")
                : null}
              {forma === "TARJETA" ? (
                <>
                  {campoTexto(
                    "cobro-digitos",
                    "Últimos cuatro dígitos",
                    "ultimosCuatro",
                    {
                      inputMode: "numeric",
                      maxLength: 4,
                    },
                  )}
                  {campoTexto("cobro-autorizacion", "Autorización", "autorizacion")}
                </>
              ) : null}
              {forma === "CHEQUE" ? (
                <>
                  {campoTexto("cobro-emisor", "Banco emisor", "bancoEmisor")}
                  {campoTexto("cobro-cheque", "Número de cheque", "numeroCheque")}
                </>
              ) : null}
              {efectivo ? null : (
                <CampoFormulario
                  etiqueta="Banco de depósito"
                  htmlFor="cobro-banco"
                  requerido
                >
                  <Controller
                    control={form.control}
                    name="cuentaBancariaId"
                    render={({ field }) => (
                      <Select
                        items={Object.fromEntries(
                          bancos.map((banco) => [banco.id, nombreDeBanco(banco)]),
                        )}
                        value={field.value || null}
                        onValueChange={(valor) =>
                          field.onChange(valor === null ? "" : String(valor))
                        }
                      >
                        <SelectTrigger id="cobro-banco" className="w-full">
                          <SelectValue placeholder="Elige el banco" />
                        </SelectTrigger>
                        <SelectContent>
                          {bancos.map((banco) => (
                            <SelectItem key={banco.id} value={banco.id}>
                              {nombreDeBanco(banco)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </CampoFormulario>
              )}
            </div>

            {cambio !== undefined ? (
              <p className="text-sm">
                Cambio: <MoneyAmount valor={cambio} className="font-semibold" />
              </p>
            ) : null}
          </>
        )}

        {errors.root?.message ? (
          <p role="alert" className="text-sm text-peligro">
            {errors.root.message}
          </p>
        ) : null}
        <div className="flex flex-col items-stretch gap-1.5">
          <Button
            type="submit"
            disabled={deshabilitado !== undefined || pendiente}
            aria-describedby={deshabilitado ? idMotivo : undefined}
          >
            {porCobrar ? "Facturar por cobrar" : "Cobrar y facturar"}
          </Button>
          {deshabilitado ? (
            <MotivoDeshabilitado id={idMotivo} motivo={deshabilitado} />
          ) : null}
        </div>
      </form>
    </SectionCard>
  );
}
