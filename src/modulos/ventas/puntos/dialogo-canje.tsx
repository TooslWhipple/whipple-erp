"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  EstadoError,
  MoneyAmount,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useConsulta, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatCantidad, formatMoneda } from "@/nucleo/formato";

import { repoMovimientosDePuntos } from "../datos/repositorios-promociones-y-puntos";
import { canjearPuntos } from "../datos/servicios-puntos";
import {
  errorDeCanje,
  repartirCanje,
  saldoVigente,
  valorDeCanje,
  type MovimientoDePuntos,
  type ReglaDePuntos,
} from "../dominio/puntos";
import { esquemaCanje, type CanjeFormulario } from "./esquemas";

/**
 * «Canjear puntos» (decisiones 16 y 23): lee el saldo de todas las sucursales,
 * pide los puntos y la referencia, y muestra su valor en pesos y de qué lotes
 * salen. Cobrarlo como forma de pago es del punto de venta.
 */
export function DialogoCanje({
  abierto,
  onAbiertoChange,
  clienteId,
  nombre,
  regla,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  clienteId: string;
  nombre: string;
  /** La equivalencia del tipo de venta del cliente. */
  regla: ReglaDePuntos;
}) {
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Canjear puntos</DialogTitle>
          <DialogDescription>{nombre}</DialogDescription>
        </DialogHeader>
        <FormularioCanje
          clienteId={clienteId}
          regla={regla}
          onListo={() => onAbiertoChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function FormularioCanje({
  clienteId,
  regla,
  onListo,
}: {
  clienteId: string;
  regla: ReglaDePuntos;
  onListo: () => void;
}) {
  const movimientos = useConsulta([repoMovimientosDePuntos.coleccion, "todas"], () =>
    repoMovimientosDePuntos.listarTodas(),
  );

  if (movimientos.error) return <EstadoError error={movimientos.error} />;
  if (movimientos.cargando || !movimientos.datos) {
    return <p className="text-sm text-texto-secundario">Leyendo el saldo vigente…</p>;
  }
  return (
    <CapturaCanje
      clienteId={clienteId}
      regla={regla}
      movimientos={movimientos.datos}
      onListo={onListo}
    />
  );
}

/** La captura, ya con los movimientos leídos: el esquema depende del saldo vigente. */
function CapturaCanje({
  clienteId,
  regla,
  movimientos,
  onListo,
}: {
  clienteId: string;
  regla: ReglaDePuntos;
  movimientos: readonly MovimientoDePuntos[];
  onListo: () => void;
}) {
  const fecha = hoy();
  const saldo = saldoVigente(movimientos, clienteId, fecha);
  const form = useForm<CanjeFormulario>({
    resolver: zodResolver(esquemaCanje(saldo)),
    defaultValues: { puntos: Number.NaN, referencia: "" },
  });
  const { errors } = form.formState;
  const puntos = useWatch({ control: form.control, name: "puntos" });
  const canjear = useMutacion({
    ejecutar: (formulario: CanjeFormulario) =>
      canjearPuntos({
        clienteId,
        puntos: formulario.puntos,
        referencia: formulario.referencia,
      }),
    exito: (canje) =>
      `Se canjearon ${formatCantidad(canje.puntos, "punto", "puntos")} por ${formatMoneda(canje.valorEnPesos)}.`,
  });

  const valido = errorDeCanje(puntos, saldo) === null;
  const lotes = valido ? repartirCanje(movimientos, clienteId, puntos, fecha) : [];

  async function enviar(valores: CanjeFormulario) {
    if ((await canjear.ejecutar(valores)).ok) onListo();
  }

  return (
    <form noValidate className="grid gap-4" onSubmit={form.handleSubmit(enviar)}>
      <p className="text-sm text-texto-secundario">
        Saldo vigente: {formatCantidad(saldo, "punto", "puntos")} (
        <MoneyAmount valor={valorDeCanje(saldo, regla)} />
        ).
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoFormulario
          etiqueta="Puntos a canjear"
          htmlFor="canje-puntos"
          requerido
          error={errors.puntos?.message}
        >
          <Input
            id="canje-puntos"
            type="number"
            inputMode="numeric"
            min={1}
            max={saldo}
            step={1}
            className="text-right tabular-nums"
            aria-invalid={errors.puntos ? true : undefined}
            {...form.register("puntos", { valueAsNumber: true })}
          />
        </CampoFormulario>
        <CampoFormulario
          etiqueta="Referencia"
          htmlFor="canje-referencia"
          requerido
          error={errors.referencia?.message}
          ayuda="Ticket, factura o motivo del canje."
        >
          <Input
            id="canje-referencia"
            aria-invalid={errors.referencia ? true : undefined}
            {...form.register("referencia")}
          />
        </CampoFormulario>
      </div>
      {valido ? (
        <div className="rounded-md bg-superficie-hundida px-3 py-2 text-sm">
          <p className="text-texto">
            Valen{" "}
            <MoneyAmount valor={valorDeCanje(puntos, regla)} className="font-medium" />.
          </p>
          <ul className="mt-1 text-xs text-texto-secundario">
            {lotes.map((lote) => (
              <li key={lote.anioDeLote}>
                {formatCantidad(lote.saldo, "punto", "puntos")} del lote {lote.anioDeLote}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <AccionesFormulario
        onCancelar={onListo}
        pendiente={canjear.pendiente}
        textoGuardar="Canjear"
      />
    </form>
  );
}
