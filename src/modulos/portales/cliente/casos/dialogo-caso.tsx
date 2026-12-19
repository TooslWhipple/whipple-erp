"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  SelectorBuscable,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ETIQUETA_TIPO_DE_CASO, TIPOS_DE_CASO } from "@/modulos/inmuebles";
import { useMutacion } from "@/nucleo/datos/hooks";

import { reportarCaso } from "../datos/servicios";
import {
  MINIMO_DESCRIPCION,
  entradaDeReporte,
  esquemaReporte,
  reporteVacio,
  type LocalReportable,
  type ReporteFormulario,
} from "./esquemas";

const ITEMS_TIPO: Record<string, string> = { ...ETIQUETA_TIPO_DE_CASO };

/**
 * «Reportar un caso» de uno de los locales del cliente, con canal «Portal».
 * Se monta al abrirse, así siempre empieza vacío.
 */
export function DialogoCaso({
  onCerrar,
  clienteId,
  locales,
}: {
  onCerrar: () => void;
  clienteId: string;
  locales: readonly LocalReportable[];
}) {
  const form = useForm<ReporteFormulario>({
    resolver: zodResolver(esquemaReporte(locales)),
    defaultValues: reporteVacio(locales),
  });
  const { errors } = form.formState;

  const reportar = useMutacion({
    ejecutar: (valores: ReporteFormulario) =>
      reportarCaso(clienteId, entradaDeReporte(valores, locales)),
    exito: (caso) => `Caso ${caso.folio} recibido: te avisaremos su avance.`,
  });

  async function enviar(valores: ReporteFormulario) {
    const resultado = await reportar.ejecutar(valores);
    if (resultado.ok) onCerrar();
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
          <DialogTitle>Reportar un caso</DialogTitle>
          <DialogDescription>
            Cuéntanos qué pasa en tu local; la administración le da seguimiento.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Local"
            htmlFor="reporte-local"
            requerido
            error={errors.localId?.message}
          >
            <Controller
              control={form.control}
              name="localId"
              render={({ field }) => (
                <SelectorBuscable
                  id="reporte-local"
                  opciones={locales.map((local) => ({
                    valor: local.localId,
                    etiqueta: local.nombre,
                    descripcion: local.lugar,
                  }))}
                  valor={field.value || undefined}
                  onChange={field.onChange}
                  marcador="Elige tu local"
                  aria-invalid={errors.localId ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario etiqueta="Tipo" htmlFor="reporte-tipo" requerido>
            <Controller
              control={form.control}
              name="tipo"
              render={({ field }) => (
                <Select
                  items={ITEMS_TIPO}
                  value={field.value}
                  onValueChange={(valor) => {
                    const elegido = TIPOS_DE_CASO.find((tipo) => tipo === valor);
                    if (elegido) field.onChange(elegido);
                  }}
                >
                  <SelectTrigger id="reporte-tipo" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_DE_CASO.map((tipo) => (
                      <SelectItem key={tipo} value={tipo}>
                        {ETIQUETA_TIPO_DE_CASO[tipo]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Descripción"
            htmlFor="reporte-descripcion"
            requerido
            error={errors.descripcion?.message}
            ayuda={`Al menos ${MINIMO_DESCRIPCION} caracteres.`}
          >
            <Textarea
              id="reporte-descripcion"
              rows={4}
              aria-invalid={errors.descripcion ? true : undefined}
              {...form.register("descripcion")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={reportar.pendiente}
            textoGuardar="Enviar reporte"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
