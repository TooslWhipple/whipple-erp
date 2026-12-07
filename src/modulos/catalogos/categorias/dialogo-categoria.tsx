"use client";

import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Power, PowerOff } from "lucide-react";

import {
  AccionesFormulario,
  CampoFormulario,
  DialogoConfirmar,
  SegmentedControl,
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
import { useMutacion } from "@/nucleo/datos/hooks";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { repoCategorias } from "../datos/repositorios";
import {
  CLASIFICACIONES_GASTO,
  ETIQUETA_CLASIFICACION,
  ETIQUETA_TIPO_CATEGORIA,
} from "../dominio/reglas";
import type { Categoria, ClasificacionGasto, TipoCategoria } from "../dominio/tipos";
import {
  CATEGORIA_VACIA,
  datosDeCategoria,
  esquemaCategoria,
  formularioDeCategoria,
  type CategoriaFormulario,
  type CategoriaValidada,
} from "./esquemas";

const OPCIONES_TIPO = (Object.keys(ETIQUETA_TIPO_CATEGORIA) as TipoCategoria[]).map(
  (valor) => ({ valor, etiqueta: ETIQUETA_TIPO_CATEGORIA[valor] }),
);

/**
 * Alta y edición de una categoría. Al editar, también la desactiva o la
 * reactiva con confirmación. `categoria` indefinida es un alta.
 */
export function DialogoCategoria({
  abierto,
  onAbiertoChange,
  categoria,
  categorias,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  categoria?: Categoria;
  /** Catálogo vigente, para validar que el nombre no se repita. */
  categorias: readonly Categoria[];
}) {
  const puedeActivar = usePermiso("catalogos.categorias.eliminar");
  const [confirmando, setConfirmando] = useState(false);
  const esquema = useMemo(
    () => esquemaCategoria(categorias, categoria?.id),
    [categorias, categoria?.id],
  );
  const form = useForm<CategoriaFormulario, unknown, CategoriaValidada>({
    resolver: zodResolver(esquema),
    defaultValues: categoria ? formularioDeCategoria(categoria) : CATEGORIA_VACIA,
  });
  const { errors } = form.formState;
  const tipo = useWatch({ control: form.control, name: "tipo" });

  useEffect(() => {
    if (abierto) {
      form.reset(categoria ? formularioDeCategoria(categoria) : CATEGORIA_VACIA);
    }
  }, [abierto, categoria, form]);

  const guardar = useMutacion({
    ejecutar: (valores: CategoriaValidada) => {
      const datos = datosDeCategoria(valores);
      return categoria
        ? repoCategorias.actualizar(categoria.id, datos)
        : repoCategorias.crear({ ...datos, activa: true });
    },
    exito: categoria ? "Categoría actualizada." : "Categoría creada.",
  });

  const cambiarEstado = useMutacion({
    ejecutar: (objetivo: Categoria) =>
      repoCategorias.actualizar(objetivo.id, { activa: !objetivo.activa }),
    exito: (salida) =>
      salida.activa ? "Categoría reactivada." : "Categoría desactivada.",
  });

  async function enviar(valores: CategoriaValidada) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>{categoria ? "Editar categoría" : "Nueva categoría"}</DialogTitle>
          <DialogDescription>
            Las de egreso alimentan el presupuesto de los proyectos según su
            clasificación.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Nombre"
            htmlFor="categoria-nombre"
            requerido
            error={errors.nombre?.message}
          >
            <Input
              id="categoria-nombre"
              aria-invalid={errors.nombre ? true : undefined}
              {...form.register("nombre")}
            />
          </CampoFormulario>
          <CampoFormulario etiqueta="Tipo" htmlFor="categoria-tipo" requerido>
            <div id="categoria-tipo">
              <Controller
                control={form.control}
                name="tipo"
                render={({ field }) => (
                  <SegmentedControl<TipoCategoria>
                    etiqueta="Tipo"
                    opciones={OPCIONES_TIPO}
                    valor={field.value}
                    onChange={(valor) => {
                      field.onChange(valor);
                      if (valor === "INGRESO") {
                        form.setValue("clasificacion", null);
                        form.clearErrors("clasificacion");
                      }
                    }}
                  />
                )}
              />
            </div>
          </CampoFormulario>
          {tipo === "EGRESO" ? (
            <CampoFormulario
              etiqueta="Clasificación del gasto"
              htmlFor="categoria-clasificacion"
              requerido
              error={errors.clasificacion?.message}
              ayuda="Define en qué parte del presupuesto del proyecto cuenta el gasto."
            >
              <Controller
                control={form.control}
                name="clasificacion"
                render={({ field }) => (
                  <Select
                    items={ETIQUETA_CLASIFICACION}
                    value={field.value}
                    onValueChange={(valor) =>
                      field.onChange((valor as ClasificacionGasto | null) ?? null)
                    }
                  >
                    <SelectTrigger
                      id="categoria-clasificacion"
                      className="w-full"
                      aria-invalid={errors.clasificacion ? true : undefined}
                    >
                      <SelectValue placeholder="Elige la clasificación" />
                    </SelectTrigger>
                    <SelectContent>
                      {CLASIFICACIONES_GASTO.map((clasificacion) => (
                        <SelectItem key={clasificacion} value={clasificacion}>
                          {ETIQUETA_CLASIFICACION[clasificacion]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
          ) : null}

          {categoria && puedeActivar ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-borde px-4 py-3">
              <p className="text-sm text-texto-secundario">
                {categoria.activa
                  ? "Está activa: aparece al registrar cuentas."
                  : "Está inactiva: no aparece al registrar cuentas."}
              </p>
              <Button
                type="button"
                variant={categoria.activa ? "destructive" : "outline"}
                onClick={() => setConfirmando(true)}
              >
                {categoria.activa ? <PowerOff aria-hidden /> : <Power aria-hidden />}
                {categoria.activa ? "Desactivar" : "Reactivar"}
              </Button>
            </div>
          ) : null}

          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
            textoGuardar={categoria ? "Guardar cambios" : "Crear categoría"}
          />
        </form>

        {categoria ? (
          <DialogoConfirmar
            abierto={confirmando}
            onAbiertoChange={setConfirmando}
            destructivo={categoria.activa}
            titulo={
              categoria.activa
                ? `¿Desactivar la categoría ${categoria.nombre}?`
                : `¿Reactivar la categoría ${categoria.nombre}?`
            }
            descripcion={
              categoria.activa
                ? "Dejará de aparecer al registrar cuentas por cobrar o por pagar. Las cuentas que ya la usan la conservan."
                : "Volverá a aparecer al registrar cuentas por cobrar o por pagar."
            }
            textoConfirmar={
              categoria.activa ? "Desactivar categoría" : "Reactivar categoría"
            }
            onConfirmar={async () => {
              const resultado = await cambiarEstado.ejecutar(categoria);
              if (resultado.ok) {
                setConfirmando(false);
                onAbiertoChange(false);
              }
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
