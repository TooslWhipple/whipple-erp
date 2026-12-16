"use client";

import { useState } from "react";

import {
  AccionesFormulario,
  CampoFormulario,
  SegmentedControl,
  SelectorBuscable,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { repoClientes } from "@/modulos/catalogos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { useAlcanceVentas } from "../comun/piezas";
import type { AvisoWhatsapp } from "../dominio/avisos";
import { visiblesPara } from "../dominio/visibilidad";
import { repoCotizaciones } from "../datos/repositorios";
import {
  proponerAvisoDeCotizacion,
  proponerAvisoDeSeguimiento,
} from "../datos/servicios-comercial";
import { cotizacionesParaAvisar } from "./agregados";

export type OrigenDeBorrador = "COTIZACION" | "SEGUIMIENTO";

const OPCIONES_ORIGEN: readonly { valor: OrigenDeBorrador; etiqueta: string }[] = [
  { valor: "COTIZACION", etiqueta: "Desde una cotización" },
  { valor: "SEGUIMIENTO", etiqueta: "Seguimiento a un cliente" },
];

/**
 * Borrador nuevo: desde una cotización enviada o aceptada y vigente, o de
 * seguimiento a un cliente activo. El texto sale de la plantilla del evento;
 * después se revisa y se envía desde su panel.
 */
export function DialogoAviso({
  abierto,
  onAbiertoChange,
  clienteInicial,
  onCreado,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  /** Abre el seguimiento con ese cliente ya elegido (`?cliente=`). */
  clienteInicial?: string;
  onCreado: (aviso: AvisoWhatsapp) => void;
}) {
  const clientes = useLista(repoClientes);
  const cotizaciones = useLista(repoCotizaciones);
  const { usuarioId, verEquipo } = useAlcanceVentas();
  const { sucursalActivaId } = useSesion();
  const [origen, setOrigen] = useState<OrigenDeBorrador>(
    clienteInicial ? "SEGUIMIENTO" : "COTIZACION",
  );
  const [cotizacionId, setCotizacionId] = useState<string | undefined>();
  const [clienteId, setClienteId] = useState<string | undefined>(clienteInicial);
  const [sinElegir, setSinElegir] = useState(false);

  const crear = useMutacion({
    ejecutar: (entrada: { origen: OrigenDeBorrador; id: string }) =>
      entrada.origen === "COTIZACION"
        ? proponerAvisoDeCotizacion(entrada.id)
        : proponerAvisoDeSeguimiento(entrada.id),
    exito: "Borrador listo: revísalo antes de enviarlo.",
  });

  const nombres = new Map(clientes.datos.map((c) => [c.id, c.nombre]));
  const elegibles = cotizacionesParaAvisar(
    visiblesPara(cotizaciones.datos, usuarioId, verEquipo),
    hoy(),
  );
  const opcionesCotizacion = elegibles.map((cotizacion) => ({
    valor: cotizacion.id,
    etiqueta: `${cotizacion.folio} · ${formatMoneda(cotizacion.total)}`,
    descripcion: `${
      (cotizacion.clienteId && nombres.get(cotizacion.clienteId)) ?? "Prospecto"
    } · vigente al ${formatFecha(cotizacion.vigencia)}`,
  }));
  const opcionesCliente = clientes.datos
    .filter((cliente) => cliente.activo)
    .map((cliente) => ({
      valor: cliente.id,
      etiqueta: cliente.nombre,
      descripcion: cliente.telefono ?? "Sin teléfono",
    }));
  const elegido = origen === "COTIZACION" ? cotizacionId : clienteId;

  async function enviar() {
    if (!elegido) {
      setSinElegir(true);
      return;
    }
    const resultado = await crear.ejecutar({ origen, id: elegido });
    if (resultado.ok) {
      onAbiertoChange(false);
      onCreado(resultado.salida);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !crear.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Nuevo borrador de aviso</DialogTitle>
          <DialogDescription>
            El texto sale de la plantilla del evento con los datos del documento. Nada se
            envía hasta que lo revises.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(evento) => {
            evento.preventDefault();
            void enviar();
          }}
        >
          <SegmentedControl<OrigenDeBorrador>
            etiqueta="Origen del borrador"
            opciones={OPCIONES_ORIGEN}
            valor={origen}
            onChange={setOrigen}
          />
          {origen === "COTIZACION" ? (
            <CampoFormulario
              etiqueta="Cotización"
              htmlFor="aviso-cotizacion"
              requerido
              error={sinElegir && !cotizacionId ? "Elige una cotización." : undefined}
            >
              <SelectorBuscable
                id="aviso-cotizacion"
                opciones={opcionesCotizacion}
                valor={cotizacionId}
                onChange={setCotizacionId}
                marcador="Busca por folio o cliente"
                vacio="No hay cotizaciones para avisar: solo las enviadas o aceptadas y vigentes."
              />
            </CampoFormulario>
          ) : (
            <CampoFormulario
              etiqueta="Cliente"
              htmlFor="aviso-cliente"
              requerido
              error={sinElegir && !clienteId ? "Elige un cliente." : undefined}
              ayuda={
                sucursalActivaId === null
                  ? "El aviso es de una sucursal: elige una arriba antes de crearlo."
                  : undefined
              }
            >
              <SelectorBuscable
                id="aviso-cliente"
                opciones={opcionesCliente}
                valor={clienteId}
                onChange={setClienteId}
                marcador="Busca un cliente activo"
              />
            </CampoFormulario>
          )}
          {origen === "COTIZACION" && elegibles.length === 0 && !cotizaciones.cargando ? (
            <p className="text-sm text-texto-secundario">
              No hay cotizaciones para avisar.
            </p>
          ) : null}
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={crear.pendiente}
            textoGuardar="Crear borrador"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
