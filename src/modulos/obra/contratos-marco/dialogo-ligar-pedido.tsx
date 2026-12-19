"use client";

import { Link2 } from "lucide-react";

import {
  EmptyState,
  EstadoError,
  MoneyAmount,
  MotivoDeshabilitado,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useConsulta, useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";

import { ligarPedido, pedidosLigables } from "../datos/servicios-contratos-marco";
import type { ContratoMarco } from "../dominio/contratos-marco";

/**
 * Ligar un pedido al contrato: los pedidos del mismo cliente, de todas las
 * sucursales. Los que `errorParaLigar` deja pasar se pueden ligar; los demás
 * salen deshabilitados con su motivo. Los de otro cliente no se listan.
 */
export function DialogoLigarPedido({
  abierto,
  onAbiertoChange,
  contrato,
  cliente,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  contrato: ContratoMarco;
  cliente: string;
}) {
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Ligar un pedido a {contrato.folio}</DialogTitle>
          <DialogDescription>
            Pedidos de {cliente} en cualquier sucursal. Solo consumen las partidas con un
            producto del contrato.
          </DialogDescription>
        </DialogHeader>
        {abierto ? <ListaDePedidos contrato={contrato} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ListaDePedidos({ contrato }: { contrato: ContratoMarco }) {
  const pedidos = useConsulta(["obra", "pedidos-ligables", contrato.id], () =>
    pedidosLigables(contrato.id),
  );
  const ligar = useMutacion({
    ejecutar: (pedidoId: string) => ligarPedido(contrato.id, pedidoId),
    exito: "Pedido ligado: su importe ya consume el saldo del contrato.",
  });

  if (pedidos.error) return <EstadoError error={pedidos.error} />;
  if (pedidos.cargando || !pedidos.datos) return <Skeleton className="h-40 w-full" />;
  if (pedidos.datos.length === 0) {
    return (
      <EmptyState
        icono={Link2}
        titulo="El cliente no tiene pedidos"
        descripcion="Cuando el cliente haga pedidos con productos del contrato, se podrán ligar aquí."
      />
    );
  }

  return (
    <ul className="flex max-h-[60dvh] flex-col divide-y divide-borde overflow-y-auto">
      {pedidos.datos.map(({ pedido, motivo }) => {
        const idMotivo = `ligar-motivo-${pedido.id}`;
        return (
          <li
            key={pedido.id}
            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2"
          >
            <div className="flex min-w-0 flex-col">
              <span className="font-mono text-sm">{pedido.folio}</span>
              <span className="text-xs text-texto-secundario">
                {formatFecha(pedido.fecha)} · <MoneyAmount valor={pedido.total} /> con IVA
              </span>
              {motivo ? <MotivoDeshabilitado id={idMotivo} motivo={motivo} /> : null}
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={motivo !== null || ligar.pendiente}
              aria-describedby={motivo ? idMotivo : undefined}
              onClick={() => void ligar.ejecutar(pedido.id)}
            >
              <Link2 aria-hidden />
              Ligar
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
