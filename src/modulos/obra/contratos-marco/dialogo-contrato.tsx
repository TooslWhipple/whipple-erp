"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { Controller, useFieldArray, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  EstadoError,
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  repoClientes,
  repoProductos,
  type Cliente,
  type Producto,
} from "@/modulos/catalogos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";

import { guardarContratoMarco } from "../datos/servicios-contratos-marco";
import type { ContratoMarco } from "../dominio/contratos-marco";
import {
  PARTIDA_DE_CONTRATO_VACIA,
  contratoVacio,
  entradaDeContrato,
  esquemaContrato,
  formularioDeContrato,
  type ContratoFormulario,
} from "./esquemas";

/**
 * Alta o edición de un contrato marco: cliente, título, vigencia, monto
 * máximo y partidas del catálogo con su precio pactado. El error de la regla
 * se muestra en su campo sin cerrar.
 */
export function DialogoContrato({
  abierto,
  onAbiertoChange,
  contrato,
  onGuardado,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  /** Si viene, se edita. */
  contrato?: ContratoMarco;
  onGuardado?: (contrato: ContratoMarco) => void;
}) {
  const clientes = useLista(repoClientes);
  const productos = useLista(repoProductos);
  const cargando = clientes.cargando || productos.cargando;
  const error = clientes.error ?? productos.error;

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>
            {contrato ? `Editar ${contrato.folio}` : "Nuevo contrato marco"}
          </DialogTitle>
          <DialogDescription>
            Monto máximo en pesos sin IVA. Los pedidos que se le liguen consumen su saldo
            a su importe neto.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <EstadoError error={error} />
        ) : cargando ? (
          <Skeleton className="h-64 w-full" />
        ) : abierto ? (
          <FormularioContrato
            contrato={contrato}
            clientes={clientes.datos}
            productos={productos.datos}
            onListo={(guardado) => {
              onAbiertoChange(false);
              if (guardado) onGuardado?.(guardado);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** Nace con cada apertura y con las listas ya cargadas: empieza en el contrato o vacío. */
function FormularioContrato({
  contrato,
  clientes,
  productos,
  onListo,
}: {
  contrato?: ContratoMarco;
  clientes: readonly Cliente[];
  productos: readonly Producto[];
  onListo: (guardado?: ContratoMarco) => void;
}) {
  const form = useForm<ContratoFormulario>({
    resolver: zodResolver(esquemaContrato),
    defaultValues: contrato ? formularioDeContrato(contrato) : contratoVacio(hoy()),
  });
  const { errors } = form.formState;
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "partidas",
  });
  const guardar = useMutacion({
    ejecutar: (valores: ContratoFormulario) =>
      guardarContratoMarco(entradaDeContrato(valores, productos), contrato?.id),
    exito: (guardado) => `Contrato ${guardado.folio} guardado.`,
  });

  async function enviar(valores: ContratoFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) onListo(resultado.salida);
    else form.setError("root", { message: resultado.error.message });
  }

  const opcionesCliente = clientes
    .filter((c) => c.activo || c.id === contrato?.clienteId)
    .map((c) => ({ valor: c.id, etiqueta: c.nombre, descripcion: c.rfc }));
  const opcionesProducto = productos
    .filter((p) => p.activo || contrato?.partidas.some((x) => x.productoId === p.id))
    .map((p) => ({ valor: p.id, etiqueta: p.descripcion, descripcion: p.clave }));
  const porProducto = new Map(productos.map((p) => [p.id, p]));
  const errorPartidas = errors.partidas?.message ?? errors.partidas?.root?.message;

  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={form.handleSubmit(enviar)}
    >
      <div className="sm:col-span-2">
        <CampoFormulario
          etiqueta="Cliente"
          htmlFor="contrato-cliente"
          requerido
          error={errors.clienteId?.message}
        >
          <Controller
            control={form.control}
            name="clienteId"
            render={({ field }) => (
              <SelectorBuscable
                id="contrato-cliente"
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
      </div>
      <div className="sm:col-span-2">
        <CampoFormulario
          etiqueta="Título"
          htmlFor="contrato-titulo"
          requerido
          error={errors.titulo?.message}
        >
          <Input
            id="contrato-titulo"
            aria-invalid={errors.titulo ? true : undefined}
            {...form.register("titulo")}
          />
        </CampoFormulario>
      </div>
      <CampoFormulario
        etiqueta="Inicio de la vigencia"
        htmlFor="contrato-inicio"
        requerido
        error={errors.vigenciaInicio?.message}
      >
        <Input
          id="contrato-inicio"
          type="date"
          aria-invalid={errors.vigenciaInicio ? true : undefined}
          {...form.register("vigenciaInicio", { deps: ["vigenciaFin"] })}
        />
      </CampoFormulario>
      <CampoFormulario
        etiqueta="Fin de la vigencia"
        htmlFor="contrato-fin"
        requerido
        error={errors.vigenciaFin?.message}
      >
        <Input
          id="contrato-fin"
          type="date"
          aria-invalid={errors.vigenciaFin ? true : undefined}
          {...form.register("vigenciaFin")}
        />
      </CampoFormulario>
      <CampoFormulario
        etiqueta="Monto máximo (sin IVA)"
        htmlFor="contrato-monto"
        requerido
        error={errors.montoMaximo?.message}
      >
        <Controller
          control={form.control}
          name="montoMaximo"
          render={({ field }) => (
            <CampoMoneda
              id="contrato-monto"
              valor={Number.isFinite(field.value) ? field.value : undefined}
              onChange={(valor) => field.onChange(valor ?? Number.NaN)}
              aria-invalid={errors.montoMaximo ? true : undefined}
            />
          )}
        />
      </CampoFormulario>
      <div className="sm:col-span-2">
        <CampoFormulario
          etiqueta="Notas"
          htmlFor="contrato-notas"
          error={errors.notas?.message}
        >
          <Textarea
            id="contrato-notas"
            aria-invalid={errors.notas ? true : undefined}
            {...form.register("notas")}
          />
        </CampoFormulario>
      </div>

      <fieldset className="flex flex-col gap-3 sm:col-span-2">
        <legend className="mb-1.5 text-xs font-medium text-texto">
          Partidas con precio pactado <span className="text-peligro">*</span>
        </legend>
        {fields.map((campo, i) => (
          <div
            key={campo.id}
            className="grid gap-2 rounded-lg border border-borde p-3 sm:grid-cols-[minmax(0,1fr)_160px_auto] sm:items-center"
          >
            <label htmlFor={`contrato-partida-${i}-producto`} className="sr-only">
              Producto de la partida {i + 1}
            </label>
            <label htmlFor={`contrato-partida-${i}-precio`} className="sr-only">
              Precio pactado de la partida {i + 1}
            </label>
            <Controller
              control={form.control}
              name={`partidas.${i}.productoId`}
              rules={{ deps: ["partidas"] }}
              render={({ field }) => (
                <SelectorBuscable
                  id={`contrato-partida-${i}-producto`}
                  opciones={opcionesProducto}
                  valor={field.value || undefined}
                  onChange={(valor) => {
                    field.onChange(valor);
                    const elegido = porProducto.get(valor);
                    const precio = form.getValues(`partidas.${i}.precioPactado`);
                    if (elegido && !Number.isFinite(precio)) {
                      form.setValue(`partidas.${i}.precioPactado`, elegido.precioVenta);
                    }
                  }}
                  marcador="Busca un producto del catálogo"
                />
              )}
            />
            <Controller
              control={form.control}
              name={`partidas.${i}.precioPactado`}
              rules={{ deps: ["partidas"] }}
              render={({ field }) => (
                <CampoMoneda
                  id={`contrato-partida-${i}-precio`}
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  aria-invalid={errorPartidas ? true : undefined}
                />
              )}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Quitar la partida ${i + 1}`}
              onClick={() => remove(i)}
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        {errorPartidas ? (
          <p role="alert" className="text-xs text-peligro">
            {errorPartidas}
          </p>
        ) : null}
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={() => append(PARTIDA_DE_CONTRATO_VACIA)}
          >
            <Plus aria-hidden />
            Agregar partida
          </Button>
        </div>
      </fieldset>
      {errors.root?.message ? (
        <p role="alert" className="text-sm text-peligro sm:col-span-2">
          {errors.root.message}
        </p>
      ) : null}
      <div className="sm:col-span-2">
        <AccionesFormulario
          onCancelar={() => onListo()}
          pendiente={guardar.pendiente}
          textoGuardar="Guardar contrato"
        />
      </div>
    </form>
  );
}
