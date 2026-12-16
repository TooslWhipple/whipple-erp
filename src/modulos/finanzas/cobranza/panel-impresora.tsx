"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bluetooth,
  BluetoothConnected,
  BluetoothOff,
  LoaderCircle,
  Printer,
} from "lucide-react";

import { SectionCard, StatusChip, type TonoChip } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

import {
  ETIQUETA_ESTADO_IMPRESORA,
  eventosPermitidos,
  transicionImpresora,
  type EstadoImpresora,
  type EventoImpresora,
} from "../dominio/ticket";

/** Lo que tarda la impresora simulada en sacar el ticket. */
const LATENCIA_IMPRESION_MS = 1_200;

const TONO_ESTADO: Record<EstadoImpresora, TonoChip> = {
  DESCONECTADA: "neutro",
  EMPAREJADA: "verde",
  IMPRIMIENDO: "azul",
  ERROR: "rojo",
};

/**
 * Impresora térmica Bluetooth simulada (decisión 17): emparejar, imprimir,
 * un error de papel con «Reintentar» y desconectar. No sale nada de la
 * aplicación: es una conexión de demostración.
 */
export function PanelImpresora({ folio }: { folio: string | undefined }) {
  const [estado, setEstado] = useState<EstadoImpresora>("DESCONECTADA");
  const [sinPapel, setSinPapel] = useState(false);
  const [impresos, setImpresos] = useState(0);
  const temporizador = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(temporizador.current), []);

  function aplicar(evento: EventoImpresora) {
    const siguiente = transicionImpresora(estado, evento);
    if (siguiente === undefined) return;
    setEstado(siguiente);
    if (siguiente === "IMPRIMIENDO") {
      temporizador.current = setTimeout(() => {
        if (sinPapel) {
          setEstado((actual) => transicionImpresora(actual, "FALLAR") ?? actual);
        } else {
          setEstado((actual) => transicionImpresora(actual, "TERMINAR") ?? actual);
          setImpresos((total) => total + 1);
        }
      }, LATENCIA_IMPRESION_MS);
    }
  }

  const permitidos = eventosPermitidos(estado);
  const Icono =
    estado === "DESCONECTADA"
      ? BluetoothOff
      : estado === "EMPAREJADA"
        ? BluetoothConnected
        : Bluetooth;

  return (
    <SectionCard
      titulo="Impresora Bluetooth"
      extra={<Badge variant="outline">Conexión de demostración</Badge>}
    >
      <div className="flex flex-col gap-3 text-sm">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <Icono aria-hidden className="size-4" />
            Térmica BT-58 (simulada)
          </span>
          <StatusChip
            tono={TONO_ESTADO[estado]}
            etiqueta={ETIQUETA_ESTADO_IMPRESORA[estado]}
          />
        </div>
        {estado === "ERROR" ? (
          <p role="alert" className="text-peligro">
            La impresora se quedó sin papel. Cambia el rollo y reintenta.
          </p>
        ) : null}
        <div className="flex items-center gap-2">
          <Checkbox
            id="impresora-sin-papel"
            checked={sinPapel}
            onCheckedChange={(valor) => setSinPapel(valor === true)}
          />
          <Label htmlFor="impresora-sin-papel" className="font-normal">
            Simular que se acaba el papel
          </Label>
        </div>
        <div className="flex flex-wrap gap-2">
          {permitidos.includes("EMPAREJAR") ? (
            <Button size="sm" variant="outline" onClick={() => aplicar("EMPAREJAR")}>
              <Bluetooth aria-hidden />
              Emparejar
            </Button>
          ) : null}
          {permitidos.includes("IMPRIMIR") ? (
            <Button size="sm" disabled={!folio} onClick={() => aplicar("IMPRIMIR")}>
              <Printer aria-hidden />
              {folio ? `Imprimir ${folio}` : "Sin ticket que imprimir"}
            </Button>
          ) : null}
          {estado === "IMPRIMIENDO" ? (
            <Button size="sm" disabled aria-live="polite">
              <LoaderCircle
                aria-hidden
                className="animate-spin motion-reduce:animate-none"
              />
              Imprimiendo…
            </Button>
          ) : null}
          {permitidos.includes("REINTENTAR") ? (
            <Button size="sm" onClick={() => aplicar("REINTENTAR")}>
              Reintentar
            </Button>
          ) : null}
          {permitidos.includes("DESCONECTAR") ? (
            <Button size="sm" variant="ghost" onClick={() => aplicar("DESCONECTAR")}>
              Desconectar
            </Button>
          ) : null}
        </div>
        {impresos > 0 ? (
          <p className="text-xs text-texto-secundario">
            {impresos} {impresos === 1 ? "ticket impreso" : "tickets impresos"} en esta
            sesión.
          </p>
        ) : null}
      </div>
    </SectionCard>
  );
}
