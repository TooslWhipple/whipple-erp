"use client";

import { useState } from "react";

import { InsigniaDemostracion, MoneyAmount, SegmentedControl } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { montoAPagarDeLiga, urlDeLiga, type LigaDePago } from "@/modulos/finanzas";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";

import { pagarRenta, type FormaDePagoDelPortal } from "../datos/servicios";
import type { FilaDeRenta } from "../dominio/tipos";

const FORMAS: readonly { valor: FormaDePagoDelPortal; etiqueta: string }[] = [
  { valor: "TRANSFERENCIA", etiqueta: "Transferencia SPEI" },
  { valor: "TARJETA", etiqueta: "Tarjeta" },
];

/**
 * Pagar una renta por su liga (decisión 13): la URL de demostración y su
 * vigencia, la forma de pago y la confirmación, que crea el depósito de
 * demostración y lo concilia.
 */
export function DialogoPago({
  clienteId,
  renta,
  liga,
  onCerrar,
}: {
  clienteId: string;
  renta: FilaDeRenta;
  liga: LigaDePago;
  onCerrar: () => void;
}) {
  const [forma, setForma] = useState<FormaDePagoDelPortal>("TRANSFERENCIA");
  const pagar = useMutacion({
    ejecutar: () => pagarRenta(clienteId, liga.id, forma),
    exito: `Pago de ${renta.folio} aplicado.`,
  });

  return (
    <Dialog
      open
      onOpenChange={(abierto) => {
        if (!abierto) onCerrar();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{`Pagar ${renta.folio}`}</DialogTitle>
          <DialogDescription>{renta.descripcion}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <InsigniaDemostracion />
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-texto-secundario">Por pagar</span>
            <MoneyAmount
              valor={montoAPagarDeLiga(liga, renta.saldo)}
              className="text-lg font-semibold"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="pago-liga">Liga de pago</Label>
            <Input
              id="pago-liga"
              readOnly
              value={urlDeLiga(liga)}
              onFocus={(evento) => evento.currentTarget.select()}
            />
            <p className="text-xs text-texto-terciario">{`Vigente hasta el ${formatFecha(liga.vence)}.`}</p>
          </div>
          <SegmentedControl
            etiqueta="Forma de pago"
            opciones={FORMAS}
            valor={forma}
            onChange={setForma}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCerrar} disabled={pagar.pendiente}>
            Cancelar
          </Button>
          <Button
            disabled={pagar.pendiente}
            onClick={() =>
              void pagar.ejecutar(undefined).then((resultado) => {
                if (resultado.ok) onCerrar();
              })
            }
          >
            {pagar.pendiente ? "Pagando…" : "Confirmar pago"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
