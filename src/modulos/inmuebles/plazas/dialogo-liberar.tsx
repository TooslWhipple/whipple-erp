"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MoneyAmount } from "@/components/shared";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatPorcentaje } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { liberarLocal } from "../datos/servicios";
import { describirIncremento, repricingAlLiberar } from "../dominio/precios";
import type { CambioDePrecio, ContratoRenta, Local } from "../dominio/tipos";

function Cifra({ antes, despues }: { antes: number; despues: number }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <MoneyAmount valor={antes} className="text-texto-secundario" />
      <span aria-hidden>→</span>
      <span className="sr-only">pasa a</span>
      <MoneyAmount valor={despues} className="font-medium text-texto" />
    </span>
  );
}

/**
 * Liberar un local (decisión 8): antes de confirmar enseña el paso a paso del
 * repricing de los años rentados, con el mismo cálculo que aplica el servicio.
 */
export function DialogoLiberar({
  local,
  contrato,
  arrendatario,
  cambios,
  hoy,
  abierto,
  onAbiertoChange,
}: {
  local: Local;
  contrato: ContratoRenta;
  arrendatario: string;
  /** Los cambios de precio del local. */
  cambios: readonly CambioDePrecio[];
  hoy: FechaISO;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  const repricing = repricingAlLiberar(local, cambios, hoy);
  const pendientes = cambios.filter((c) => c.estado === "PENDIENTE").length;
  const liberar = useMutacion({
    ejecutar: () => liberarLocal(local.id),
    exito: `El local ${local.codigo} quedó disponible.`,
  });

  async function confirmar() {
    const resultado = await liberar.ejecutar(undefined);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !liberar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md" role="alertdialog">
        <DialogHeader>
          <DialogTitle>Liberar el local {local.codigo}</DialogTitle>
          <DialogDescription>
            Se termina el contrato {contrato.folio} de {arrendatario} el{" "}
            {formatFecha(hoy)}, el local queda disponible y se le aplica de golpe la regla
            de los años rentados ({describirIncremento(local.regla)}).
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          {repricing.pasos.length === 0 ? (
            <p className="text-texto-secundario">
              Su precio ya está al día: no hay años por aplicar.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Año</TableHead>
                  <TableHead className="text-right">Incremento</TableHead>
                  <TableHead className="text-right">Lista</TableHead>
                  <TableHead className="text-right">Mínimo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {repricing.pasos.map((paso) => (
                  <TableRow key={paso.anio}>
                    <TableCell className="tabular-nums">{paso.anio}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatPorcentaje(paso.incrementoPct / 100, 2)}
                    </TableCell>
                    <TableCell className="text-right">
                      <MoneyAmount valor={paso.precio} />
                    </TableCell>
                    <TableCell className="text-right">
                      <MoneyAmount valor={paso.minimo} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <dl className="grid grid-cols-[120px_minmax(0,1fr)] gap-y-1.5">
            <dt className="text-texto-secundario">Lista</dt>
            <dd>
              <Cifra antes={repricing.precioBase} despues={repricing.precioFinal} />
            </dd>
            <dt className="text-texto-secundario">Mínimo</dt>
            <dd>
              <Cifra antes={repricing.minimoBase} despues={repricing.minimoFinal} />
            </dd>
          </dl>
          {pendientes > 0 ? (
            <p className="text-texto-secundario">
              {pendientes === 1
                ? "Su cambio de precio pendiente se rechaza por obsoleto."
                : `Sus ${pendientes} cambios de precio pendientes se rechazan por obsoletos.`}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={liberar.pendiente}
            onClick={() => onAbiertoChange(false)}
          >
            Cancelar
          </Button>
          <Button variant="destructive" disabled={liberar.pendiente} onClick={confirmar}>
            {liberar.pendiente ? "Procesando…" : "Liberar local"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
