"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  StatusChip,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatCantidad } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { cerrarCiclo } from "../datos/servicios-cierre";
import {
  checklistDeCierre,
  pideComentario,
  PUNTOS_DEL_CHECKLIST,
  tarjetasDeCierre,
  TONO_ESTADO_DE_PUNTO,
  valoresPorOmisionDeCierre,
} from "../dominio/cierre";
import type {
  CicloDeEngorda,
  ConsumoDiario,
  ListaDePrecio,
  Pesaje,
} from "../dominio/tipos";
import {
  esquemaDeCierre,
  LARGO_MAXIMO_DE_COMENTARIO,
  type CierreFormulario,
  type CierreValidado,
} from "./esquemas";
import { TarjetaPorQue } from "./tarjeta";

/**
 * Cerrar un ciclo (decisión 8 del sub-plan 19b): pide cabezas en rastro, peso
 * final, precio de venta y comentario; muestra en vivo el punto de rancho
 * contra rastro, la conciliación pendiente y si el comentario es obligatorio.
 * Quien lo usa lo monta al abrirlo.
 */
export function DialogoCierre({
  ciclo,
  corral,
  pesajes,
  consumos,
  listas,
  hoy,
  onCerrar,
}: {
  ciclo: CicloDeEngorda;
  corral: string;
  pesajes: readonly Pesaje[];
  consumos: readonly ConsumoDiario[];
  listas: readonly ListaDePrecio[];
  hoy: FechaISO;
  onCerrar: () => void;
}) {
  const esquema = esquemaDeCierre(ciclo.cabezas);
  const omision = valoresPorOmisionDeCierre(ciclo, pesajes, listas, hoy);
  const form = useForm<CierreFormulario, unknown, CierreValidado>({
    resolver: zodResolver(esquema),
    defaultValues: {
      cabezasEnRastro: Number.NaN,
      pesoFinal: omision.pesoFinal ?? Number.NaN,
      precioVenta: omision.precioVenta ?? Number.NaN,
      comentario: "",
    },
  });
  const { errors } = form.formState;
  const cabezasCapturadas = useWatch({ control: form.control, name: "cabezasEnRastro" });
  const cabezasValidas = esquema.shape.cabezasEnRastro.safeParse(cabezasCapturadas);
  const cabezasEnRastro = cabezasValidas.success ? cabezasValidas.data : undefined;
  const checklist = checklistDeCierre(ciclo, pesajes, consumos, hoy, cabezasEnRastro);
  const rastro = checklist.find((p) => p.id === "RASTRO");
  const conciliacion = tarjetasDeCierre({ ciclo, cabezasEnRastro });
  const comentarioObligatorio = pideComentario(checklist);

  const guardar = useMutacion({
    ejecutar: (valores: CierreValidado) => cerrarCiclo({ cicloId: ciclo.id, ...valores }),
    exito: (cerrado) => `Se cerró el ciclo ${cerrado.folio}; ya está en el histórico.`,
  });

  async function enviar(valores: CierreValidado) {
    if (comentarioObligatorio && !valores.comentario) {
      form.setError("comentario", {
        message: "Un punto en ámbar pide explicar el cierre en el comentario.",
      });
      return;
    }
    const resultado = await guardar.ejecutar(valores);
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
          <DialogTitle>Cerrar ciclo</DialogTitle>
          <DialogDescription>
            Corral {corral}, ciclo {ciclo.folio}:{" "}
            {formatCantidad(ciclo.cabezas, "cabeza", "cabezas")} en rancho. El cierre se
            guarda en el histórico.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <CampoFormulario
              etiqueta="Cabezas en rastro"
              htmlFor="cierre-cabezas"
              requerido
              error={errors.cabezasEnRastro?.message}
            >
              <Input
                id="cierre-cabezas"
                type="number"
                inputMode="numeric"
                min={0}
                max={ciclo.cabezas}
                step={1}
                className="tabular-nums"
                aria-invalid={errors.cabezasEnRastro ? true : undefined}
                {...form.register("cabezasEnRastro", { valueAsNumber: true })}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Peso final (kg por cabeza)"
              htmlFor="cierre-peso"
              requerido
              error={errors.pesoFinal?.message}
            >
              <Input
                id="cierre-peso"
                type="number"
                inputMode="decimal"
                min={0}
                step={0.1}
                className="tabular-nums"
                aria-invalid={errors.pesoFinal ? true : undefined}
                {...form.register("pesoFinal", { valueAsNumber: true })}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Precio de venta por kg"
              htmlFor="cierre-precio"
              requerido
              error={errors.precioVenta?.message}
            >
              <Controller
                control={form.control}
                name="precioVenta"
                render={({ field }) => (
                  <CampoMoneda
                    id="cierre-precio"
                    valor={Number.isNaN(field.value) ? undefined : field.value}
                    onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                    aria-invalid={errors.precioVenta ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          </div>
          {rastro ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-borde px-3 py-2">
              <span className="text-sm text-texto">{PUNTOS_DEL_CHECKLIST.RASTRO}</span>
              <StatusChip
                tono={TONO_ESTADO_DE_PUNTO[rastro.estado]}
                etiqueta={rastro.texto}
              />
            </div>
          ) : null}
          {conciliacion.map((tarjeta) => (
            <TarjetaPorQue key={tarjeta.id} tarjeta={tarjeta} />
          ))}
          <CampoFormulario
            etiqueta="Comentario"
            htmlFor="cierre-comentario"
            requerido={comentarioObligatorio}
            error={errors.comentario?.message}
            ayuda={
              comentarioObligatorio
                ? "Un punto en ámbar pide explicar el cierre (evidencia o ajuste)."
                : `Opcional, hasta ${formatCantidad(LARGO_MAXIMO_DE_COMENTARIO, "carácter", "caracteres")}.`
            }
          >
            <Textarea
              id="cierre-comentario"
              rows={3}
              maxLength={LARGO_MAXIMO_DE_COMENTARIO}
              aria-invalid={errors.comentario ? true : undefined}
              {...form.register("comentario")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={guardar.pendiente}
            textoGuardar="Cerrar ciclo"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
