"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  DialogoConfirmar,
  MoneyAmount,
  SelectorBuscable,
} from "@/components/shared";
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
  CLASIFICACIONES_GASTO,
  ETIQUETA_CLASIFICACION,
  repoClientes,
  type ClasificacionGasto,
} from "@/modulos/catalogos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { TASA_IVA } from "@/nucleo/dinero";
import { hoy } from "@/nucleo/fechas";
import { formatPorcentaje } from "@/nucleo/formato";
import { repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { repoProyectos } from "../datos/repositorios";
import {
  ESTADOS_PROYECTO,
  ETIQUETA_ESTADO_PROYECTO,
  importesDeVenta,
  presupuestoTotal,
  rentabilidadEsperada,
  siguienteClaveProyecto,
} from "../dominio/reglas";
import type { EstadoProyecto, Proyecto } from "../dominio/tipos";
import {
  datosDeProyecto,
  esquemaProyecto,
  formularioDeProyecto,
  proyectoVacio,
  type ProyectoFormulario,
} from "./esquemas";
import { Renglon } from "./renglon";

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";

/** Al crear no se ofrece "Cancelado": un proyecto se cancela al editarlo. */
const ESTADOS_AL_CREAR = ESTADOS_PROYECTO.filter((estado) => estado !== "CANCELADO");

function numero(valor: number): number {
  return Number.isFinite(valor) ? valor : 0;
}

/**
 * Alta y edición de un proyecto. Al crear, la clave se asigna con la sucursal
 * activa; con "Todas" no se puede guardar. Pasar a "Cancelado" pide confirmación.
 */
export function DialogoProyecto({
  abierto,
  onAbiertoChange,
  proyecto,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  proyecto?: Proyecto;
}) {
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const [porCancelar, setPorCancelar] = useState<ProyectoFormulario | null>(null);

  const form = useForm<ProyectoFormulario>({
    resolver: zodResolver(esquemaProyecto),
    defaultValues: proyecto ? formularioDeProyecto(proyecto) : proyectoVacio(hoy()),
  });
  const { errors } = form.formState;
  const [subtotalVenta, presupuesto] = useWatch({
    control: form.control,
    name: ["subtotalVenta", "presupuesto"],
  });

  useEffect(() => {
    if (abierto) {
      form.reset(proyecto ? formularioDeProyecto(proyecto) : proyectoVacio(hoy()));
    }
  }, [abierto, proyecto, form]);

  const opcionesCliente = clientes.datos
    .filter((cliente) => cliente.activo || cliente.id === proyecto?.clienteId)
    .map((cliente) => ({
      valor: cliente.id,
      etiqueta: cliente.nombre,
      descripcion: cliente.rfc,
    }));
  const opcionesResponsable = usuarios.datos
    .filter(
      (usuario) =>
        (usuario.activo && usuario.proveedorId === undefined) ||
        usuario.id === proyecto?.responsableId,
    )
    .map((usuario) => ({
      valor: usuario.id,
      etiqueta: usuario.nombre,
      descripcion: usuario.cargo,
    }));
  const estados = proyecto ? ESTADOS_PROYECTO : ESTADOS_AL_CREAR;

  const guardar = useMutacion({
    ejecutar: async (valores: ProyectoFormulario) => {
      const datos = datosDeProyecto(valores);
      if (proyecto) {
        return repoProyectos.actualizar(proyecto.id, datos);
      }
      const contexto = contextoDatos();
      if (contexto.sucursalActivaId === null) {
        throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
      }
      const sucursal = await repoSucursales.obtener(contexto.sucursalActivaId);
      if (!sucursal) {
        throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
      }
      // Consecutivo con las claves de todas las sucursales (contrato C1.11).
      const claves = (await repoProyectos.listarTodas()).map((p) => p.clave);
      const clave = siguienteClaveProyecto(
        sucursal.codigo,
        claves,
        Number(contexto.hoy.slice(0, 4)),
      );
      return repoProyectos.crear({ ...datos, clave });
    },
    exito: (salida) =>
      proyecto ? "Proyecto actualizado." : `Proyecto ${salida.clave} creado.`,
  });

  async function guardarYCerrar(valores: ProyectoFormulario): Promise<void> {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      setPorCancelar(null);
      onAbiertoChange(false);
    }
  }

  async function enviar(valores: ProyectoFormulario) {
    if (valores.estado === "CANCELADO" && proyecto?.estado !== "CANCELADO") {
      setPorCancelar(valores);
      return;
    }
    await guardarYCerrar(valores);
  }

  const venta = importesDeVenta(numero(subtotalVenta));
  const capturado = {
    subtotalVenta: venta.subtotalVenta,
    presupuesto: {
      MATERIALES: numero(presupuesto.MATERIALES),
      MANO_DE_OBRA: numero(presupuesto.MANO_DE_OBRA),
      OTROS: numero(presupuesto.OTROS),
    },
  };

  function campoImporte(
    nombre: "subtotalVenta" | `presupuesto.${ClasificacionGasto}`,
    id: string,
  ) {
    return (
      <Controller
        control={form.control}
        name={nombre}
        render={({ field, fieldState }) => (
          <CampoMoneda
            id={id}
            valor={Number.isFinite(field.value) ? field.value : undefined}
            onChange={(valor) => field.onChange(valor ?? Number.NaN)}
            aria-invalid={fieldState.error ? true : undefined}
          />
        )}
      />
    );
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>
            {proyecto ? `Editar proyecto ${proyecto.clave}` : "Nuevo proyecto"}
          </DialogTitle>
          <DialogDescription>
            {proyecto
              ? "Los campos con asterisco son obligatorios."
              : "La clave se asigna al guardar, con el código de la sucursal activa."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Nombre"
              htmlFor="proyecto-nombre"
              requerido
              error={errors.nombre?.message}
            >
              <Input
                id="proyecto-nombre"
                aria-invalid={errors.nombre ? true : undefined}
                {...form.register("nombre")}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Cliente"
            htmlFor="proyecto-cliente"
            requerido
            error={errors.clienteId?.message}
          >
            <Controller
              control={form.control}
              name="clienteId"
              render={({ field }) => (
                <SelectorBuscable
                  id="proyecto-cliente"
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
            htmlFor="proyecto-responsable"
            requerido
            error={errors.responsableId?.message}
          >
            <Controller
              control={form.control}
              name="responsableId"
              render={({ field }) => (
                <SelectorBuscable
                  id="proyecto-responsable"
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
          <CampoFormulario
            etiqueta="Estado"
            htmlFor="proyecto-estado"
            requerido
            error={errors.estado?.message}
          >
            <Controller
              control={form.control}
              name="estado"
              render={({ field }) => (
                <Select
                  items={ETIQUETA_ESTADO_PROYECTO}
                  value={field.value}
                  onValueChange={(valor) =>
                    field.onChange((valor as EstadoProyecto | null) ?? "PLANEACION")
                  }
                >
                  <SelectTrigger id="proyecto-estado" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {estados.map((estado) => (
                      <SelectItem key={estado} value={estado}>
                        {ETIQUETA_ESTADO_PROYECTO[estado]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Ubicación"
            htmlFor="proyecto-ubicacion"
            error={errors.ubicacion?.message}
          >
            <Input
              id="proyecto-ubicacion"
              placeholder="Municipio, estado"
              aria-invalid={errors.ubicacion ? true : undefined}
              {...form.register("ubicacion")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Inicio"
            htmlFor="proyecto-inicio"
            requerido
            error={errors.fechaInicio?.message}
          >
            <Input
              id="proyecto-inicio"
              type="date"
              aria-invalid={errors.fechaInicio ? true : undefined}
              {...form.register("fechaInicio")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Fin estimado"
            htmlFor="proyecto-fin"
            error={errors.fechaFinEstimada?.message}
          >
            <Input
              id="proyecto-fin"
              type="date"
              aria-invalid={errors.fechaFinEstimada ? true : undefined}
              {...form.register("fechaFinEstimada", {
                onChange: () => void form.trigger("fechaFinEstimada"),
              })}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Descripción"
              htmlFor="proyecto-descripcion"
              error={errors.descripcion?.message}
            >
              <Textarea
                id="proyecto-descripcion"
                aria-invalid={errors.descripcion ? true : undefined}
                {...form.register("descripcion")}
              />
            </CampoFormulario>
          </div>

          <fieldset className="flex flex-col gap-3 rounded-lg border border-borde p-4">
            <legend className="px-1 text-xs font-medium text-texto-secundario">
              Venta
            </legend>
            <CampoFormulario
              etiqueta="Subtotal (sin IVA)"
              htmlFor="proyecto-subtotal"
              requerido
              error={errors.subtotalVenta?.message}
            >
              {campoImporte("subtotalVenta", "proyecto-subtotal")}
            </CampoFormulario>
            <Renglon etiqueta={`IVA (${formatPorcentaje(TASA_IVA, 0)})`}>
              <MoneyAmount valor={venta.ivaVenta} />
            </Renglon>
            <Renglon etiqueta="Valor de venta">
              <MoneyAmount valor={venta.valorVenta} />
            </Renglon>
          </fieldset>

          <fieldset className="flex flex-col gap-3 rounded-lg border border-borde p-4">
            <legend className="px-1 text-xs font-medium text-texto-secundario">
              Presupuesto de costo (sin IVA)
            </legend>
            {CLASIFICACIONES_GASTO.map((clasificacion) => (
              <CampoFormulario
                key={clasificacion}
                etiqueta={ETIQUETA_CLASIFICACION[clasificacion]}
                htmlFor={`proyecto-presupuesto-${clasificacion}`}
                requerido
                error={errors.presupuesto?.[clasificacion]?.message}
              >
                {campoImporte(
                  `presupuesto.${clasificacion}`,
                  `proyecto-presupuesto-${clasificacion}`,
                )}
              </CampoFormulario>
            ))}
            <Renglon etiqueta="Presupuesto total">
              <MoneyAmount valor={presupuestoTotal(capturado)} />
            </Renglon>
            <Renglon etiqueta="Rentabilidad esperada">
              <MoneyAmount valor={rentabilidadEsperada(capturado)} conSigno />
            </Renglon>
          </fieldset>

          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={proyecto ? "Guardar cambios" : "Crear proyecto"}
            />
          </div>
        </form>

        {proyecto ? (
          <DialogoConfirmar
            abierto={porCancelar !== null}
            onAbiertoChange={(abrir) => !abrir && setPorCancelar(null)}
            destructivo
            titulo={`¿Cancelar el proyecto ${proyecto.clave}?`}
            descripcion="Quedará como cancelado y dejará de contar en el valor contratado. Sus datos se conservan y puedes cambiarle el estado después."
            textoConfirmar="Cancelar proyecto"
            onConfirmar={async () => {
              if (porCancelar) {
                await guardarYCerrar(porCancelar);
              }
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
