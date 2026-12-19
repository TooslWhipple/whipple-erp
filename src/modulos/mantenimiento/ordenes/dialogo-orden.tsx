"use client";

import { useEffect, useMemo, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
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
import { repoProveedores } from "@/modulos/catalogos";
import { repoAutorizaciones } from "@/nucleo/autorizaciones";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatMoneda } from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";
import { cn } from "@/lib/utils";

import {
  repoActivos,
  repoCentros,
  repoOrdenes,
  repoPresupuestos,
  repoSedes,
} from "../datos/repositorios";
import { crearOrden, editarOrden, type EntradaOrden } from "../datos/servicios";
import { etiquetaDeActivo } from "../dominio/activos";
import {
  CATEGORIAS,
  ETIQUETA_CATEGORIA,
  ETIQUETA_TIPO_ORDEN,
  TIPOS_ORDEN,
} from "../dominio/ordenes";
import {
  accionAlGuardar,
  excedenteDeOrden,
  sobregiroVigente,
} from "../dominio/presupuesto";
import type { OrdenDeMantenimiento } from "../dominio/tipos";
import {
  SIN_ELEGIR,
  entradaDeFormulario,
  esquemaOrden,
  formularioDeOrden,
  type InicialesOrden,
  type OrdenFormulario,
} from "./esquemas";

/** Recuadro de aviso del módulo: atención (ámbar) o error (rojo). */
export function Aviso({
  tono = "atencion",
  children,
}: {
  tono?: "atencion" | "peligro";
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      className={cn(
        "rounded-md border px-3 py-2 text-sm text-texto",
        tono === "atencion"
          ? "border-atencion bg-atencion-sutil"
          : "border-peligro bg-peligro-sutil",
      )}
    >
      {children}
    </div>
  );
}

const ITEMS_TIPO = Object.fromEntries(
  TIPOS_ORDEN.map((t) => [t, ETIQUETA_TIPO_ORDEN[t]]),
);
const ITEMS_CATEGORIA = Object.fromEntries(
  CATEGORIAS.map((c) => [c, ETIQUETA_CATEGORIA[c]]),
);

/**
 * Alta y edición de una orden. Acepta valores iniciales (centro, activo, horas
 * objetivo) para que Talleres y Activos lo reutilicen, y avisa antes de
 * guardar si la orden deja al centro en sobregiro (decisión 6).
 */
export function DialogoOrden({
  abierto,
  onAbiertoChange,
  orden,
  iniciales = {},
  centroFijo = false,
  guardar,
  onGuardada,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  /** Con orden, edita; sin ella, da de alta. */
  orden?: OrdenDeMantenimiento;
  iniciales?: InicialesOrden;
  /** El centro lo decide quien abre el diálogo (p. ej. el taller). */
  centroFijo?: boolean;
  /** Sustituye a `crearOrden` (p. ej. abrir la orden de un activo en taller). */
  guardar?: (entrada: EntradaOrden) => Promise<OrdenDeMantenimiento>;
  onGuardada?: (orden: OrdenDeMantenimiento) => void;
}) {
  const { usuario } = useSesion();
  const centros = useLista(repoCentros);
  const activos = useLista(repoActivos);
  const proveedores = useLista(repoProveedores);
  const sedes = useLista(repoSedes);
  const ordenes = useLista(repoOrdenes);
  const presupuestos = useLista(repoPresupuestos);
  const autorizaciones = useLista(repoAutorizaciones);

  const form = useForm<OrdenFormulario>({
    resolver: zodResolver(esquemaOrden),
    defaultValues: formularioDeOrden(orden, iniciales, hoy()),
  });
  const { errors } = form.formState;

  // Los valores iniciales llegan como campos sueltos: un objeto nuevo en cada render
  // del padre no debe reiniciar el formulario mientras se captura.
  const {
    centroId: centroInicial,
    activoId: activoInicial,
    equipo: equipoInicial,
  } = iniciales;
  const {
    horasObjetivo: horasIniciales,
    tipo: tipoInicial,
    sedeId: sedeInicial,
  } = iniciales;
  useEffect(() => {
    if (!abierto) return;
    form.reset(
      formularioDeOrden(
        orden,
        {
          centroId: centroInicial,
          activoId: activoInicial,
          equipo: equipoInicial,
          horasObjetivo: horasIniciales,
          tipo: tipoInicial,
          sedeId: sedeInicial,
        },
        hoy(),
      ),
    );
  }, [
    abierto,
    form,
    orden,
    centroInicial,
    activoInicial,
    equipoInicial,
    horasIniciales,
    tipoInicial,
    sedeInicial,
  ]);

  const [centroId, fechaProgramada, costoEstimado] = useWatch({
    control: form.control,
    name: ["centroId", "fechaProgramada", "costoEstimado"],
  });

  const sobregiro = useMemo(() => {
    const cambia =
      !orden ||
      orden.centroId !== centroId ||
      orden.fechaProgramada !== fechaProgramada ||
      orden.costoEstimado !== costoEstimado;
    if (!centroId || !fechaProgramada || !Number.isFinite(costoEstimado) || !cambia) {
      return { excedente: 0, accion: "NINGUNA" as const };
    }
    const excedente = excedenteDeOrden(
      {
        id: orden?.id,
        centroId,
        estatus: "PROGRAMADA",
        fechaProgramada,
        costoEstimado,
      },
      ordenes.datos,
      presupuestos.datos,
      autorizaciones.datos,
    );
    const vigente = orden ? sobregiroVigente(orden.id, autorizaciones.datos) : undefined;
    return { excedente, accion: accionAlGuardar(excedente, vigente, usuario?.id) };
  }, [
    orden,
    centroId,
    fechaProgramada,
    costoEstimado,
    ordenes.datos,
    presupuestos.datos,
    autorizaciones.datos,
    usuario?.id,
  ]);

  const mutacion = useMutacion({
    ejecutar: (valores: OrdenFormulario) => {
      const entrada = entradaDeFormulario(valores);
      if (orden) return editarOrden(orden.id, entrada);
      return guardar ? guardar(entrada) : crearOrden(entrada);
    },
    exito: (guardada) =>
      orden
        ? `Se guardó la orden ${guardada.folio}.`
        : `Se creó la orden ${guardada.folio}.`,
  });

  async function enviar(valores: OrdenFormulario) {
    const resultado = await mutacion.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
      onGuardada?.(resultado.salida);
    }
  }

  const opcionesActivo = activos.datos.map((a) => ({
    valor: a.id,
    etiqueta: a.serie,
    descripcion: a.descripcion,
  }));
  const opcionesProveedor = proveedores.datos
    .filter((p) => p.activo)
    .map((p) => ({ valor: p.id, etiqueta: p.nombre }));
  const talleres = sedes.datos.filter((s) => s.tipo === "TALLER");
  const itemsCentro = Object.fromEntries(centros.datos.map((c) => [c.id, c.nombre]));
  const itemsTaller = {
    [SIN_ELEGIR]: "Sin taller",
    ...Object.fromEntries(talleres.map((t) => [t.id, t.nombre])),
  };
  const pideMotivo =
    sobregiro.accion === "SOLICITAR" || sobregiro.accion === "REEMPLAZAR";

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>
            {orden ? `Editar la orden ${orden.folio}` : "Nueva orden"}
          </DialogTitle>
          <DialogDescription>
            El costo cuenta en el presupuesto anual del centro: el real cuando se
            finaliza, el estimado mientras tanto.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Centro de mantenimiento"
              htmlFor="orden-centro"
              requerido
              error={errors.centroId?.message}
            >
              <Controller
                control={form.control}
                name="centroId"
                render={({ field }) => (
                  <Select
                    items={itemsCentro}
                    value={field.value || null}
                    onValueChange={(valor) => field.onChange(valor ?? SIN_ELEGIR)}
                    disabled={centroFijo}
                  >
                    <SelectTrigger
                      id="orden-centro"
                      className="w-full"
                      aria-invalid={errors.centroId ? true : undefined}
                    >
                      <SelectValue placeholder="Elige el centro" />
                    </SelectTrigger>
                    <SelectContent>
                      {centros.datos.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Activo"
              htmlFor="orden-activo"
              ayuda="Opcional: sin activo, describe el equipo a mano."
            >
              <Controller
                control={form.control}
                name="activoId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="orden-activo"
                    opciones={opcionesActivo}
                    valor={field.value || undefined}
                    marcador="Buscar por serie"
                    disabled={centroFijo}
                    onChange={(valor) => {
                      field.onChange(valor);
                      const activo = activos.datos.find((a) => a.id === valor);
                      if (activo) form.setValue("equipo", etiquetaDeActivo(activo));
                    }}
                  />
                )}
              />
            </CampoFormulario>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Título"
              htmlFor="orden-titulo"
              requerido
              error={errors.titulo?.message}
            >
              <Input
                id="orden-titulo"
                autoComplete="off"
                aria-invalid={errors.titulo ? true : undefined}
                {...form.register("titulo")}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Equipo"
              htmlFor="orden-equipo"
              requerido
              error={errors.equipo?.message}
            >
              <Input
                id="orden-equipo"
                autoComplete="off"
                aria-invalid={errors.equipo ? true : undefined}
                {...form.register("equipo")}
              />
            </CampoFormulario>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <CampoFormulario etiqueta="Tipo" htmlFor="orden-tipo" requerido>
              <Controller
                control={form.control}
                name="tipo"
                render={({ field }) => (
                  <Select
                    items={ITEMS_TIPO}
                    value={field.value}
                    onValueChange={(valor) =>
                      field.onChange(TIPOS_ORDEN.find((t) => t === valor) ?? field.value)
                    }
                  >
                    <SelectTrigger id="orden-tipo" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TIPOS_ORDEN.map((t) => (
                        <SelectItem key={t} value={t}>
                          {ETIQUETA_TIPO_ORDEN[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
            <CampoFormulario etiqueta="Categoría" htmlFor="orden-categoria" requerido>
              <Controller
                control={form.control}
                name="categoria"
                render={({ field }) => (
                  <Select
                    items={ITEMS_CATEGORIA}
                    value={field.value}
                    onValueChange={(valor) =>
                      field.onChange(CATEGORIAS.find((c) => c === valor) ?? field.value)
                    }
                  >
                    <SelectTrigger id="orden-categoria" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIAS.map((c) => (
                        <SelectItem key={c} value={c}>
                          {ETIQUETA_CATEGORIA[c]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Horas objetivo"
              htmlFor="orden-horas"
              error={errors.horasObjetivo?.message}
              ayuda="Solo en preventivos por horas de uso."
            >
              <Input
                id="orden-horas"
                type="number"
                inputMode="numeric"
                min={1}
                aria-invalid={errors.horasObjetivo ? true : undefined}
                {...form.register("horasObjetivo", {
                  setValueAs: (v: string) => (v === "" ? undefined : Number(v)),
                })}
              />
            </CampoFormulario>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <CampoFormulario
              etiqueta="Fecha programada"
              htmlFor="orden-fecha"
              requerido
              error={errors.fechaProgramada?.message}
            >
              <Input
                id="orden-fecha"
                type="date"
                aria-invalid={errors.fechaProgramada ? true : undefined}
                {...form.register("fechaProgramada")}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Costo estimado"
              htmlFor="orden-costo"
              requerido
              error={errors.costoEstimado?.message}
            >
              <Controller
                control={form.control}
                name="costoEstimado"
                render={({ field }) => (
                  <CampoMoneda
                    id="orden-costo"
                    valor={Number.isFinite(field.value) ? field.value : undefined}
                    onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                    aria-invalid={errors.costoEstimado ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
            <CampoFormulario etiqueta="Taller" htmlFor="orden-taller">
              <Controller
                control={form.control}
                name="sedeId"
                render={({ field }) => (
                  <Select
                    items={itemsTaller}
                    value={field.value}
                    onValueChange={(valor) => field.onChange(valor ?? SIN_ELEGIR)}
                    disabled={centroFijo}
                  >
                    <SelectTrigger id="orden-taller" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SIN_ELEGIR}>Sin taller</SelectItem>
                      {talleres.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario etiqueta="Proveedor" htmlFor="orden-proveedor">
            <Controller
              control={form.control}
              name="proveedorId"
              render={({ field }) => (
                <SelectorBuscable
                  id="orden-proveedor"
                  opciones={opcionesProveedor}
                  valor={field.value || undefined}
                  marcador="Sin proveedor"
                  onChange={field.onChange}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Descripción"
            htmlFor="orden-descripcion"
            error={errors.descripcion?.message}
          >
            <Textarea id="orden-descripcion" rows={2} {...form.register("descripcion")} />
          </CampoFormulario>
          {typeof sobregiro.accion === "object" ? (
            <Aviso tono="peligro">{sobregiro.accion.error}</Aviso>
          ) : pideMotivo ? (
            <>
              <Aviso>
                La orden deja al centro {formatMoneda(sobregiro.excedente)} por encima de
                su presupuesto anual. Se pedirá la autorización del sobregiro y la orden
                no podrá iniciarse hasta que la autoricen.
              </Aviso>
              <CampoFormulario
                etiqueta="Motivo del sobregiro"
                htmlFor="orden-motivo"
                requerido
                error={errors.motivoSobregiro?.message}
              >
                <Textarea
                  id="orden-motivo"
                  rows={2}
                  {...form.register("motivoSobregiro")}
                />
              </CampoFormulario>
            </>
          ) : null}
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={mutacion.pendiente}
            textoGuardar={orden ? "Guardar" : "Crear orden"}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
