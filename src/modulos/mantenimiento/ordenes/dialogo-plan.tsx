"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  SelectorBuscable,
} from "@/components/shared";
import { Checkbox } from "@/components/ui/checkbox";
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
import { repoProveedores } from "@/modulos/catalogos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";

import { repoCentros, repoSedes } from "../datos/repositorios";
import { guardarPlan, type EntradaPlan } from "../datos/servicios";
import { CATEGORIAS, ETIQUETA_CATEGORIA } from "../dominio/ordenes";
import { ETIQUETA_MES_CORTO, MESES } from "../dominio/preventivo";
import type { PlanPreventivo } from "../dominio/tipos";
import { SIN_ELEGIR } from "./esquemas";

const esquemaPlan = z.object({
  centroId: z.string().min(1, "Elige el centro de mantenimiento."),
  titulo: z
    .string()
    .trim()
    .min(1, "Escribe el título.")
    .max(120, "Hasta 120 caracteres."),
  categoria: z.enum(CATEGORIAS),
  meses: z.array(z.number().int().min(1).max(12)),
  proveedorId: z.string(),
  sedeId: z.string(),
  costoEstimado: z
    .number({ error: "Escribe el costo estimado." })
    .min(0, "El costo no puede ser negativo."),
  activo: z.boolean(),
});

type PlanFormulario = z.infer<typeof esquemaPlan>;

function formularioDePlan(plan: PlanPreventivo | undefined): PlanFormulario {
  return {
    centroId: plan?.centroId ?? SIN_ELEGIR,
    titulo: plan?.titulo ?? "",
    categoria: plan?.categoria ?? "LIMPIEZA",
    meses: plan?.meses ?? [],
    proveedorId: plan?.proveedorId ?? SIN_ELEGIR,
    sedeId: plan?.sedeId ?? SIN_ELEGIR,
    costoEstimado: plan?.costoEstimado ?? Number.NaN,
    activo: plan?.activo ?? true,
  };
}

function entradaDePlan(valores: PlanFormulario): EntradaPlan {
  return {
    centroId: valores.centroId,
    titulo: valores.titulo,
    categoria: valores.categoria,
    meses: valores.meses,
    proveedorId: valores.proveedorId || undefined,
    sedeId: valores.sedeId || undefined,
    costoEstimado: valores.costoEstimado,
    activo: valores.activo,
  };
}

const ITEMS_CATEGORIA = Object.fromEntries(
  CATEGORIAS.map((c) => [c, ETIQUETA_CATEGORIA[c]]),
);

/** Alta y edición de un plan preventivo: los meses en que toca y el recurso (decisión 9). */
export function DialogoPlan({
  abierto,
  onAbiertoChange,
  plan,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  plan?: PlanPreventivo;
}) {
  const centros = useLista(repoCentros);
  const proveedores = useLista(repoProveedores);
  const sedes = useLista(repoSedes);
  const form = useForm<PlanFormulario>({
    resolver: zodResolver(esquemaPlan),
    defaultValues: formularioDePlan(plan),
  });
  const { errors } = form.formState;
  const guardar = useMutacion({
    ejecutar: (valores: PlanFormulario) => guardarPlan(entradaDePlan(valores), plan?.id),
    exito: (guardado) => `Se guardó el plan «${guardado.titulo}».`,
  });

  useEffect(() => {
    if (abierto) form.reset(formularioDePlan(plan));
  }, [abierto, form, plan]);

  async function enviar(valores: PlanFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  const talleres = sedes.datos.filter((s) => s.tipo === "TALLER");
  const itemsCentro = Object.fromEntries(centros.datos.map((c) => [c.id, c.nombre]));
  const itemsTaller = {
    [SIN_ELEGIR]: "Sin taller",
    ...Object.fromEntries(talleres.map((t) => [t.id, t.nombre])),
  };

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>
            {plan ? `Editar «${plan.titulo}»` : "Nuevo plan preventivo"}
          </DialogTitle>
          <DialogDescription>
            Cada año solo se asignan los meses y el recurso; la orden de cada mes se
            genera sola.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Centro de mantenimiento"
            htmlFor="plan-centro"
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
                  disabled={plan !== undefined}
                >
                  <SelectTrigger id="plan-centro" className="w-full">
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
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Título"
              htmlFor="plan-titulo"
              requerido
              error={errors.titulo?.message}
            >
              <Input id="plan-titulo" autoComplete="off" {...form.register("titulo")} />
            </CampoFormulario>
            <CampoFormulario etiqueta="Categoría" htmlFor="plan-categoria" requerido>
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
                    <SelectTrigger id="plan-categoria" className="w-full">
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
          </div>
          <CampoFormulario
            etiqueta="Meses en que toca"
            htmlFor="plan-meses"
            ayuda="Sin meses, el plan no genera órdenes."
          >
            <Controller
              control={form.control}
              name="meses"
              render={({ field }) => (
                <div id="plan-meses" className="grid grid-cols-6 gap-2">
                  {MESES.map((mes) => (
                    <label
                      key={mes}
                      className="flex items-center gap-1.5 text-sm text-texto"
                    >
                      <Checkbox
                        checked={field.value.includes(mes)}
                        onCheckedChange={(marcado) =>
                          field.onChange(
                            marcado === true
                              ? [...field.value, mes].sort((a, b) => a - b)
                              : field.value.filter((m) => m !== mes),
                          )
                        }
                      />
                      {ETIQUETA_MES_CORTO[mes - 1]}
                    </label>
                  ))}
                </div>
              )}
            />
          </CampoFormulario>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario etiqueta="Proveedor" htmlFor="plan-proveedor">
              <Controller
                control={form.control}
                name="proveedorId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="plan-proveedor"
                    opciones={proveedores.datos
                      .filter((p) => p.activo)
                      .map((p) => ({ valor: p.id, etiqueta: p.nombre }))}
                    valor={field.value || undefined}
                    marcador="Sin proveedor"
                    onChange={field.onChange}
                  />
                )}
              />
            </CampoFormulario>
            <CampoFormulario etiqueta="Taller" htmlFor="plan-taller">
              <Controller
                control={form.control}
                name="sedeId"
                render={({ field }) => (
                  <Select
                    items={itemsTaller}
                    value={field.value}
                    onValueChange={(valor) => field.onChange(valor ?? SIN_ELEGIR)}
                  >
                    <SelectTrigger id="plan-taller" className="w-full">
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
          <CampoFormulario
            etiqueta="Costo estimado por mes"
            htmlFor="plan-costo"
            requerido
            error={errors.costoEstimado?.message}
          >
            <Controller
              control={form.control}
              name="costoEstimado"
              render={({ field }) => (
                <CampoMoneda
                  id="plan-costo"
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                />
              )}
            />
          </CampoFormulario>
          <Controller
            control={form.control}
            name="activo"
            render={({ field }) => (
              <label className="flex items-center gap-2 text-sm text-texto">
                <Checkbox
                  checked={field.value}
                  onCheckedChange={(marcado) => field.onChange(marcado === true)}
                />
                Plan activo: genera sus órdenes
              </label>
            )}
          />
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
