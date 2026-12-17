"use client";

import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, ListOrdered } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  SegmentedControl,
  SelectorBuscable,
  type OpcionSelector,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useConsulta, useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMoneda, formatNumero } from "@/nucleo/formato";
import type { Coordenadas } from "@/nucleo/geo";
import type { FechaISO } from "@/nucleo/tipos";

import { pedidosPorRepartirAhora, visitasSugeridas } from "../datos/candidatos";
import { programarRuta } from "../datos/servicios";
import { coordenadasDeCliente } from "../datos/ubicacion";
import { esHoraValida } from "../dominio/horario";
import { horariosDeRuta, kmDeRuta, ordenarParadas } from "../dominio/rutas";
import { costoDeTraslado } from "../dominio/traslados";
import type {
  ParametrosDeTraslado,
  RutaDeReparto,
  TipoDeRuta,
  UnidadDeReparto,
} from "../dominio/tipos";
import {
  entradaDeRuta,
  esquemaNuevaRuta,
  nuevaRutaVacia,
  type NuevaRutaFormulario,
} from "./esquemas";

const TIPOS: readonly { valor: TipoDeRuta; etiqueta: string }[] = [
  { valor: "REPARTO", etiqueta: "Reparto" },
  { valor: "VISITAS", etiqueta: "Visitas" },
];

type Parada = NuevaRutaFormulario["paradas"][number];

/** Lo que se puede marcar como parada, con su texto de apoyo. */
interface Candidato extends Parada {
  clave: string;
  detalle: string;
}

/** Una parada se identifica por su pedido en reparto y por su cliente en visitas. */
const claveDe = (p: Parada) => p.pedidoId || p.clienteId;

/**
 * «Nueva ruta» del planeador: se elige el tipo, la fecha, la salida y la
 * unidad o el vendedor; se marcan las paradas ofrecidas, se ordenan por
 * cercanía (o a mano) y se programa la ruta.
 */
export function DialogoNuevaRuta({
  abierto,
  onAbiertoChange,
  sucursalId,
  base,
  hoy,
  fechaInicial,
  unidades,
  vendedores,
  nombresDeClientes,
  parametros,
  onProgramada,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  sucursalId: string;
  /** Ubicación de la sucursal: el planeador solo abre el diálogo si la tiene. */
  base: Coordenadas;
  hoy: FechaISO;
  /** Fecha propuesta: el día que mira el planeador, si no es pasado. */
  fechaInicial: FechaISO;
  /** Unidades de la sucursal: sin ninguna no se programa una ruta de reparto. */
  unidades: readonly UnidadDeReparto[];
  vendedores: readonly OpcionSelector[];
  nombresDeClientes: ReadonlyMap<string, string>;
  parametros: ParametrosDeTraslado | undefined;
  onProgramada: (ruta: RutaDeReparto) => void;
}) {
  const sinUnidades = unidades.length === 0;
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>Nueva ruta</DialogTitle>
          <DialogDescription>
            Marca las paradas, ordénalas por cercanía y programa la ruta.
          </DialogDescription>
        </DialogHeader>
        {abierto ? (
          <FormularioNuevaRuta
            tipoInicial={sinUnidades ? "VISITAS" : "REPARTO"}
            sucursalId={sucursalId}
            base={base}
            hoy={hoy}
            fechaInicial={fechaInicial}
            unidades={unidades}
            vendedores={vendedores}
            nombresDeClientes={nombresDeClientes}
            parametros={parametros}
            onCancelar={() => onAbiertoChange(false)}
            onProgramada={(ruta) => {
              onAbiertoChange(false);
              onProgramada(ruta);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FormularioNuevaRuta({
  tipoInicial,
  sucursalId,
  base,
  hoy,
  fechaInicial,
  unidades,
  vendedores,
  nombresDeClientes,
  parametros,
  onCancelar,
  onProgramada,
}: {
  tipoInicial: TipoDeRuta;
  sucursalId: string;
  base: Coordenadas;
  hoy: FechaISO;
  fechaInicial: FechaISO;
  unidades: readonly UnidadDeReparto[];
  vendedores: readonly OpcionSelector[];
  nombresDeClientes: ReadonlyMap<string, string>;
  parametros: ParametrosDeTraslado | undefined;
  onCancelar: () => void;
  onProgramada: (ruta: RutaDeReparto) => void;
}) {
  const form = useForm<NuevaRutaFormulario>({
    resolver: zodResolver(esquemaNuevaRuta),
    defaultValues: nuevaRutaVacia(tipoInicial, fechaInicial),
  });
  const { errors, isSubmitted } = form.formState;
  const tipo = useWatch({ control: form.control, name: "tipo" });
  const operadorId = useWatch({ control: form.control, name: "operadorId" });
  const salida = useWatch({ control: form.control, name: "salida" });
  const paradas = useWatch({ control: form.control, name: "paradas" });

  const candidatos = useConsulta(
    ["logistica", "candidatos", sucursalId, tipo, operadorId],
    async (): Promise<Candidato[]> => {
      if (tipo === "REPARTO") {
        const pedidos = await pedidosPorRepartirAhora();
        return pedidos.map((p) => ({
          clave: p.id,
          clienteId: p.clienteId,
          pedidoId: p.id,
          motivo: `Entrega del pedido ${p.folio}`,
          detalle: p.fechaEntrega
            ? `Entrega ${formatFecha(p.fechaEntrega)}${p.fechaEntrega < hoy ? " · vencido" : ""}`
            : "",
        }));
      }
      if (!operadorId) return [];
      const visitas = await visitasSugeridas(operadorId);
      return visitas.map((v) => ({
        clave: v.clienteId,
        clienteId: v.clienteId,
        pedidoId: "",
        motivo: v.motivo,
        detalle: `Prioridad ${v.prioridad.toLowerCase()}`,
      }));
    },
  );

  const programar = useMutacion({
    ejecutar: programarRuta,
    exito: (ruta) => `Ruta ${ruta.folio} programada para el ${formatFecha(ruta.fecha)}.`,
  });

  const puntos = useMemo(
    () =>
      paradas.map((p) => ({
        id: claveDe(p),
        coordenadas: coordenadasDeCliente(p.clienteId, sucursalId),
        parada: p,
      })),
    [paradas, sucursalId],
  );
  const km = kmDeRuta(base, puntos);
  const llegadas = esHoraValida(salida) ? horariosDeRuta(salida, base, puntos) : [];

  const fijarParadas = (nuevas: Parada[]) =>
    form.setValue("paradas", nuevas, { shouldDirty: true, shouldValidate: isSubmitted });

  function cambiarTipo(nuevo: TipoDeRuta) {
    form.reset(nuevaRutaVacia(nuevo, form.getValues("fecha")));
  }

  function alternar(candidato: Candidato) {
    const marcada = paradas.some((p) => claveDe(p) === candidato.clave);
    fijarParadas(
      marcada
        ? paradas.filter((p) => claveDe(p) !== candidato.clave)
        : [
            ...paradas,
            {
              clienteId: candidato.clienteId,
              pedidoId: candidato.pedidoId,
              motivo: candidato.motivo,
            },
          ],
    );
  }

  function mover(indice: number, desplazamiento: -1 | 1) {
    const destino = indice + desplazamiento;
    if (destino < 0 || destino >= paradas.length) return;
    const nuevas = [...paradas];
    [nuevas[indice], nuevas[destino]] = [nuevas[destino], nuevas[indice]];
    fijarParadas(nuevas);
  }

  async function enviar(valores: NuevaRutaFormulario) {
    const resultado = await programar.ejecutar(entradaDeRuta(valores));
    if (resultado.ok) onProgramada(resultado.salida);
  }

  const reparto = tipo === "REPARTO";
  const sinUnidades = unidades.length === 0;
  const opcionesUnidad = unidades.map((u) => ({
    valor: u.id,
    etiqueta: u.clave,
    descripcion: `${u.descripcion} · ${u.placa}`,
  }));
  const lista = candidatos.datos ?? [];

  return (
    <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
      <SegmentedControl<TipoDeRuta>
        etiqueta="Tipo de ruta"
        opciones={sinUnidades ? TIPOS.filter((t) => t.valor === "VISITAS") : TIPOS}
        valor={tipo}
        onChange={cambiarTipo}
      />
      {sinUnidades ? (
        <p role="status" className="text-sm text-atencion">
          Esta sucursal no tiene unidades de reparto: solo se pueden programar rutas de
          visitas.
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <CampoFormulario
          etiqueta="Fecha"
          htmlFor="ruta-fecha"
          requerido
          error={errors.fecha?.message}
        >
          <Input
            id="ruta-fecha"
            type="date"
            min={hoy}
            aria-invalid={errors.fecha ? true : undefined}
            {...form.register("fecha")}
          />
        </CampoFormulario>
        <CampoFormulario
          etiqueta="Salida"
          htmlFor="ruta-salida"
          requerido
          error={errors.salida?.message}
        >
          <Input
            id="ruta-salida"
            type="time"
            aria-invalid={errors.salida ? true : undefined}
            {...form.register("salida")}
          />
        </CampoFormulario>
        {reparto ? (
          <CampoFormulario
            etiqueta="Unidad"
            htmlFor="ruta-unidad"
            requerido
            error={errors.unidadId?.message}
          >
            <Controller
              control={form.control}
              name="unidadId"
              render={({ field }) => (
                <SelectorBuscable
                  id="ruta-unidad"
                  opciones={opcionesUnidad}
                  valor={field.value || undefined}
                  onChange={field.onChange}
                  marcador="Elige la unidad"
                  vacio="No hay unidades en esta sucursal."
                  disabled={sinUnidades}
                  aria-invalid={errors.unidadId ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
        ) : (
          <CampoFormulario
            etiqueta="Vendedor"
            htmlFor="ruta-vendedor"
            requerido
            error={errors.operadorId?.message}
          >
            <Controller
              control={form.control}
              name="operadorId"
              render={({ field }) => (
                <SelectorBuscable
                  id="ruta-vendedor"
                  opciones={vendedores}
                  valor={field.value || undefined}
                  onChange={(valor) => {
                    field.onChange(valor);
                    fijarParadas([]);
                  }}
                  marcador="Elige al vendedor"
                  vacio="No hay vendedores en esta sucursal."
                  aria-invalid={errors.operadorId ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
        )}
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-xs font-medium text-texto-secundario">
          {reparto ? "Pedidos por repartir" : "Visitas sugeridas"}
        </legend>
        {candidatos.cargando ? (
          <p className="text-sm text-texto-secundario">Cargando…</p>
        ) : lista.length === 0 ? (
          <p className="text-sm text-texto-secundario">
            {reparto
              ? "No hay pedidos abiertos por repartir en los próximos 7 días."
              : operadorId
                ? "El vendedor no tiene clientes activos por visitar."
                : "Elige al vendedor para ver sus visitas sugeridas."}
          </p>
        ) : (
          <ul className="grid max-h-48 gap-1 overflow-y-auto rounded-md border border-borde p-2">
            {lista.map((c) => {
              const id = `candidato-${c.clave}`;
              const marcada = paradas.some((p) => claveDe(p) === c.clave);
              return (
                <li key={c.clave} className="flex min-w-0 items-start gap-2 py-1">
                  <Checkbox
                    id={id}
                    checked={marcada}
                    onCheckedChange={() => alternar(c)}
                  />
                  <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer text-sm">
                    <span className="block truncate font-medium text-texto">
                      {nombresDeClientes.get(c.clienteId) ?? c.clienteId}
                    </span>
                    <span className="block truncate text-xs text-texto-secundario">
                      {c.motivo}
                      {c.detalle ? ` · ${c.detalle}` : ""}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>

      <section aria-labelledby="ruta-orden" className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="ruta-orden" className="text-xs font-medium text-texto-secundario">
            Orden de visita
          </h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={paradas.length < 2}
            onClick={() =>
              fijarParadas(ordenarParadas(base, puntos).map((p) => p.parada))
            }
          >
            <ListOrdered aria-hidden />
            Ordenar por cercanía
          </Button>
        </div>
        {paradas.length === 0 ? (
          <p className="text-sm text-texto-secundario">
            Todavía no hay paradas marcadas.
          </p>
        ) : (
          <ol className="grid gap-1">
            {paradas.map((p, i) => (
              <li
                key={claveDe(p)}
                className="flex min-w-0 items-center gap-2 rounded-md bg-superficie-hundida px-2 py-1 text-sm"
              >
                <span className="w-5 shrink-0 text-right font-medium tabular-nums">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {nombresDeClientes.get(p.clienteId) ?? p.clienteId}
                </span>
                <span className="shrink-0 text-xs text-texto-secundario tabular-nums">
                  {llegadas[i] ?? ""}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Subir la parada ${i + 1}`}
                  disabled={i === 0}
                  onClick={() => mover(i, -1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Bajar la parada ${i + 1}`}
                  disabled={i === paradas.length - 1}
                  onClick={() => mover(i, 1)}
                >
                  <ArrowDown />
                </Button>
              </li>
            ))}
          </ol>
        )}
        {errors.paradas?.message ? (
          <p role="alert" className="text-xs text-peligro">
            {errors.paradas.message}
          </p>
        ) : null}
        {paradas.length > 0 ? (
          <p className="text-xs text-texto-secundario tabular-nums">
            {formatNumero(km)} km ida y vuelta
            {parametros
              ? ` · ${formatMoneda(costoDeTraslado(km, parametros))} de traslado`
              : ""}
            {" · distancias aproximadas"}
          </p>
        ) : null}
      </section>

      <AccionesFormulario
        onCancelar={onCancelar}
        pendiente={programar.pendiente}
        textoGuardar="Programar"
      />
    </form>
  );
}
