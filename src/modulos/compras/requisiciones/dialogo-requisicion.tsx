"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";

import {
  AccionesFormulario,
  CampoFormulario,
  SelectorBuscable,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  ETIQUETA_UNIDAD,
  UNIDADES,
  repoProductos,
  type Unidad,
} from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy, sumarDias } from "@/nucleo/fechas";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";

import { SelectOpcional } from "../comun/piezas";
import type { Requisicion } from "../dominio/tipos";
import { crearRequisicion, editarRequisicion } from "../datos/servicios";
import {
  PARTIDA_VACIA,
  datosDeRequisicion,
  esquemaRequisicion,
  formularioDeRequisicion,
  requisicionVacia,
  type RequisicionFormulario,
  type RequisicionValidada,
} from "./esquemas";

/** Opción del selector de producto que deja la partida como descripción libre. */
const LIBRE = "__libre";

/**
 * Alta y edición de una requisición en borrador: proyecto opcional, fecha en
 * que se necesita y partidas de producto del catálogo o de descripción libre.
 */
export function DialogoRequisicion({
  abierto,
  onAbiertoChange,
  requisicion,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  requisicion?: Requisicion;
}) {
  const productos = useLista(repoProductos);
  const proyectos = useLista(repoProyectos);
  const conProyectos = useModuloActivo("proyectos");
  const fechaHoy = hoy();
  const fechaBase = requisicion?.fecha ?? fechaHoy;

  const esquema = useMemo(() => esquemaRequisicion(fechaBase), [fechaBase]);
  const valoresIniciales = useMemo(
    () =>
      requisicion
        ? formularioDeRequisicion(requisicion)
        : requisicionVacia(sumarDias(fechaHoy, 7)),
    [requisicion, fechaHoy],
  );
  const form = useForm<RequisicionFormulario, unknown, RequisicionValidada>({
    resolver: zodResolver(esquema),
    defaultValues: valoresIniciales,
  });
  const { errors } = form.formState;
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "partidas",
  });
  const partidas = useWatch({ control: form.control, name: "partidas" });

  useEffect(() => {
    if (abierto) {
      form.reset(valoresIniciales);
    }
  }, [abierto, valoresIniciales, form]);

  const porProducto = useMemo(
    () => new Map(productos.datos.map((p) => [p.id, p])),
    [productos.datos],
  );
  const opcionesProducto = [
    {
      valor: LIBRE,
      etiqueta: "Descripción libre",
      descripcion: "Algo que no está en el catálogo",
    },
    ...productos.datos
      .filter((p) => p.activo)
      .map((p) => ({ valor: p.id, etiqueta: p.descripcion, descripcion: p.clave })),
  ];
  const opcionesProyecto = proyectos.datos
    .filter(
      (p) =>
        p.estado === "EN_CURSO" ||
        p.estado === "PLANEACION" ||
        p.id === requisicion?.proyectoId,
    )
    .map((p) => ({ valor: p.id, etiqueta: `${p.clave} · ${p.nombre}` }));

  const guardar = useMutacion({
    ejecutar: (valores: RequisicionValidada) =>
      requisicion
        ? editarRequisicion(requisicion.id, datosDeRequisicion(valores))
        : crearRequisicion(datosDeRequisicion(valores)),
    exito: (salida) =>
      requisicion
        ? `Requisición ${salida.folio} actualizada.`
        : `Requisición ${salida.folio} creada como borrador.`,
  });

  async function enviar(valores: RequisicionValidada) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  const errorPartidas = errors.partidas?.message ?? errors.partidas?.root?.message;

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>
            {requisicion
              ? `Editar requisición ${requisicion.folio}`
              : "Nueva requisición"}
          </DialogTitle>
          <DialogDescription>
            Se guarda como borrador; cuando esté lista, solicítala para que la aprueben.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          {conProyectos ? (
            <CampoFormulario etiqueta="Proyecto" htmlFor="req-proyecto">
              <Controller
                control={form.control}
                name="proyectoId"
                render={({ field }) => (
                  <SelectOpcional
                    id="req-proyecto"
                    valor={field.value}
                    onChange={field.onChange}
                    opciones={opcionesProyecto}
                    ninguna="Sin proyecto"
                  />
                )}
              />
            </CampoFormulario>
          ) : null}
          <CampoFormulario
            etiqueta="Se necesita para"
            htmlFor="req-fecha-requerida"
            requerido
            error={errors.fechaRequerida?.message}
          >
            <Input
              id="req-fecha-requerida"
              type="date"
              min={fechaBase}
              aria-invalid={errors.fechaRequerida ? true : undefined}
              {...form.register("fechaRequerida")}
            />
          </CampoFormulario>

          <fieldset className="flex flex-col gap-3 sm:col-span-2">
            <legend className="mb-1.5 text-xs font-medium text-texto">
              Partidas <span className="text-peligro">*</span>
            </legend>
            {fields.map((campo, i) => {
              const productoId = partidas?.[i]?.productoId ?? "";
              const producto = productoId ? porProducto.get(productoId) : undefined;
              const errorPartida = errors.partidas?.[i];
              return (
                <div
                  key={campo.id}
                  className="grid gap-2 rounded-lg border border-borde p-3 sm:grid-cols-[minmax(0,1fr)_104px_120px_auto] sm:items-start"
                >
                  <div className="flex min-w-0 flex-col gap-2">
                    <Controller
                      control={form.control}
                      name={`partidas.${i}.productoId`}
                      render={({ field }) => (
                        <SelectorBuscable
                          id={`req-partida-${i}-producto`}
                          opciones={opcionesProducto}
                          valor={field.value || undefined}
                          onChange={(valor) => {
                            const elegido =
                              valor === LIBRE ? undefined : porProducto.get(valor);
                            field.onChange(elegido ? elegido.id : "");
                            if (elegido) {
                              form.setValue(`partidas.${i}.unidad`, elegido.unidad);
                              form.setValue(`partidas.${i}.descripcion`, "");
                              form.clearErrors(`partidas.${i}.descripcion`);
                            }
                          }}
                          marcador="Busca un producto del catálogo"
                          aria-invalid={errorPartida?.productoId ? true : undefined}
                        />
                      )}
                    />
                    {producto ? null : (
                      <Input
                        aria-label={`Descripción de la partida ${i + 1}`}
                        placeholder="Describe lo que pides"
                        aria-invalid={errorPartida?.descripcion ? true : undefined}
                        {...form.register(`partidas.${i}.descripcion`)}
                      />
                    )}
                    {errorPartida?.descripcion?.message ? (
                      <p className="text-xs text-peligro">
                        {errorPartida.descripcion.message}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-col gap-1">
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      placeholder="Cantidad"
                      aria-label={`Cantidad de la partida ${i + 1}`}
                      className="tabular-nums"
                      aria-invalid={errorPartida?.cantidad ? true : undefined}
                      {...form.register(`partidas.${i}.cantidad`, {
                        valueAsNumber: true,
                      })}
                    />
                    {errorPartida?.cantidad?.message ? (
                      <p className="text-xs text-peligro">
                        {errorPartida.cantidad.message}
                      </p>
                    ) : null}
                  </div>
                  <Controller
                    control={form.control}
                    name={`partidas.${i}.unidad`}
                    render={({ field }) => (
                      <Select
                        items={ETIQUETA_UNIDAD}
                        value={field.value}
                        disabled={producto !== undefined}
                        onValueChange={(valor) =>
                          valor && field.onChange(valor as Unidad)
                        }
                      >
                        <SelectTrigger
                          className="w-full"
                          aria-label={`Unidad de la partida ${i + 1}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {UNIDADES.map((unidad) => (
                            <SelectItem key={unidad} value={unidad}>
                              {ETIQUETA_UNIDAD[unidad]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar la partida ${i + 1}`}
                    disabled={fields.length === 1}
                    onClick={() => remove(i)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              );
            })}
            {errorPartidas ? (
              <p className="text-xs text-peligro">{errorPartidas}</p>
            ) : null}
            <div>
              <Button
                type="button"
                variant="outline"
                onClick={() => append(PARTIDA_VACIA)}
              >
                <Plus aria-hidden />
                Agregar partida
              </Button>
            </div>
          </fieldset>

          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Notas"
              htmlFor="req-notas"
              error={errors.notas?.message}
            >
              <Textarea id="req-notas" {...form.register("notas")} />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={requisicion ? "Guardar cambios" : "Crear borrador"}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
