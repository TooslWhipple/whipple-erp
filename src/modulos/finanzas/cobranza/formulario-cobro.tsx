"use client";

import { useState, type FormEvent } from "react";
import { Banknote, CreditCard, FileText, Landmark } from "lucide-react";

import {
  CampoFormulario,
  CampoMoneda,
  MoneyAmount,
  SelectorBuscable,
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
import type { Cliente } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import { cn } from "@/lib/utils";

import { bancosParaCuenta, nombreDeBanco } from "../comun/dialogo-pago";
import {
  ETIQUETA_FORMA_DE_COBRO,
  FORMAS_DE_COBRO,
  cambioDeEfectivo,
  validarCobro,
  type FormaDeCobro,
} from "../dominio/cobro";
import type { TicketDeCobro } from "../dominio/ticket";
import type { CuentaBancaria, CuentaPorCobrar } from "../dominio/tipos";
import { registrarCobroConTicket } from "../datos/servicios-cobranza";
import { clientesConSaldo, cuentasElegibles } from "./agregados";
import { COBRO_VACIO, datosDeFormulario, type CobroFormulario } from "./esquemas";

const ICONO_FORMA: Record<FormaDeCobro, typeof Banknote> = {
  EFECTIVO: Banknote,
  TRANSFERENCIA: Landmark,
  TARJETA: CreditCard,
  CHEQUE: FileText,
};

/**
 * Cobro rápido (decisión 17): cliente y cuenta con saldo, una de las cuatro
 * formas con sus datos, el cambio en efectivo y «Cobrar y generar ticket».
 */
export function FormularioCobro({
  clientes,
  cuentas,
  bancos,
  onCobrado,
}: {
  clientes: readonly Cliente[];
  cuentas: readonly CuentaPorCobrar[];
  bancos: readonly CuentaBancaria[];
  onCobrado: (ticket: TicketDeCobro) => void;
}) {
  const [valores, setValores] = useState<CobroFormulario>(COBRO_VACIO);
  const [error, setError] = useState<string | undefined>(undefined);

  const conSaldo = clientesConSaldo(cuentas);
  const opcionesCliente = clientes
    .filter((cliente) => conSaldo.has(cliente.id))
    .map((cliente) => ({
      valor: cliente.id,
      etiqueta: cliente.nombre,
      descripcion: cliente.rfc,
    }))
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es"));
  const elegibles = cuentasElegibles(cuentas, valores.clienteId || undefined);
  const cuenta = elegibles.find((candidata) => candidata.id === valores.cuentaId);
  const bancosDeCuenta = cuenta ? bancosParaCuenta(bancos, cuenta) : [];
  const efectivo = valores.forma === "EFECTIVO";
  const cambio =
    efectivo && valores.monto !== undefined && valores.montoRecibido !== undefined
      ? cambioDeEfectivo(valores.monto, valores.montoRecibido)
      : undefined;

  const cobrar = useMutacion({
    ejecutar: (entrada: { cuentaId: string; forma: FormaDeCobro; monto: number }) =>
      registrarCobroConTicket({ ...entrada, datos: datosDeFormulario(valores) }),
    exito: ({ ticket }) => `Cobro registrado con el ticket ${ticket.folio}.`,
  });

  function cambiar(cambios: Partial<CobroFormulario>) {
    setValores((actuales) => ({ ...actuales, ...cambios }));
    setError(undefined);
  }

  function elegirCuenta(cuentaId: string) {
    const elegida = elegibles.find((candidata) => candidata.id === cuentaId);
    const banco = elegida ? bancosParaCuenta(bancos, elegida)[0] : undefined;
    cambiar({ cuentaId, monto: elegida?.saldo, cuentaBancariaId: banco?.id ?? "" });
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!cuenta) {
      setError("Elige el cliente y la cuenta que se cobra.");
      return;
    }
    const monto = valores.monto ?? Number.NaN;
    const validacion = validarCobro(
      valores.forma,
      monto,
      cuenta.saldo,
      datosDeFormulario(valores),
    );
    if (!validacion.valido) {
      setError(validacion.motivo);
      return;
    }
    const resultado = await cobrar.ejecutar({
      cuentaId: cuenta.id,
      forma: valores.forma,
      monto,
    });
    if (resultado.ok) {
      onCobrado(resultado.salida.ticket);
      setValores({ ...COBRO_VACIO, clienteId: valores.clienteId, forma: valores.forma });
    }
  }

  const campoTexto = (
    id: string,
    etiqueta: string,
    campo:
      "claveRastreo" | "ultimosCuatro" | "autorizacion" | "bancoEmisor" | "numeroCheque",
    extra: { inputMode?: "numeric"; maxLength?: number } = {},
  ) => (
    <CampoFormulario etiqueta={etiqueta} htmlFor={id} requerido>
      <Input
        id={id}
        value={valores[campo]}
        onChange={(evento) => cambiar({ [campo]: evento.target.value })}
        {...extra}
      />
    </CampoFormulario>
  );

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
      <CampoFormulario etiqueta="Cliente" htmlFor="cobro-cliente" requerido>
        <SelectorBuscable
          id="cobro-cliente"
          opciones={opcionesCliente}
          valor={valores.clienteId || undefined}
          onChange={(clienteId) =>
            cambiar({ ...COBRO_VACIO, clienteId, forma: valores.forma })
          }
          marcador="Elige el cliente"
        />
      </CampoFormulario>
      <CampoFormulario etiqueta="Cuenta" htmlFor="cobro-cuenta" requerido>
        <SelectorBuscable
          id="cobro-cuenta"
          opciones={elegibles.map((candidata) => ({
            valor: candidata.id,
            etiqueta: `${candidata.folio} · saldo ${formatMoneda(candidata.saldo)}`,
            descripcion: candidata.fechaVencimiento
              ? `Vence ${formatFecha(candidata.fechaVencimiento)}`
              : candidata.descripcion,
          }))}
          valor={valores.cuentaId || undefined}
          onChange={elegirCuenta}
          marcador={valores.clienteId ? "Elige la cuenta" : "Primero elige el cliente"}
          disabled={!valores.clienteId}
        />
      </CampoFormulario>

      <fieldset className="flex flex-col gap-2">
        <legend className="pb-1 text-sm font-medium">Forma de pago</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {FORMAS_DE_COBRO.map((forma) => {
            const Icono = ICONO_FORMA[forma];
            const elegida = valores.forma === forma;
            return (
              <button
                key={forma}
                type="button"
                aria-pressed={elegida}
                onClick={() => cambiar({ forma })}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-lg border px-3 py-2.5 text-sm transition-colors",
                  elegida
                    ? "border-marca bg-marca-sutil font-medium"
                    : "border-borde bg-superficie",
                )}
              >
                <Icono aria-hidden className="size-5" />
                {ETIQUETA_FORMA_DE_COBRO[forma]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <CampoFormulario
          etiqueta="Monto"
          htmlFor="cobro-monto"
          requerido
          ayuda={cuenta ? `Hasta ${formatMoneda(cuenta.saldo)}` : undefined}
        >
          <CampoMoneda
            id="cobro-monto"
            valor={valores.monto}
            onChange={(monto) => cambiar({ monto })}
          />
        </CampoFormulario>
        {efectivo ? (
          <CampoFormulario etiqueta="Recibido" htmlFor="cobro-recibido" requerido>
            <CampoMoneda
              id="cobro-recibido"
              valor={valores.montoRecibido}
              onChange={(montoRecibido) => cambiar({ montoRecibido })}
            />
          </CampoFormulario>
        ) : null}
        {valores.forma === "TRANSFERENCIA"
          ? campoTexto("cobro-rastreo", "Clave de rastreo", "claveRastreo")
          : null}
        {valores.forma === "TARJETA" ? (
          <>
            {campoTexto("cobro-digitos", "Últimos cuatro dígitos", "ultimosCuatro", {
              inputMode: "numeric",
              maxLength: 4,
            })}
            {campoTexto("cobro-autorizacion", "Autorización", "autorizacion")}
          </>
        ) : null}
        {valores.forma === "CHEQUE" ? (
          <>
            {campoTexto("cobro-emisor", "Banco emisor", "bancoEmisor")}
            {campoTexto("cobro-cheque", "Número de cheque", "numeroCheque")}
          </>
        ) : null}
        {!efectivo ? (
          <CampoFormulario etiqueta="Banco de depósito" htmlFor="cobro-banco" requerido>
            <Select
              items={Object.fromEntries(
                bancosDeCuenta.map((banco) => [banco.id, nombreDeBanco(banco)]),
              )}
              value={valores.cuentaBancariaId || null}
              onValueChange={(valor) =>
                cambiar({ cuentaBancariaId: valor === null ? "" : String(valor) })
              }
            >
              <SelectTrigger id="cobro-banco" className="w-full">
                <SelectValue placeholder="Elige el banco" />
              </SelectTrigger>
              <SelectContent>
                {bancosDeCuenta.map((banco) => (
                  <SelectItem key={banco.id} value={banco.id}>
                    {nombreDeBanco(banco)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CampoFormulario>
        ) : null}
      </div>

      {cambio !== undefined ? (
        <p className="text-sm">
          Cambio: <MoneyAmount valor={cambio} className="font-semibold" />
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-peligro">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={cobrar.pendiente}>
        Cobrar y generar ticket
      </Button>
    </form>
  );
}
