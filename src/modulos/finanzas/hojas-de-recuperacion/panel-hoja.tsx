"use client";

import { useEffect, useState, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Ban, CalendarClock, PackageCheck } from "lucide-react";

import {
  AccionesFormulario,
  CampoFormulario,
  MoneyAmount,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatFecha, formatMomento } from "@/nucleo/formato";

import {
  ETIQUETA_CONDICION,
  ETIQUETA_ESTADO_HOJA,
  ETIQUETA_ORIGEN_HOJA,
  ETIQUETA_TIPO_HOJA,
  TONO_ESTADO_HOJA,
  hojaAbierta,
} from "../dominio/hojas-recuperacion";
import type { CuentaPorCobrar } from "../dominio/tipos";
import { cancelarHoja, programarHoja } from "../datos/servicios-hojas";
import type { FilaHoja } from "./agregados";
import { DialogoRecuperar } from "./dialogo-recuperar";
import {
  esquemaCancelar,
  esquemaProgramar,
  type CancelarFormulario,
  type ProgramarFormulario,
} from "./esquemas";

type Accion = "PROGRAMAR" | "RECUPERAR" | "CANCELAR" | null;

/**
 * Panel de una hoja: sus datos y, abierta y con permiso de edición,
 * «Programar» (fecha y responsable), «Recuperar» y «Cancelar» con motivo.
 */
export function PanelHoja({
  abierto,
  onCerrar,
  fila,
  cuenta,
}: {
  abierto: boolean;
  onCerrar: () => void;
  fila: FilaHoja | undefined;
  cuenta: CuentaPorCobrar | undefined;
}) {
  const [accion, setAccion] = useState<Accion>(null);
  if (!fila) return null;
  const { hoja } = fila;

  const datos: [string, ReactNode][] = [
    ["Tipo", ETIQUETA_TIPO_HOJA[hoja.tipo]],
    ["Origen", ETIQUETA_ORIGEN_HOJA[hoja.origen]],
    ["Cliente", fila.cliente],
    ["Factura", fila.factura],
    ["Monto", <MoneyAmount key="monto" valor={hoja.monto} />],
    ["Creada", formatMomento(hoja.creadoEn)],
  ];
  if (hoja.fechaProgramada) datos.push(["Programada", formatFecha(hoja.fechaProgramada)]);
  if (hoja.responsable) datos.push(["Responsable", hoja.responsable]);
  if (hoja.recuperadaEn) datos.push(["Recuperada", formatFecha(hoja.recuperadaEn)]);
  if (hoja.condicion) datos.push(["Condición", ETIQUETA_CONDICION[hoja.condicion]]);
  if (hoja.montoRecuperado !== undefined) {
    datos.push([
      "Recuperado",
      <MoneyAmount key="recuperado" valor={hoja.montoRecuperado} />,
    ]);
  }
  if (hoja.motivoCancelacion) datos.push(["Motivo", hoja.motivoCancelacion]);

  return (
    <>
      <PanelDetalle
        abierto={abierto}
        onCerrar={onCerrar}
        titulo={hoja.folio}
        subtitulo={hoja.concepto}
        estado={
          <StatusChip
            tono={TONO_ESTADO_HOJA[hoja.estado]}
            etiqueta={ETIQUETA_ESTADO_HOJA[hoja.estado]}
          />
        }
        secciones={[
          {
            titulo: "Datos",
            contenido: (
              <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1.5">
                {datos.map(([etiqueta, valor]) => (
                  <div key={etiqueta} className="contents">
                    <dt className="text-texto-secundario">{etiqueta}</dt>
                    <dd>{valor}</dd>
                  </div>
                ))}
              </dl>
            ),
          },
        ]}
        acciones={
          hojaAbierta(hoja) ? (
            <SoloConPermiso permiso="finanzas.hojas-recuperacion.editar">
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="destructive" onClick={() => setAccion("CANCELAR")}>
                  <Ban aria-hidden />
                  Cancelar
                </Button>
                <Button variant="outline" onClick={() => setAccion("PROGRAMAR")}>
                  <CalendarClock aria-hidden />
                  {hoja.estado === "PROGRAMADA" ? "Reprogramar" : "Programar"}
                </Button>
                <Button onClick={() => setAccion("RECUPERAR")}>
                  <PackageCheck aria-hidden />
                  Recuperar
                </Button>
              </div>
            </SoloConPermiso>
          ) : undefined
        }
      />
      <DialogoProgramar
        abierto={accion === "PROGRAMAR"}
        onCerrar={() => setAccion(null)}
        hojaId={hoja.id}
        folio={hoja.folio}
      />
      <DialogoRecuperar
        abierto={accion === "RECUPERAR"}
        onAbiertoChange={(abrir) => !abrir && setAccion(null)}
        hoja={hoja}
        cuenta={cuenta}
      />
      <DialogoCancelar
        abierto={accion === "CANCELAR"}
        onCerrar={() => setAccion(null)}
        hojaId={hoja.id}
        folio={hoja.folio}
      />
    </>
  );
}

function DialogoProgramar({
  abierto,
  onCerrar,
  hojaId,
  folio,
}: {
  abierto: boolean;
  onCerrar: () => void;
  hojaId: string;
  folio: string;
}) {
  const fechaHoy = hoy();
  const form = useForm<ProgramarFormulario>({
    resolver: zodResolver(esquemaProgramar),
    defaultValues: { fecha: fechaHoy, responsable: "" },
  });
  const { errors } = form.formState;
  useEffect(() => {
    if (abierto) form.reset({ fecha: fechaHoy, responsable: "" });
  }, [abierto, fechaHoy, form]);
  const programar = useMutacion({
    ejecutar: (valores: ProgramarFormulario) =>
      programarHoja(hojaId, valores.fecha, valores.responsable),
    exito: (hoja) => `Hoja ${hoja.folio} programada.`,
  });

  async function enviar(valores: ProgramarFormulario) {
    const resultado = await programar.ejecutar(valores);
    if (resultado.ok) onCerrar();
  }

  return (
    <Dialog open={abierto} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Programar {folio}</DialogTitle>
          <DialogDescription>Cuándo y quién hará la recuperación.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="flex flex-col gap-4"
        >
          <CampoFormulario
            etiqueta="Fecha"
            htmlFor="programar-fecha"
            requerido
            error={errors.fecha?.message}
          >
            <Input
              id="programar-fecha"
              type="date"
              min={fechaHoy}
              {...form.register("fecha")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Responsable"
            htmlFor="programar-responsable"
            requerido
            error={errors.responsable?.message}
          >
            <Input id="programar-responsable" {...form.register("responsable")} />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={programar.pendiente}
            textoGuardar="Programar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DialogoCancelar({
  abierto,
  onCerrar,
  hojaId,
  folio,
}: {
  abierto: boolean;
  onCerrar: () => void;
  hojaId: string;
  folio: string;
}) {
  const form = useForm<CancelarFormulario>({
    resolver: zodResolver(esquemaCancelar),
    defaultValues: { motivo: "" },
  });
  const { errors } = form.formState;
  useEffect(() => {
    if (abierto) form.reset({ motivo: "" });
  }, [abierto, form]);
  const cancelar = useMutacion({
    ejecutar: (valores: CancelarFormulario) => cancelarHoja(hojaId, valores.motivo),
    exito: (hoja) => `Hoja ${hoja.folio} cancelada.`,
  });

  async function enviar(valores: CancelarFormulario) {
    const resultado = await cancelar.ejecutar(valores);
    if (resultado.ok) onCerrar();
  }

  return (
    <Dialog open={abierto} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Cancelar {folio}</DialogTitle>
          <DialogDescription>La hoja se cierra sin recuperar nada.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="flex flex-col gap-4"
        >
          <CampoFormulario
            etiqueta="Motivo"
            htmlFor="cancelar-motivo"
            requerido
            error={errors.motivo?.message}
          >
            <Textarea id="cancelar-motivo" {...form.register("motivo")} />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={cancelar.pendiente}
            textoGuardar="Cancelar hoja"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
