"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  EstadoError,
  ListaDesplegable,
  MoneyAmount,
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
import { Textarea } from "@/components/ui/textarea";
import { repoClientes } from "@/modulos/catalogos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda, formatNumero } from "@/nucleo/formato";

import { useAlcanceVentas } from "../comun/piezas";
import { repoPedidos } from "../datos/repositorios";
import { solicitarDescuento } from "../datos/servicios-descuentos";
import {
  MOTIVOS_DE_DESCUENTO,
  TOPE_DESCUENTO_ESPECIAL,
  errorDePiezas,
  errorDePorcentajeEspecial,
  montoDeSolicitud,
  type SolicitudDeDescuento,
} from "../dominio/descuentos";
import type { Pedido } from "../dominio/tipos";
import { visiblesPara } from "../dominio/visibilidad";
import {
  SOLICITUD_VACIA,
  entradaDeSolicitud,
  esquemaSolicitudDeDescuento,
  partidasDelFormulario,
  type SolicitudFormulario,
} from "./esquemas";

/**
 * «Nueva solicitud» (decisiones 9 y 10): un pedido abierto de la sucursal,
 * las partidas con sus piezas y porcentaje, y el motivo. El error de una
 * regla del servicio (ya hay una activa) se muestra sin cerrar.
 */
export function DialogoSolicitud({
  abierto,
  onAbiertoChange,
  onCreada,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  onCreada: (solicitud: SolicitudDeDescuento) => void;
}) {
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>Nueva solicitud de descuento</DialogTitle>
          <DialogDescription>
            El descuento se pide por partida y por piezas, hasta {TOPE_DESCUENTO_ESPECIAL}
            %, y lo autoriza el Gerente comercial.
          </DialogDescription>
        </DialogHeader>
        <FormularioSolicitud
          onCancelar={() => onAbiertoChange(false)}
          onCreada={(solicitud) => {
            onAbiertoChange(false);
            onCreada(solicitud);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** El contenido del diálogo: nace con cada apertura, así que su estado empieza vacío. */
function FormularioSolicitud({
  onCancelar,
  onCreada,
}: {
  onCancelar: () => void;
  onCreada: (solicitud: SolicitudDeDescuento) => void;
}) {
  const pedidos = useLista(repoPedidos);
  const clientes = useLista(repoClientes);
  const alcance = useAlcanceVentas();
  const consultas = [pedidos, clientes];
  const cargando = consultas.some((c) => c.cargando);
  const error = consultas.find((c) => c.error !== null)?.error ?? null;

  if (error) return <EstadoError error={error} />;
  if (cargando) {
    return (
      <p className="text-sm text-texto-secundario">Cargando los pedidos abiertos…</p>
    );
  }
  return (
    <CapturaSolicitud
      abiertos={visiblesPara(pedidos.datos, alcance.usuarioId, alcance.verEquipo).filter(
        (p) => p.estado === "ABIERTO",
      )}
      vacio={
        alcance.verEquipo
          ? "No hay pedidos abiertos en esta sucursal."
          : "No tienes pedidos abiertos en esta sucursal."
      }
      nombreDe={new Map(clientes.datos.map((c) => [c.id, c.nombre]))}
      onCancelar={onCancelar}
      onCreada={onCreada}
    />
  );
}

/** La captura, ya con los pedidos abiertos que ve quien pide y los clientes cargados. */
function CapturaSolicitud({
  abiertos,
  vacio,
  nombreDe,
  onCancelar,
  onCreada,
}: {
  abiertos: readonly Pedido[];
  vacio: string;
  nombreDe: ReadonlyMap<string, string>;
  onCancelar: () => void;
  onCreada: (solicitud: SolicitudDeDescuento) => void;
}) {
  const partidasDe = (pedidoId: string) =>
    abiertos.find((p) => p.id === pedidoId)?.partidas ?? [];
  const form = useForm<SolicitudFormulario>({
    // El esquema depende del pedido: se arma con el que traen los valores que valida.
    resolver: (valores, contexto, opciones) =>
      zodResolver(esquemaSolicitudDeDescuento(partidasDe(valores.pedidoId)))(
        valores,
        contexto,
        opciones,
      ),
    defaultValues: SOLICITUD_VACIA,
  });
  const { errors } = form.formState;
  const [pedidoId, partidas, motivo] = useWatch({
    control: form.control,
    name: ["pedidoId", "partidas", "motivo"],
  });

  const solicitar = useMutacion({
    ejecutar: solicitarDescuento,
    exito: (solicitud) => `Solicitud ${solicitud.folio} enviada a autorizar.`,
  });

  const pedido = abiertos.find((p) => p.id === pedidoId);
  const partidasDelPedido = pedido?.partidas ?? [];
  // El monto en vivo cuenta solo las partidas que ya cumplen las reglas del dominio.
  const capturadas = partidas.filter((p) => {
    const partida = partidasDelPedido[p.indice];
    return (
      p.incluida &&
      partida !== undefined &&
      errorDePiezas(p.piezas, partida) === null &&
      errorDePorcentajeEspecial(p.porcentaje) === null
    );
  });
  const monto = pedido ? montoDeSolicitud(pedido, capturadas) : 0;
  const errorPartidas = errors.partidas?.message ?? errors.partidas?.root?.message;

  async function enviar(valores: SolicitudFormulario) {
    const resultado = await solicitar.ejecutar(entradaDeSolicitud(valores));
    if (resultado.ok) {
      onCreada(resultado.salida);
    } else {
      form.setError("root", { message: resultado.error.message });
    }
  }

  return (
    <form noValidate className="grid gap-4" onSubmit={form.handleSubmit(enviar)}>
      <CampoFormulario
        etiqueta="Pedido abierto"
        htmlFor="descuento-pedido"
        requerido
        error={errors.pedidoId?.message}
      >
        <Controller
          control={form.control}
          name="pedidoId"
          render={({ field }) => (
            <SelectorBuscable
              id="descuento-pedido"
              opciones={abiertos.map((p) => ({
                valor: p.id,
                etiqueta: `${p.folio} · ${nombreDe.get(p.clienteId) ?? p.clienteId}`,
                descripcion: formatMoneda(p.total),
              }))}
              valor={field.value || undefined}
              onChange={(elegido) => {
                field.onChange(elegido);
                form.setValue("partidas", partidasDelFormulario(partidasDe(elegido)));
                form.clearErrors("partidas");
                form.clearErrors("root");
              }}
              marcador="Buscar folio o cliente"
              vacio={vacio}
              aria-invalid={errors.pedidoId ? true : undefined}
            />
          )}
        />
      </CampoFormulario>

      {pedido ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs font-medium text-texto-secundario">
            Partidas con descuento
          </legend>
          <ol className="flex flex-col divide-y divide-borde rounded-lg border border-borde">
            {pedido.partidas.map((partida, indice) => {
              const fila = partidas[indice];
              const id = `descuento-partida-${indice}`;
              const errorFila = errors.partidas?.[indice];
              if (!fila) return null;
              return (
                <li key={indice} className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-12">
                  <label
                    htmlFor={`${id}-incluir`}
                    className="col-span-2 flex min-w-0 items-start gap-2 sm:col-span-6"
                  >
                    <Controller
                      control={form.control}
                      name={`partidas.${indice}.incluida`}
                      // Incluirla o quitarla decide si se juzgan sus piezas y su porcentaje.
                      rules={{
                        deps: [
                          `partidas.${indice}.piezas`,
                          `partidas.${indice}.porcentaje`,
                        ],
                      }}
                      render={({ field }) => (
                        <Checkbox
                          id={`${id}-incluir`}
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      )}
                    />
                    <span className="flex min-w-0 flex-col text-sm">
                      <span className="text-texto">{partida.descripcion}</span>
                      <span className="text-xs text-texto-secundario">
                        {formatNumero(partida.cantidad)} a{" "}
                        {formatMoneda(partida.precioUnitario)}
                        {partida.descuento > 0
                          ? ` · ya con ${formatNumero(partida.descuento)}%`
                          : ""}
                      </span>
                    </span>
                  </label>
                  {fila.incluida ? (
                    <>
                      <div className="sm:col-span-3">
                        <CampoFormulario
                          etiqueta="Piezas"
                          htmlFor={`${id}-piezas`}
                          requerido
                          error={errorFila?.piezas?.message}
                        >
                          <Input
                            id={`${id}-piezas`}
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={partida.cantidad}
                            step={1}
                            className="text-right tabular-nums"
                            aria-invalid={errorFila?.piezas ? true : undefined}
                            {...form.register(`partidas.${indice}.piezas`, {
                              valueAsNumber: true,
                            })}
                          />
                        </CampoFormulario>
                      </div>
                      <div className="sm:col-span-3">
                        <CampoFormulario
                          etiqueta="Descuento %"
                          htmlFor={`${id}-porcentaje`}
                          requerido
                          error={errorFila?.porcentaje?.message}
                        >
                          <Input
                            id={`${id}-porcentaje`}
                            type="number"
                            inputMode="decimal"
                            min={0}
                            max={TOPE_DESCUENTO_ESPECIAL}
                            className="text-right tabular-nums"
                            aria-invalid={errorFila?.porcentaje ? true : undefined}
                            {...form.register(`partidas.${indice}.porcentaje`, {
                              valueAsNumber: true,
                            })}
                          />
                        </CampoFormulario>
                      </div>
                    </>
                  ) : null}
                </li>
              );
            })}
          </ol>
          {errorPartidas ? <p className="text-xs text-peligro">{errorPartidas}</p> : null}
          <p className="text-sm text-texto-secundario">
            Baja el pedido en{" "}
            <MoneyAmount valor={monto} className="font-medium text-texto" /> antes de IVA.
          </p>
        </fieldset>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="motivo"
          // «Otro» exige la nota.
          rules={{ deps: ["nota"] }}
          render={({ field }) => (
            <ListaDesplegable
              id="descuento-motivo"
              etiqueta="Motivo"
              opciones={MOTIVOS_DE_DESCUENTO.map((m) => ({
                valor: m.valor,
                etiqueta: m.etiqueta,
              }))}
              valor={field.value}
              onChange={field.onChange}
            />
          )}
        />
        <CampoFormulario
          etiqueta="Nota"
          htmlFor="descuento-nota"
          requerido={motivo === "OTRO"}
          error={errors.nota?.message}
          ayuda={motivo === "OTRO" ? "Obligatoria con «Otro»." : undefined}
        >
          <Textarea
            id="descuento-nota"
            rows={2}
            aria-invalid={errors.nota ? true : undefined}
            {...form.register("nota")}
          />
        </CampoFormulario>
      </div>

      {errors.root?.message ? (
        <p
          role="alert"
          className="rounded-md bg-peligro-sutil px-3 py-2 text-sm text-peligro"
        >
          {errors.root.message}
        </p>
      ) : null}

      <AccionesFormulario
        onCancelar={onCancelar}
        pendiente={solicitar.pendiente}
        textoGuardar="Enviar a autorizar"
      />
    </form>
  );
}
