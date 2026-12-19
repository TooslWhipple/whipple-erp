"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { Controller, useFieldArray, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  EstadoError,
  ListaDesplegable,
  SelectorBuscable,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { repoClientes } from "@/modulos/catalogos";
import {
  ETIQUETA_ESTATUS_ACTIVO,
  esComponente,
  etiquetaDeActivo,
  repoActivos,
  repoSedes,
} from "@/modulos/mantenimiento";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";

import {
  esquemaServicio,
  partidaVacia,
  servicioVacio,
  type EntradaServicio,
  type ServicioFormulario,
} from "../datos/esquemas";
import { crearServicio } from "../datos/servicios";
import {
  ETIQUETA_LINEA_DE_SERVICIO,
  ETIQUETA_TIPO_DE_SERVICIO,
  LINEAS_DE_SERVICIO,
  TIPOS_DE_SERVICIO,
  zonasDe,
} from "../dominio/servicios";
import type { ServicioContratado } from "../dominio/tipos";

const OPCIONES_TIPO = TIPOS_DE_SERVICIO.map((tipo) => ({
  valor: tipo,
  etiqueta: ETIQUETA_TIPO_DE_SERVICIO[tipo],
}));

const OPCIONES_LINEA = LINEAS_DE_SERVICIO.map((linea) => ({
  valor: linea,
  etiqueta: ETIQUETA_LINEA_DE_SERVICIO[linea],
}));

/** Sin zona elegida todavía: la lista muestra la indicación y el esquema la rechaza. */
const SIN_ZONA = "";

/**
 * Alta de un servicio en la sucursal activa (paso 9): datos del contrato, zona
 * de una sede de la sucursal, equipos completos de la sucursal y las partidas
 * requeridas. El folio y las seis etapas se asignan al guardar.
 */
export function DialogoServicio({
  abierto,
  onAbiertoChange,
  onCreado,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  onCreado: (servicio: ServicioContratado) => void;
}) {
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const activos = useLista(repoActivos);
  const sedes = useLista(repoSedes);
  const listas = [clientes, usuarios, activos, sedes];
  const cargando = listas.some((l) => l.cargando);
  const error = listas.find((l) => l.error !== null)?.error ?? null;

  const form = useForm<ServicioFormulario, unknown, EntradaServicio>({
    resolver: zodResolver(esquemaServicio),
    defaultValues: servicioVacio(hoy()),
  });
  const { errors } = form.formState;
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "partidas",
  });

  useEffect(() => {
    if (abierto) form.reset(servicioVacio(hoy()));
  }, [abierto, form]);

  const guardar = useMutacion({
    ejecutar: (valores: EntradaServicio) => crearServicio(valores),
    exito: (creado) => `Servicio ${creado.folio} creado.`,
  });

  async function enviar(valores: EntradaServicio) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onCreado(resultado.salida);
      onAbiertoChange(false);
    }
  }

  const opcionesCliente = clientes.datos
    .filter((cliente) => cliente.activo)
    .map((cliente) => ({
      valor: cliente.id,
      etiqueta: cliente.nombre,
      descripcion: cliente.rfc,
    }));
  const opcionesResponsable = usuarios.datos
    .filter(
      (usuario) =>
        usuario.activo &&
        usuario.proveedorId === undefined &&
        usuario.clienteId === undefined,
    )
    .map((usuario) => ({
      valor: usuario.id,
      etiqueta: usuario.nombre,
      descripcion: usuario.cargo,
    }));
  const opcionesZona = [
    { valor: SIN_ZONA, etiqueta: "Elige la zona" },
    ...zonasDe(sedes.datos).map((zona) => ({ valor: zona, etiqueta: zona })),
  ];
  const equipos = activos.datos.filter((activo) => !esComponente(activo));

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>Nuevo servicio</DialogTitle>
          <DialogDescription>
            El folio y las seis etapas se asignan al guardar, en la sucursal activa.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <EstadoError error={error} />
        ) : cargando ? (
          <div className="grid gap-3" aria-busy>
            <Skeleton className="h-control w-full" />
            <Skeleton className="h-control w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <form
            onSubmit={form.handleSubmit(enviar)}
            noValidate
            className="grid gap-4 sm:grid-cols-2"
          >
            <div className="sm:col-span-2">
              <CampoFormulario
                etiqueta="Nombre"
                htmlFor="servicio-nombre"
                requerido
                error={errors.nombre?.message}
              >
                <Input
                  id="servicio-nombre"
                  aria-invalid={errors.nombre ? true : undefined}
                  {...form.register("nombre")}
                />
              </CampoFormulario>
            </div>
            <CampoFormulario
              etiqueta="Cliente"
              htmlFor="servicio-cliente"
              requerido
              error={errors.clienteId?.message}
            >
              <Controller
                control={form.control}
                name="clienteId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="servicio-cliente"
                    opciones={opcionesCliente}
                    valor={field.value || undefined}
                    onChange={field.onChange}
                    marcador="Elige el cliente"
                    vacio="Ningún cliente activo coincide."
                    aria-invalid={errors.clienteId ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Responsable"
              htmlFor="servicio-responsable"
              requerido
              error={errors.responsableId?.message}
            >
              <Controller
                control={form.control}
                name="responsableId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="servicio-responsable"
                    opciones={opcionesResponsable}
                    valor={field.value || undefined}
                    onChange={field.onChange}
                    marcador="Elige al responsable"
                    vacio="Ningún usuario activo coincide."
                    aria-invalid={errors.responsableId ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
            <Controller
              control={form.control}
              name="tipo"
              render={({ field }) => (
                <ListaDesplegable
                  id="servicio-tipo"
                  etiqueta="Tipo"
                  opciones={OPCIONES_TIPO}
                  valor={field.value}
                  onChange={field.onChange}
                />
              )}
            />
            <Controller
              control={form.control}
              name="linea"
              render={({ field }) => (
                <ListaDesplegable
                  id="servicio-linea"
                  etiqueta="Línea de servicio"
                  opciones={OPCIONES_LINEA}
                  valor={field.value}
                  onChange={field.onChange}
                />
              )}
            />
            <div className="flex flex-col gap-1">
              <Controller
                control={form.control}
                name="zona"
                render={({ field }) => (
                  <ListaDesplegable
                    id="servicio-zona"
                    etiqueta="Zona"
                    opciones={opcionesZona}
                    valor={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
              {errors.zona?.message ? (
                <p className="text-xs text-peligro">{errors.zona.message}</p>
              ) : null}
            </div>
            <CampoFormulario
              etiqueta="Importe"
              htmlFor="servicio-importe"
              requerido
              error={errors.importe?.message}
            >
              <Controller
                control={form.control}
                name="importe"
                render={({ field }) => (
                  <CampoMoneda
                    id="servicio-importe"
                    valor={Number.isFinite(field.value) ? field.value : undefined}
                    onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                    aria-invalid={errors.importe ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Inicio"
              htmlFor="servicio-inicio"
              requerido
              error={errors.inicio?.message}
            >
              <Input
                id="servicio-inicio"
                type="date"
                aria-invalid={errors.inicio ? true : undefined}
                {...form.register("inicio", { deps: ["fin"] })}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Fin"
              htmlFor="servicio-fin"
              requerido
              error={errors.fin?.message}
            >
              <Input
                id="servicio-fin"
                type="date"
                aria-invalid={errors.fin ? true : undefined}
                {...form.register("fin")}
              />
            </CampoFormulario>

            <fieldset className="flex min-w-0 flex-col gap-2 sm:col-span-2">
              <legend className="mb-1.5 text-xs font-medium text-texto">
                Equipos de la sucursal
              </legend>
              {equipos.length === 0 ? (
                <p className="text-sm text-texto-secundario">
                  La sucursal no tiene equipos completos registrados.
                </p>
              ) : (
                <Controller
                  control={form.control}
                  name="activoIds"
                  render={({ field }) => (
                    <ul className="flex max-h-48 flex-col gap-2 overflow-y-auto rounded-lg border border-borde p-3">
                      {equipos.map((activo) => (
                        <li key={activo.id}>
                          <Label className="text-sm font-normal">
                            <Checkbox
                              checked={field.value.includes(activo.id)}
                              onCheckedChange={(marcado) =>
                                field.onChange(
                                  marcado
                                    ? [...field.value, activo.id]
                                    : field.value.filter((x) => x !== activo.id),
                                )
                              }
                            />
                            <span className="flex min-w-0 flex-col">
                              <span className="break-words">
                                {etiquetaDeActivo(activo)}
                              </span>
                              <span className="text-xs text-texto-secundario">
                                {activo.zona} · {ETIQUETA_ESTATUS_ACTIVO[activo.estatus]}
                              </span>
                            </span>
                          </Label>
                        </li>
                      ))}
                    </ul>
                  )}
                />
              )}
            </fieldset>

            <fieldset className="flex min-w-0 flex-col gap-2 sm:col-span-2">
              <legend className="mb-1.5 text-xs font-medium text-texto">
                Partidas requeridas
              </legend>
              {fields.length === 0 ? (
                <p className="text-sm text-texto-secundario">
                  Sin partidas: el abasto del expediente queda en «—».
                </p>
              ) : null}
              {fields.map((campo, i) => {
                const errorPartida = errors.partidas?.[i];
                return (
                  <div
                    key={campo.id}
                    className="grid gap-2 rounded-lg border border-borde p-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto]"
                  >
                    <CampoFormulario
                      etiqueta={`Partida ${i + 1}`}
                      htmlFor={`servicio-partida-${i}-descripcion`}
                      requerido
                      error={errorPartida?.descripcion?.message}
                    >
                      <Input
                        id={`servicio-partida-${i}-descripcion`}
                        aria-invalid={errorPartida?.descripcion ? true : undefined}
                        {...form.register(`partidas.${i}.descripcion`)}
                      />
                    </CampoFormulario>
                    <CampoFormulario
                      etiqueta="Requerido"
                      htmlFor={`servicio-partida-${i}-requerido`}
                      requerido
                      error={errorPartida?.requerido?.message}
                    >
                      <Controller
                        control={form.control}
                        name={`partidas.${i}.requerido`}
                        render={({ field }) => (
                          <Input
                            id={`servicio-partida-${i}-requerido`}
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="any"
                            aria-invalid={errorPartida?.requerido ? true : undefined}
                            value={Number.isFinite(field.value) ? field.value : ""}
                            onChange={(e) =>
                              field.onChange(
                                e.target.value === ""
                                  ? Number.NaN
                                  : Number(e.target.value),
                              )
                            }
                            onBlur={field.onBlur}
                          />
                        )}
                      />
                    </CampoFormulario>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="self-end"
                      aria-label={`Quitar la partida ${i + 1}`}
                      onClick={() => remove(i)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                );
              })}
              <Button
                type="button"
                variant="outline"
                className="self-start"
                onClick={() => append(partidaVacia())}
              >
                <Plus aria-hidden />
                Agregar partida
              </Button>
            </fieldset>

            <div className="sm:col-span-2">
              <AccionesFormulario
                onCancelar={() => onAbiertoChange(false)}
                pendiente={guardar.pendiente}
                textoGuardar="Crear servicio"
              />
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
