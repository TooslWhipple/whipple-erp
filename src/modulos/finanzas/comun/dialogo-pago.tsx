"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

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
import { Textarea } from "@/components/ui/textarea";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatMoneda } from "@/nucleo/formato";

import { ETIQUETA_METODO_PAGO, METODOS_PAGO } from "../dominio/cuentas";
import type { CuentaBancaria, CuentaBase, MetodoPago, Pago } from "../dominio/tipos";
import { repoCuentasBancarias } from "../datos/repositorios";
import { registrarPago } from "../datos/servicios";
import { esquemaPago, opcional, pagoVacio, type PagoFormulario } from "./esquemas";

const SIN_BANCO = "ninguna";

/** "BBVA · Operación Monterrey · 4821" */
export function nombreDeBanco(
  banco: Pick<CuentaBancaria, "banco" | "alias" | "terminacion">,
): string {
  return `${banco.banco} · ${banco.alias} · ${banco.terminacion}`;
}

/** Bancos donde puede caer el pago: activos, de la sucursal y la moneda de la cuenta (decisión 11). */
export function bancosParaCuenta(
  bancos: readonly CuentaBancaria[],
  cuenta: Pick<CuentaBase, "sucursalId" | "moneda">,
): CuentaBancaria[] {
  return bancos.filter(
    (banco) =>
      banco.activa &&
      banco.sucursalId === cuenta.sucursalId &&
      banco.moneda === cuenta.moneda,
  );
}

/**
 * Registrar un cobro o un pago: propone el saldo, valida contra él y solo
 * ofrece cuentas bancarias de la moneda de la cuenta. En pagos a proveedores
 * la referencia es obligatoria.
 */
export function DialogoPago({
  abierto,
  onAbiertoChange,
  tipo,
  cuenta,
  tercero,
  referenciaObligatoria,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  tipo: Pago["tipo"];
  cuenta: CuentaBase;
  tercero: string;
  referenciaObligatoria: boolean;
}) {
  const bancos = useLista(repoCuentasBancarias);
  const permitidos = useMemo(
    () => bancosParaCuenta(bancos.datos, cuenta),
    [bancos.datos, cuenta],
  );
  const fechaHoy = hoy();
  const esquema = useMemo(
    () =>
      esquemaPago({
        saldo: cuenta.saldo,
        moneda: cuenta.moneda,
        fechaEmision: cuenta.fechaEmision,
        hoy: fechaHoy,
        referenciaObligatoria,
      }),
    [cuenta, fechaHoy, referenciaObligatoria],
  );
  const bancoInicial = permitidos[0]?.id ?? SIN_BANCO;
  const form = useForm<PagoFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: pagoVacio(cuenta.saldo, fechaHoy, bancoInicial),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(pagoVacio(cuenta.saldo, fechaHoy, bancoInicial));
    }
  }, [abierto, cuenta.saldo, fechaHoy, bancoInicial, form]);

  const guardar = useMutacion({
    ejecutar: (valores: PagoFormulario) =>
      registrarPago({
        tipo,
        cuentaId: cuenta.id,
        monto: valores.monto,
        fecha: valores.fecha,
        metodo: valores.metodo,
        referencia: opcional(valores.referencia.trim()),
        cuentaBancariaId:
          valores.cuentaBancariaId === SIN_BANCO
            ? undefined
            : opcional(valores.cuentaBancariaId),
        notas: opcional(valores.notas.trim()),
      }),
    exito: (pago) =>
      `${tipo === "COBRO" ? "Cobro" : "Pago"} de ${formatMoneda(pago.monto, cuenta.moneda)} registrado.`,
  });

  async function enviar(valores: PagoFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  const etiquetasBanco: Record<string, string> = {
    [SIN_BANCO]: "Sin cuenta bancaria",
    ...Object.fromEntries(permitidos.map((banco) => [banco.id, nombreDeBanco(banco)])),
  };
  const id = tipo === "COBRO" ? "cobro" : "pago";

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>
            {tipo === "COBRO" ? "Registrar cobro" : "Registrar pago"}
          </DialogTitle>
          <DialogDescription>
            <span className="font-mono">{cuenta.folio}</span> · {tercero} · saldo{" "}
            <span className="tabular-nums">
              {formatMoneda(cuenta.saldo, cuenta.moneda)}
            </span>
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <CampoFormulario
            etiqueta="Monto"
            htmlFor={`${id}-monto`}
            requerido
            error={errors.monto?.message}
          >
            <Controller
              control={form.control}
              name="monto"
              render={({ field, fieldState }) => (
                <CampoMoneda
                  id={`${id}-monto`}
                  moneda={cuenta.moneda}
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  aria-invalid={fieldState.error ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Fecha"
            htmlFor={`${id}-fecha`}
            requerido
            error={errors.fecha?.message}
          >
            <Input
              id={`${id}-fecha`}
              type="date"
              max={fechaHoy}
              aria-invalid={errors.fecha ? true : undefined}
              {...form.register("fecha")}
            />
          </CampoFormulario>
          <CampoFormulario etiqueta="Método" htmlFor={`${id}-metodo`} requerido>
            <Controller
              control={form.control}
              name="metodo"
              render={({ field }) => (
                <Select
                  items={ETIQUETA_METODO_PAGO}
                  value={field.value}
                  onValueChange={(valor) =>
                    field.onChange((valor as MetodoPago | null) ?? field.value)
                  }
                >
                  <SelectTrigger id={`${id}-metodo`} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {METODOS_PAGO.map((metodo) => (
                      <SelectItem key={metodo} value={metodo}>
                        {ETIQUETA_METODO_PAGO[metodo]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Cuenta bancaria"
            htmlFor={`${id}-banco`}
            ayuda={
              permitidos.length === 0
                ? `No hay cuentas bancarias activas en ${cuenta.moneda} en la sucursal de la cuenta.`
                : `Solo cuentas en ${cuenta.moneda} de la sucursal de la cuenta.`
            }
          >
            <Controller
              control={form.control}
              name="cuentaBancariaId"
              render={({ field }) => (
                <Select
                  items={etiquetasBanco}
                  value={field.value || SIN_BANCO}
                  onValueChange={(valor) =>
                    field.onChange(valor === null ? SIN_BANCO : String(valor))
                  }
                >
                  <SelectTrigger id={`${id}-banco`} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={SIN_BANCO}>Sin cuenta bancaria</SelectItem>
                    {permitidos.map((banco) => (
                      <SelectItem key={banco.id} value={banco.id}>
                        {nombreDeBanco(banco)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Referencia"
              htmlFor={`${id}-referencia`}
              requerido={referenciaObligatoria}
              error={errors.referencia?.message}
              ayuda="Folio de la transferencia, número de cheque o del recibo."
            >
              <Input
                id={`${id}-referencia`}
                autoComplete="off"
                className="font-mono"
                aria-invalid={errors.referencia ? true : undefined}
                {...form.register("referencia")}
              />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Notas"
              htmlFor={`${id}-notas`}
              error={errors.notas?.message}
            >
              <Textarea id={`${id}-notas`} {...form.register("notas")} />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={tipo === "COBRO" ? "Registrar cobro" : "Registrar pago"}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
