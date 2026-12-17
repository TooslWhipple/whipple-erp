"use client";

import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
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

import { decidirLicitacion } from "../datos/servicios-licitaciones-de-venta";
import type { LicitacionDeVenta } from "../dominio/licitaciones-de-venta";
import {
  MAXIMO_DE_NOTA,
  ajusteDe,
  esquemaAjuste,
  type AjusteFormulario,
} from "./esquemas";

/**
 * Ajustar la pre-propuesta: alcance, cantidades y una nota. La licitación
 * sigue por validar; el error de la regla se muestra sin cerrar.
 */
export function DialogoAjuste({
  abierto,
  onAbiertoChange,
  licitacion,
  nombreDeProducto,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  licitacion: LicitacionDeVenta;
  nombreDeProducto: ReadonlyMap<string, string>;
}) {
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Ajustar {licitacion.folio}</DialogTitle>
          <DialogDescription>
            Cambia lo que sugirió el análisis. La licitación sigue por validar y el ajuste
            queda en la bitácora.
          </DialogDescription>
        </DialogHeader>
        {abierto ? (
          <FormularioAjuste
            licitacion={licitacion}
            nombreDeProducto={nombreDeProducto}
            onListo={() => onAbiertoChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

type CampoDeCantidad = `cantidades.${number}`;

/** Los campos que juzga juntos la regla del ajuste. */
type CampoDelAjuste = CampoDeCantidad | "alcance";

function campoDeCantidad(indice: number): CampoDeCantidad {
  return `cantidades.${indice}`;
}

/**
 * Nace con cada apertura: empieza en la pre-propuesta vigente. La regla del
 * ajuste devuelve un error a la vez, así que cada campo revalida a los demás
 * (`deps`): al corregir uno aparece el siguiente sin esperar al envío.
 */
function FormularioAjuste({
  licitacion,
  nombreDeProducto,
  onListo,
}: {
  licitacion: LicitacionDeVenta;
  nombreDeProducto: ReadonlyMap<string, string>;
  onListo: () => void;
}) {
  const { prePropuesta } = licitacion;
  const esquema = useMemo(() => esquemaAjuste(prePropuesta), [prePropuesta]);
  const camposDeCantidad = useMemo(
    () => prePropuesta.partidas.map((_, indice) => campoDeCantidad(indice)),
    [prePropuesta],
  );
  const form = useForm<AjusteFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: ajusteDe(prePropuesta),
  });
  const { errors } = form.formState;
  const ajustar = useMutacion({
    ejecutar: (cambios: AjusteFormulario) =>
      decidirLicitacion(licitacion.id, "AJUSTAR", { cambios }),
    exito: (ajustada) => `Pre-propuesta de ${ajustada.folio} ajustada.`,
  });

  async function enviar(valores: AjusteFormulario) {
    const resultado = await ajustar.ejecutar(valores);
    if (resultado.ok) onListo();
    else form.setError("root", { message: resultado.error.message });
  }

  return (
    <form noValidate className="grid gap-4" onSubmit={form.handleSubmit(enviar)}>
      <CampoFormulario
        etiqueta="Alcance sugerido"
        htmlFor="ajuste-alcance"
        requerido
        error={errors.alcance?.message}
      >
        <Textarea
          id="ajuste-alcance"
          aria-invalid={errors.alcance ? true : undefined}
          {...form.register("alcance", { deps: camposDeCantidad })}
        />
      </CampoFormulario>
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-xs font-medium text-texto-secundario">
          Cantidades sugeridas
        </legend>
        {prePropuesta.partidas.map((partida, indice) => {
          const id = `ajuste-cantidad-${indice}`;
          const campo = campoDeCantidad(indice);
          const dependientes: CampoDelAjuste[] = [
            ...camposDeCantidad.filter((otro) => otro !== campo),
            "alcance",
          ];
          const error = errors.cantidades?.[indice]?.message;
          return (
            <CampoFormulario
              key={partida.productoId}
              etiqueta={nombreDeProducto.get(partida.productoId) ?? partida.productoId}
              htmlFor={id}
              requerido
              error={error}
            >
              <Input
                id={id}
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                className="text-right tabular-nums sm:max-w-40"
                aria-invalid={error ? true : undefined}
                {...form.register(campo, { valueAsNumber: true, deps: dependientes })}
              />
            </CampoFormulario>
          );
        })}
      </fieldset>
      <CampoFormulario
        etiqueta="Nota del ajuste"
        htmlFor="ajuste-nota"
        error={errors.notaDeAjuste?.message}
        ayuda={`Opcional; hasta ${MAXIMO_DE_NOTA} caracteres.`}
      >
        <Textarea
          id="ajuste-nota"
          aria-invalid={errors.notaDeAjuste ? true : undefined}
          {...form.register("notaDeAjuste")}
        />
      </CampoFormulario>
      {errors.root?.message ? (
        <p role="alert" className="text-sm text-peligro">
          {errors.root.message}
        </p>
      ) : null}
      <AccionesFormulario
        onCancelar={onListo}
        pendiente={ajustar.pendiente}
        textoGuardar="Guardar ajuste"
      />
    </form>
  );
}
