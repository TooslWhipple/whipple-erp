"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import type { ColumnDef } from "@tanstack/react-table";
import { useForm } from "react-hook-form";
import { Check, CheckCheck, Play, X } from "lucide-react";

import {
  AccionesFormulario,
  CampoFormulario,
  DataTable,
  EmptyState,
  MoneyAmount,
  SoloConPermiso,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatPorcentaje } from "@/nucleo/formato";
import { ejecutarTarea } from "@/nucleo/programador";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { aprobarCambios, rechazarCambios } from "../datos/servicios";
import { describirIncremento } from "../dominio/precios";
import { tareaActualizacionDePrecios } from "../tareas";
import type { FilaCambio } from "./agregados";
import { esquemaRechazo, type RechazoFormulario } from "./esquemas";

function DialogoRechazo({
  cuantos,
  abierto,
  onAbiertoChange,
  onRechazar,
  pendiente,
}: {
  cuantos: number;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  onRechazar: (comentario: string) => Promise<boolean>;
  pendiente: boolean;
}) {
  const form = useForm<RechazoFormulario>({
    resolver: zodResolver(esquemaRechazo),
    defaultValues: { comentario: "" },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset({ comentario: "" });
  }, [abierto, form]);

  async function enviar(valores: RechazoFormulario) {
    if (await onRechazar(valores.comentario)) onAbiertoChange(false);
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>
            Rechazar {cuantos} {cuantos === 1 ? "cambio" : "cambios"} de precio
          </DialogTitle>
          <DialogDescription>
            El precio de los locales no cambia y la actualización no vuelve a proponer ese
            año.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Comentario"
            htmlFor="rechazo-cambios"
            requerido
            error={errors.comentario?.message}
          >
            <Textarea
              id="rechazo-cambios"
              aria-invalid={errors.comentario ? true : undefined}
              {...form.register("comentario")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={pendiente}
            textoGuardar="Rechazar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Cambios por aprobar (decisión 6): se eligen varios y se aprueban o rechazan
 * a la vez. «Ejecutar actualización ahora» corre la tarea en todas las
 * sucursales y deja su corrida en Tareas programadas.
 */
export function BandejaDeCambios({
  filas,
  cargando,
}: {
  filas: readonly FilaCambio[];
  cargando: boolean;
}) {
  const puedeAprobar = usePermiso("inmuebles.precios.aprobar");
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(new Set());
  const [rechazando, setRechazando] = useState(false);

  // Solo cuentan los elegidos que siguen en la bandeja (al cambiar de sucursal o al resolverse).
  const visibles = new Set(filas.map((f) => f.cambio.id));
  const seleccion = [...elegidos].filter((id) => visibles.has(id));
  const todos = filas.length > 0 && seleccion.length === filas.length;

  const aprobar = useMutacion({
    ejecutar: aprobarCambios,
    exito: (aprobados) =>
      `${aprobados.length} ${aprobados.length === 1 ? "cambio aprobado" : "cambios aprobados"}.`,
  });
  const rechazar = useMutacion({
    ejecutar: (comentario: string) => rechazarCambios(seleccion, comentario),
    exito: (rechazados) =>
      `${rechazados.length} ${rechazados.length === 1 ? "cambio rechazado" : "cambios rechazados"}.`,
  });
  const actualizar = useMutacion({
    ejecutar: () => ejecutarTarea(tareaActualizacionDePrecios, false),
    exito: (ejecucion) => `Actualización ejecutada. ${ejecucion.resumen}`,
  });

  function alternar(id: string, marcado: boolean) {
    setElegidos((actuales) => {
      const siguientes = new Set(actuales);
      if (marcado) siguientes.add(id);
      else siguientes.delete(id);
      return siguientes;
    });
  }

  async function aprobarSeleccion() {
    if ((await aprobar.ejecutar(seleccion)).ok) setElegidos(new Set());
  }

  async function rechazarSeleccion(comentario: string): Promise<boolean> {
    const resultado = await rechazar.ejecutar(comentario);
    if (resultado.ok) setElegidos(new Set());
    return resultado.ok;
  }

  const columnas: ColumnDef<FilaCambio>[] = [
    ...(puedeAprobar
      ? [
          {
            id: "elegir",
            header: () => (
              <Checkbox
                checked={todos}
                indeterminate={seleccion.length > 0 && !todos}
                aria-label="Elegir todos los cambios"
                onCheckedChange={(marcado) =>
                  setElegidos(
                    marcado ? new Set(filas.map((f) => f.cambio.id)) : new Set(),
                  )
                }
              />
            ),
            enableSorting: false,
            cell: ({ row }: { row: { original: FilaCambio } }) => (
              <Checkbox
                checked={seleccion.includes(row.original.cambio.id)}
                aria-label={`Elegir el cambio del local ${row.original.local.codigo}`}
                onCheckedChange={(marcado) => alternar(row.original.cambio.id, marcado)}
              />
            ),
          } satisfies ColumnDef<FilaCambio>,
        ]
      : []),
    {
      id: "local",
      header: "Local",
      accessorFn: (f) => `${f.local.codigo} ${f.plaza.nombre}`,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="font-mono font-medium">{row.original.local.codigo}</span>
          <span className="truncate text-xs text-texto-secundario">
            {row.original.plaza.nombre}
          </span>
        </span>
      ),
    },
    {
      id: "anio",
      header: "Año",
      accessorFn: (f) => f.cambio.anio,
    },
    {
      id: "regla",
      header: "Regla",
      accessorFn: (f) => describirIncremento(f.local.regla),
    },
    {
      id: "lista",
      header: "Lista",
      accessorFn: (f) => f.cambio.precioPropuesto,
      cell: ({ row }) => (
        <span className="inline-flex flex-col items-end">
          <MoneyAmount valor={row.original.cambio.precioPropuesto} />
          <span className="text-xs text-texto-secundario">
            antes <MoneyAmount valor={row.original.cambio.precioActual} />
          </span>
        </span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "minimo",
      header: "Mínimo",
      accessorFn: (f) => f.cambio.minimoPropuesto,
      cell: ({ row }) => (
        <span className="inline-flex flex-col items-end">
          <MoneyAmount valor={row.original.cambio.minimoPropuesto} />
          <span className="text-xs text-texto-secundario">
            antes <MoneyAmount valor={row.original.cambio.minimoActual} />
          </span>
        </span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "variacion",
      header: "Variación",
      accessorFn: (f) => f.cambio.variacionPct,
      cell: ({ getValue }) => (
        <span className="tabular-nums">
          {formatPorcentaje(getValue<number>() / 100, 2)}
        </span>
      ),
      meta: { alinear: "derecha" },
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      <SoloConPermiso permiso="inmuebles.precios.aprobar">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              disabled={seleccion.length === 0 || aprobar.pendiente}
              onClick={() => void aprobarSeleccion()}
            >
              {seleccion.length > 1 ? <CheckCheck aria-hidden /> : <Check aria-hidden />}
              Aprobar {seleccion.length > 0 ? `(${seleccion.length})` : ""}
            </Button>
            <Button
              variant="outline"
              disabled={seleccion.length === 0 || rechazar.pendiente}
              onClick={() => setRechazando(true)}
            >
              <X aria-hidden />
              Rechazar {seleccion.length > 0 ? `(${seleccion.length})` : ""}
            </Button>
          </div>
          <Button
            variant="outline"
            disabled={actualizar.pendiente}
            onClick={() => void actualizar.ejecutar(undefined)}
          >
            <Play aria-hidden />
            {actualizar.pendiente ? "Ejecutando…" : "Ejecutar actualización ahora"}
          </Button>
        </div>
      </SoloConPermiso>
      <DataTable
        columnas={columnas}
        datos={[...filas]}
        cargando={cargando}
        idDeFila={(f) => f.cambio.id}
        busqueda={{ marcador: "Buscar local o plaza" }}
        ocultarEnMovil={["regla", "minimo"]}
        vacio={
          <EmptyState
            icono={CheckCheck}
            titulo="Sin cambios por aprobar"
            descripcion="Los cambios anuales de las reglas semiautomáticas llegan aquí."
          />
        }
      />
      <DialogoRechazo
        cuantos={seleccion.length}
        abierto={rechazando}
        onAbiertoChange={setRechazando}
        onRechazar={rechazarSeleccion}
        pendiente={rechazar.pendiente}
      />
    </div>
  );
}
