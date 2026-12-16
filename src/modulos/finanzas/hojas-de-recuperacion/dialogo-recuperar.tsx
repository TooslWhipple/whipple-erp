"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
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
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatMoneda } from "@/nucleo/formato";

import { bancosParaCuenta, nombreDeBanco } from "../comun/dialogo-pago";
import { esquemaPago, opcional, pagoVacio, type PagoFormulario } from "../comun/esquemas";
import { ETIQUETA_METODO_PAGO, METODOS_PAGO } from "../dominio/cuentas";
import {
  CONDICIONES_RECIBIDAS,
  ETIQUETA_CONDICION,
  type CondicionRecibida,
  type HojaDeRecuperacion,
} from "../dominio/hojas-recuperacion";
import type { CuentaPorCobrar, MetodoPago } from "../dominio/tipos";
import { repoCuentasBancarias } from "../datos/repositorios";
import { recuperarHoja } from "../datos/servicios-hojas";
import { esquemaCondicion, type CondicionFormulario } from "./esquemas";

const SIN_BANCO = "ninguna";

/**
 * Recuperar una hoja: la de mercancía pide la condición de lo recibido; la
 * de saldo registra el cobro (monto, forma de pago y banco) con el mismo
 * formulario que un cobro de cuentas por cobrar.
 */
export function DialogoRecuperar({
  abierto,
  onAbiertoChange,
  hoja,
  cuenta,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  hoja: HojaDeRecuperacion;
  cuenta: CuentaPorCobrar | undefined;
}) {
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Recuperar {hoja.folio}</DialogTitle>
          <DialogDescription>{hoja.concepto}</DialogDescription>
        </DialogHeader>
        {hoja.tipo === "MERCANCIA" ? (
          <RecuperarMercancia hoja={hoja} onCerrar={() => onAbiertoChange(false)} />
        ) : cuenta ? (
          <RecuperarSaldo
            hoja={hoja}
            cuenta={cuenta}
            abierto={abierto}
            onCerrar={() => onAbiertoChange(false)}
          />
        ) : (
          <p className="text-sm text-peligro">No se encontró la cuenta de la hoja.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function RecuperarMercancia({
  hoja,
  onCerrar,
}: {
  hoja: HojaDeRecuperacion;
  onCerrar: () => void;
}) {
  const form = useForm<CondicionFormulario>({
    resolver: zodResolver(esquemaCondicion),
    defaultValues: { condicion: "BUEN_ESTADO" },
  });
  const recuperar = useMutacion({
    ejecutar: (valores: CondicionFormulario) =>
      recuperarHoja(hoja.id, { condicion: valores.condicion }),
    exito: (recuperada) => `Hoja ${recuperada.folio} recuperada.`,
  });

  async function enviar(valores: CondicionFormulario) {
    const resultado = await recuperar.ejecutar(valores);
    if (resultado.ok) onCerrar();
  }

  return (
    <form onSubmit={form.handleSubmit(enviar)} noValidate className="flex flex-col gap-4">
      <Controller
        control={form.control}
        name="condicion"
        render={({ field }) => (
          <SegmentedControl<CondicionRecibida>
            etiqueta="Condición de lo recibido"
            opciones={CONDICIONES_RECIBIDAS.map((valor) => ({
              valor,
              etiqueta: ETIQUETA_CONDICION[valor],
            }))}
            valor={field.value}
            onChange={field.onChange}
          />
        )}
      />
      <p className="text-xs text-texto-secundario">
        Recuperar mercancía no mueve inventario: el ingreso al almacén se captura aparte.
      </p>
      <AccionesFormulario
        onCancelar={onCerrar}
        pendiente={recuperar.pendiente}
        textoGuardar="Marcar recuperada"
      />
    </form>
  );
}

function RecuperarSaldo({
  hoja,
  cuenta,
  abierto,
  onCerrar,
}: {
  hoja: HojaDeRecuperacion;
  cuenta: CuentaPorCobrar;
  abierto: boolean;
  onCerrar: () => void;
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
        referenciaObligatoria: false,
      }),
    [cuenta, fechaHoy],
  );
  const propuesto = Math.min(hoja.monto, cuenta.saldo);
  const bancoInicial = permitidos[0]?.id ?? SIN_BANCO;
  const form = useForm<PagoFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: {
      ...pagoVacio(propuesto, fechaHoy, bancoInicial),
      metodo: "EFECTIVO",
    },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset({ ...pagoVacio(propuesto, fechaHoy, bancoInicial), metodo: "EFECTIVO" });
    }
  }, [abierto, propuesto, fechaHoy, bancoInicial, form]);

  const recuperar = useMutacion({
    ejecutar: (valores: PagoFormulario) =>
      recuperarHoja(hoja.id, {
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
    exito: (recuperada) =>
      `Hoja ${recuperada.folio} recuperada: cobro de ${formatMoneda(recuperada.montoRecuperado ?? 0)}.`,
  });

  async function enviar(valores: PagoFormulario) {
    const resultado = await recuperar.ejecutar(valores);
    if (resultado.ok) onCerrar();
  }

  const etiquetasBanco: Record<string, string> = {
    [SIN_BANCO]: "Sin cuenta bancaria",
    ...Object.fromEntries(permitidos.map((banco) => [banco.id, nombreDeBanco(banco)])),
  };

  return (
    <form
      onSubmit={form.handleSubmit(enviar)}
      noValidate
      className="grid gap-4 sm:grid-cols-2"
    >
      <p className="text-sm text-texto-secundario sm:col-span-2">
        Saldo de <span className="font-mono">{cuenta.folio}</span>:{" "}
        <span className="tabular-nums">{formatMoneda(cuenta.saldo)}</span>. Diseño propio,
        por validar con Allan.
      </p>
      <CampoFormulario
        etiqueta="Monto recuperado"
        htmlFor="recuperar-monto"
        requerido
        error={errors.monto?.message}
      >
        <Controller
          control={form.control}
          name="monto"
          render={({ field, fieldState }) => (
            <CampoMoneda
              id="recuperar-monto"
              valor={Number.isFinite(field.value) ? field.value : undefined}
              onChange={(valor) => field.onChange(valor ?? Number.NaN)}
              aria-invalid={fieldState.error ? true : undefined}
            />
          )}
        />
      </CampoFormulario>
      <CampoFormulario
        etiqueta="Fecha"
        htmlFor="recuperar-fecha"
        requerido
        error={errors.fecha?.message}
      >
        <Input
          id="recuperar-fecha"
          type="date"
          max={fechaHoy}
          {...form.register("fecha")}
        />
      </CampoFormulario>
      <CampoFormulario etiqueta="Forma de pago" htmlFor="recuperar-metodo" requerido>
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
              <SelectTrigger id="recuperar-metodo" className="w-full">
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
      <CampoFormulario etiqueta="Banco" htmlFor="recuperar-banco">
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
              <SelectTrigger id="recuperar-banco" className="w-full">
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
          htmlFor="recuperar-referencia"
          error={errors.referencia?.message}
        >
          <Input
            id="recuperar-referencia"
            className="font-mono"
            {...form.register("referencia")}
          />
        </CampoFormulario>
      </div>
      <div className="sm:col-span-2">
        <AccionesFormulario
          onCancelar={onCerrar}
          pendiente={recuperar.pendiente}
          textoGuardar="Registrar cobro y recuperar"
        />
      </div>
    </form>
  );
}
