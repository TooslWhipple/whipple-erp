"use client";

import { useState } from "react";

import { CampoFormulario, MoneyAmount } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";

import { solicitarReposicion } from "../datos/servicios-abasto";
import { errorDePartidas, importeDeReposicion } from "../dominio/reposicion";
import type { PartidaDeReposicion, SolicitudDeReposicion } from "../dominio/tipos";
import type { RenglonDeReposicion } from "./agregados";

/**
 * «Revisar y autorizar» (decisión 12): las partidas sugeridas con su cantidad
 * editable y el importe al costo del catálogo. «Solicitar autorización» crea la
 * solicitud y su autorización; nada se ordena sin que alguien la autorice.
 */
export function DialogoReposicion({
  abierto,
  onAbiertoChange,
  renglones,
  almacenId,
  onSolicitada,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  renglones: readonly RenglonDeReposicion[];
  /** El almacén general de la sucursal activa, donde se recibirá la orden. */
  almacenId: string;
  onSolicitada: (solicitud: SolicitudDeReposicion) => void;
}) {
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [motivo, setMotivo] = useState("");

  const partidas: PartidaDeReposicion[] = renglones.map((r) => ({
    productoId: r.productoId,
    cantidad: cantidades[r.productoId] ?? r.sugerida,
    costoUnitario: r.costoUnitario,
  }));
  const error = errorDePartidas(partidas);
  const solicitar = useMutacion({
    ejecutar: () => solicitarReposicion({ almacenId, partidas, motivo }),
    exito: (s) => `Se pidió la autorización de ${s.folio}.`,
  });

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => {
        if (abrir) {
          setCantidades({});
          setMotivo("");
        }
        onAbiertoChange(abrir);
      }}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>Revisar la orden sugerida</DialogTitle>
          <DialogDescription>
            Ajusta las cantidades y pide la autorización: la orden de compra se crea hasta
            que alguien con permiso la autorice en la bandeja.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">Conexión de demostración</Badge>
          <span className="text-sm text-texto-secundario">
            Predicción simulada con el consumo real de la demo.
          </span>
        </div>
        <ul className="divide-y divide-borde">
          {renglones.map((renglon) => {
            const partida = partidas.find((p) => p.productoId === renglon.productoId);
            const id = `reposicion-${renglon.productoId}`;
            return (
              <li
                key={renglon.productoId}
                className="grid grid-cols-[minmax(0,1fr)_7rem_7rem] items-center gap-3 py-2"
              >
                <label htmlFor={id} className="min-w-0">
                  <span className="block truncate text-texto">{renglon.descripcion}</span>
                  <span className="text-xs text-texto-secundario">
                    {formatNumero(Math.round(renglon.dias * 10) / 10)} días · sugeridas{" "}
                    {formatNumero(renglon.sugerida)}
                  </span>
                </label>
                <Input
                  id={id}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={Number.isFinite(partida?.cantidad) ? partida?.cantidad : ""}
                  onChange={(evento) =>
                    setCantidades((previas) => ({
                      ...previas,
                      [renglon.productoId]: evento.target.valueAsNumber,
                    }))
                  }
                />
                <MoneyAmount
                  className="text-right"
                  valor={(partida?.cantidad ?? 0) * renglon.costoUnitario}
                />
              </li>
            );
          })}
        </ul>
        <p className="flex justify-between text-sm">
          <span className="text-texto-secundario">Importe sin IVA</span>
          <MoneyAmount valor={error ? 0 : importeDeReposicion(partidas)} />
        </p>
        {error ? <p className="text-sm text-peligro">{error}</p> : null}
        <CampoFormulario etiqueta="Motivo" htmlFor="reposicion-motivo" requerido>
          <Textarea
            id="reposicion-motivo"
            rows={2}
            value={motivo}
            onChange={(evento) => setMotivo(evento.target.value)}
          />
        </CampoFormulario>
        <DialogFooter>
          <Button variant="outline" onClick={() => onAbiertoChange(false)}>
            Volver
          </Button>
          <Button
            disabled={Boolean(error) || !motivo.trim() || solicitar.pendiente}
            onClick={async () => {
              const resultado = await solicitar.ejecutar(undefined);
              if (resultado.ok) {
                onAbiertoChange(false);
                onSolicitada(resultado.salida);
              }
            }}
          >
            Solicitar autorización
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
