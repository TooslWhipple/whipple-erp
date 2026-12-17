"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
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
import { useMutacion } from "@/nucleo/datos/hooks";
import type { Rol, Usuario } from "@/nucleo/sesion/tipos";

import { crearReporteProgramado, editarReporteProgramado } from "./datos/servicios";
import {
  DIAS_DE_LA_SEMANA,
  ETIQUETA_FRECUENCIA,
  FRECUENCIAS_DE_REPORTE,
  ULTIMO_DIA_DEL_MES,
  destinatariosPosibles,
  esTipoProgramable,
  nombreDeTipo,
  type EntradaDeReporte,
  type ReporteProgramado,
  type TipoDeReporteProgramado,
} from "./dominio";
import { esquemaReporte, formularioDeReporte, type ReporteFormulario } from "./esquemas";

const ITEMS_FRECUENCIA: Record<string, string> = Object.fromEntries(
  FRECUENCIAS_DE_REPORTE.map((f) => [f, ETIQUETA_FRECUENCIA[f]]),
);

const ITEMS_DIA_SEMANA: Record<string, string> = Object.fromEntries(
  DIAS_DE_LA_SEMANA.map((dia, i) => [String(i + 1), dia]),
);

/**
 * Alta y edición de un reporte programado (paso 12 del sub-plan 17): nombre,
 * reporte, frecuencia con su día, hora informativa y destinatarios. Solo se
 * ofrecen como destinatarios los usuarios con correo cuyo rol puede ver el
 * reporte elegido. Quien lo usa lo monta al abrirlo, con las listas cargadas.
 */
export function DialogoReporte({
  reporte,
  tipos,
  usuarios,
  roles,
  onCerrar,
}: {
  reporte: ReporteProgramado | undefined;
  /** Los tipos que se ofrecen: el diario y los reportes visibles. */
  tipos: readonly { tipo: TipoDeReporteProgramado; nombre: string }[];
  usuarios: readonly Usuario[];
  roles: readonly Rol[];
  onCerrar: () => void;
}) {
  const form = useForm<ReporteFormulario, unknown, EntradaDeReporte>({
    resolver: zodResolver(esquemaReporte),
    defaultValues: formularioDeReporte(reporte),
  });
  const { errors } = form.formState;
  const tipo = useWatch({ control: form.control, name: "tipo" });
  const frecuencia = useWatch({ control: form.control, name: "frecuencia" });
  const opcionesDeTipo =
    reporte === undefined || tipos.some((t) => t.tipo === reporte.tipo)
      ? tipos
      : [...tipos, { tipo: reporte.tipo, nombre: nombreDeTipo(reporte.tipo) }];
  const itemsTipo: Record<string, string> = Object.fromEntries(
    opcionesDeTipo.map((t) => [t.tipo, t.nombre]),
  );
  const posibles = destinatariosPosibles(usuarios, roles, tipo);

  const guardar = useMutacion({
    ejecutar: (entrada: EntradaDeReporte) =>
      reporte
        ? editarReporteProgramado(reporte.id, entrada)
        : crearReporteProgramado(entrada),
    exito: (guardado) =>
      reporte ? `Se guardó «${guardado.nombre}».` : `Se programó «${guardado.nombre}».`,
  });

  async function enviar(entrada: EntradaDeReporte) {
    const resultado = await guardar.ejecutar(entrada);
    if (resultado.ok) onCerrar();
  }

  function cambiarTipo(nuevo: TipoDeReporteProgramado) {
    const permitidos = new Set(
      destinatariosPosibles(usuarios, roles, nuevo).map((u) => u.id),
    );
    form.setValue(
      "destinatarioIds",
      form.getValues("destinatarioIds").filter((id) => permitidos.has(id)),
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(abierto) => {
        if (!abierto) onCerrar();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {reporte ? `Editar «${reporte.nombre}»` : "Nuevo reporte"}
          </DialogTitle>
          <DialogDescription>
            Se envía por correo una vez por sucursal activa. La hora es informativa: el
            envío ocurre al abrir el ERP.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Nombre"
            htmlFor="reporte-nombre"
            requerido
            error={errors.nombre?.message}
          >
            <Input
              id="reporte-nombre"
              autoComplete="off"
              maxLength={80}
              aria-invalid={errors.nombre ? true : undefined}
              {...form.register("nombre")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Reporte"
            htmlFor="reporte-tipo"
            requerido
            error={errors.tipo?.message}
          >
            <Controller
              control={form.control}
              name="tipo"
              rules={{ deps: ["destinatarioIds"] }}
              render={({ field }) => (
                <Select
                  items={itemsTipo}
                  value={field.value}
                  onValueChange={(valor) => {
                    if (valor !== null && esTipoProgramable(valor)) {
                      field.onChange(valor);
                      cambiarTipo(valor);
                    }
                  }}
                >
                  <SelectTrigger id="reporte-tipo" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {opcionesDeTipo.map((t) => (
                      <SelectItem key={t.tipo} value={t.tipo}>
                        {t.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Frecuencia"
              htmlFor="reporte-frecuencia"
              requerido
              error={errors.frecuencia?.message}
            >
              <Controller
                control={form.control}
                name="frecuencia"
                rules={{ deps: ["diaDeSemana", "diaDelMes"] }}
                render={({ field }) => (
                  <Select
                    items={ITEMS_FRECUENCIA}
                    value={field.value}
                    onValueChange={(valor) =>
                      field.onChange(
                        FRECUENCIAS_DE_REPORTE.find((f) => f === valor) ?? field.value,
                      )
                    }
                  >
                    <SelectTrigger id="reporte-frecuencia" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FRECUENCIAS_DE_REPORTE.map((f) => (
                        <SelectItem key={f} value={f}>
                          {ETIQUETA_FRECUENCIA[f]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Hora"
              htmlFor="reporte-hora"
              requerido
              error={errors.hora?.message}
              ayuda="Informativa: el envío ocurre al abrir el ERP."
            >
              <Input
                id="reporte-hora"
                type="time"
                aria-invalid={errors.hora ? true : undefined}
                {...form.register("hora")}
              />
            </CampoFormulario>
          </div>
          {frecuencia === "SEMANAL" ? (
            <CampoFormulario
              etiqueta="Día de la semana"
              htmlFor="reporte-dia-semana"
              requerido
              error={errors.diaDeSemana?.message}
            >
              <Controller
                control={form.control}
                name="diaDeSemana"
                render={({ field }) => (
                  <Select
                    items={ITEMS_DIA_SEMANA}
                    value={field.value === "" ? null : String(field.value)}
                    onValueChange={(valor) =>
                      field.onChange(valor === null ? "" : Number(valor))
                    }
                  >
                    <SelectTrigger id="reporte-dia-semana" className="w-full">
                      <SelectValue placeholder="Elige el día" />
                    </SelectTrigger>
                    <SelectContent>
                      {DIAS_DE_LA_SEMANA.map((dia, i) => (
                        <SelectItem key={dia} value={String(i + 1)}>
                          {dia}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
          ) : null}
          {frecuencia === "MENSUAL" ? (
            <CampoFormulario
              etiqueta="Día del mes"
              htmlFor="reporte-dia-mes"
              requerido
              error={errors.diaDelMes?.message}
              ayuda="Si el mes es más corto, se envía su último día."
            >
              <Controller
                control={form.control}
                name="diaDelMes"
                render={({ field }) => (
                  <Input
                    id="reporte-dia-mes"
                    type="number"
                    inputMode="numeric"
                    step={1}
                    min={1}
                    max={ULTIMO_DIA_DEL_MES}
                    aria-invalid={errors.diaDelMes ? true : undefined}
                    value={field.value}
                    onChange={(e) =>
                      field.onChange(e.target.value === "" ? "" : Number(e.target.value))
                    }
                    onBlur={field.onBlur}
                  />
                )}
              />
            </CampoFormulario>
          ) : null}
          <CampoFormulario
            etiqueta="Destinatarios"
            htmlFor="reporte-destinatarios"
            requerido
            error={errors.destinatarioIds?.message}
            ayuda="Usuarios con correo cuyo rol puede ver este reporte."
          >
            <Controller
              control={form.control}
              name="destinatarioIds"
              render={({ field }) =>
                posibles.length === 0 ? (
                  <p id="reporte-destinatarios" className="text-sm text-texto-secundario">
                    Ningún usuario con correo puede ver este reporte.
                  </p>
                ) : (
                  <div
                    id="reporte-destinatarios"
                    role="group"
                    className="flex max-h-48 flex-col gap-2 overflow-y-auto rounded-md border border-borde p-3"
                  >
                    {posibles.map((usuario) => (
                      <label
                        key={usuario.id}
                        className="flex items-start gap-2 text-sm text-texto"
                      >
                        <Checkbox
                          checked={field.value.includes(usuario.id)}
                          onCheckedChange={(marcado) =>
                            field.onChange(
                              marcado === true
                                ? [...field.value, usuario.id]
                                : field.value.filter((id) => id !== usuario.id),
                            )
                          }
                        />
                        <span className="min-w-0">
                          <span className="block">{usuario.nombre}</span>
                          <span className="block text-xs break-all text-texto-secundario">
                            {usuario.correo}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                )
              }
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={guardar.pendiente}
            textoGuardar={reporte ? "Guardar" : "Programar"}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
