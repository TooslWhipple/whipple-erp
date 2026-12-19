"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CarFront, Check, Fuel, Info, MapPinned, SkipForward } from "lucide-react";

import {
  BarraProgreso,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  Mapa,
  PageHeader,
  SectionCard,
  SelectorBuscable,
  SoloConPermiso,
  StatusChip,
  type PinMapa,
  type TonoChip,
  type TrayectoMapa,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useConsulta, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatFechaLarga,
  formatMoneda,
  formatNumero,
} from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { visitasSugeridas } from "../datos/candidatos";
import { SALIDA_DE_VISITAS } from "../datos/demo";
import { repoRutas } from "../datos/repositorios";
import { cerrarRuta, programarRuta, resolverParada } from "../datos/servicios";
import { gasolinaDelMes, ventaDelDiaDeVendedor } from "../datos/traslados";
import {
  coordenadasDeCliente,
  llegadasPlaneadasDe,
  puntosDeRuta,
  ubicacionDeSucursal,
} from "../datos/ubicacion";
import { paradaResuelta } from "../dominio/monitor";
import { nombreDeParada, ordenarParadas } from "../dominio/rutas";
import {
  ETIQUETA_ESTADO_PARADA,
  ETIQUETA_ESTADO_RUTA,
  TONO_ESTADO_PARADA,
  TONO_ESTADO_RUTA,
  type ParadaDeRuta,
  type RutaDeReparto,
} from "../dominio/tipos";
import type { EstadoDeGasolina } from "../dominio/traslados";
import {
  avanceDeVisitas,
  avisoDeGasolina,
  descripcionDeOmitir,
  tarjetasDeEficiencia,
  trasladosDeRuta,
} from "./agregados";
import { DialogoGasolina } from "./dialogo-gasolina";

const TONO_GASOLINA: Readonly<Record<EstadoDeGasolina, TonoChip>> = {
  DENTRO: "verde",
  SOBRE_PRESUPUESTO: "ambar",
  TOPE_ALCANZADO: "rojo",
};

const ETIQUETA_GASOLINA: Readonly<Record<EstadoDeGasolina, string>> = {
  DENTRO: "Dentro del presupuesto",
  SOBRE_PRESUPUESTO: "Sobre el presupuesto",
  TOPE_ALCANZADO: "Tope alcanzado",
};

type Registro =
  | { tipo: "visitada"; parada: ParadaDeRuta }
  | { tipo: "omitida"; parada: ParadaDeRuta; motivo: string }
  | { tipo: "cerrar" };

/** Arma la ruta de hoy con las visitas sugeridas, ordenadas por cercanía desde la sucursal. */
async function armarRutaDeHoy(entrada: {
  vendedorId: string;
  sucursalId: string;
  fecha: string;
}): Promise<RutaDeReparto> {
  const sugeridas = await visitasSugeridas(entrada.vendedorId);
  const ordenadas = ordenarParadas(
    ubicacionDeSucursal(entrada.sucursalId),
    sugeridas.map((v) => ({
      ...v,
      id: v.clienteId,
      coordenadas: coordenadasDeCliente(v.clienteId, entrada.sucursalId),
    })),
  );
  return programarRuta({
    tipo: "VISITAS",
    fecha: entrada.fecha,
    salida: SALIDA_DE_VISITAS,
    operadorId: entrada.vendedorId,
    paradas: ordenadas.map((v) => ({ clienteId: v.clienteId, motivo: v.motivo })),
  });
}

/**
 * Ruta del día de un vendedor: el mapa de sus visitas, los traslados, la
 * gasolina del mes, la eficiencia de los desplazamientos y la lista de paradas
 * para marcarlas. Quien ve el planeador elige de qué vendedor ve la ruta.
 */
export function PantallaRutaDelDia() {
  const clienteConsultas = useQueryClient();
  const { usuario, sucursalActivaId } = useSesion();
  const verEquipo = usePermiso("logistica.planeador.ver");
  const puedeRegistrar = usePermiso("logistica.ruta-del-dia.registrar");
  const rutas = useLista(repoRutas);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);

  const [elegidoId, setElegidoId] = useState<string | undefined>(undefined);
  const [dialogoGasolina, setDialogoGasolina] = useState(false);
  const [porOmitir, setPorOmitir] = useState<ParadaDeRuta | null>(null);

  const vendedorId = (verEquipo ? elegidoId : undefined) ?? usuario?.id ?? "";
  const fechaHoy = hoy();

  const gasolina = useConsulta(
    ["logistica", "gasolina-del-mes", vendedorId, fechaHoy],
    () => gasolinaDelMes(vendedorId, fechaHoy),
  );
  const venta = useConsulta(["logistica", "venta-del-dia", vendedorId, fechaHoy], () =>
    ventaDelDiaDeVendedor(vendedorId, fechaHoy),
  );

  const ruta = rutas.datos.find(
    (r) =>
      r.tipo === "VISITAS" &&
      r.operadorId === vendedorId &&
      r.fecha === fechaHoy &&
      r.estado !== "CANCELADA",
  );
  const nombresDeClientes = useMemo(
    () => new Map(clientes.datos.map((c) => [c.id, c.nombre])),
    [clientes.datos],
  );
  const vendedores = useMemo(
    () =>
      usuarios.datos
        .filter(
          (u) =>
            u.esVendedor &&
            u.activo &&
            (sucursalActivaId === null || u.sucursalId === sucursalActivaId),
        )
        .map((u) => ({ valor: u.id, etiqueta: u.nombre, descripcion: u.cargo })),
    [usuarios.datos, sucursalActivaId],
  );
  const nombreVendedor = usuarios.datos.find((u) => u.id === vendedorId)?.nombre ?? "";

  const armar = useMutacion({
    ejecutar: armarRutaDeHoy,
    exito: (r) =>
      `Ruta ${r.folio} armada con ${formatCantidad(r.paradas.length, "visita", "visitas")}.`,
  });
  const registrar = useMutacion({
    ejecutar: (registro: Registro & { rutaId: string }) =>
      registro.tipo === "cerrar"
        ? cerrarRuta(registro.rutaId)
        : registro.tipo === "visitada"
          ? resolverParada(registro.rutaId, registro.parada.id, "VISITADA")
          : resolverParada(
              registro.rutaId,
              registro.parada.id,
              "OMITIDA",
              registro.motivo,
            ),
    exito: (r) =>
      r.estado === "COMPLETADA" || r.estado === "INCOMPLETA"
        ? `Ruta cerrada: ${ETIQUETA_ESTADO_RUTA[r.estado].toLowerCase()}.`
        : "Visita registrada.",
  });

  const listas = [rutas, clientes, usuarios];
  const error =
    listas.find((l) => l.error)?.error ?? gasolina.error ?? venta.error ?? null;
  const cargando = listas.some((l) => l.cargando);
  const reintentar = () =>
    void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] });

  const selector = verEquipo ? (
    <div className="w-full sm:w-64">
      <Label htmlFor="ruta-del-dia-vendedor" className="sr-only">
        Vendedor
      </Label>
      <SelectorBuscable
        id="ruta-del-dia-vendedor"
        opciones={vendedores}
        valor={vendedorId || undefined}
        onChange={setElegidoId}
        marcador="Elige al vendedor"
        vacio="No hay vendedores en esta sucursal."
      />
    </div>
  ) : null;

  async function registrarEn(registro: Registro) {
    if (!ruta) return;
    return registrar.ejecutar({ ...registro, rutaId: ruta.id });
  }

  return (
    <>
      <PageHeader
        titulo="Ruta del día"
        descripcion={`${formatFechaLarga(fechaHoy)}${nombreVendedor ? ` · ${nombreVendedor}` : ""}`}
        acciones={selector}
      />

      {error ? (
        <EstadoError error={error} onReintentar={reintentar} />
      ) : !cargando && !ruta ? (
        <EmptyState
          icono={MapPinned}
          titulo="Sin ruta hoy"
          descripcion={
            sucursalActivaId === null
              ? "Elige una sucursal para armar la ruta de hoy."
              : `Arma la ruta con tus visitas sugeridas: sale a las ${SALIDA_DE_VISITAS}, ordenada por cercanía.`
          }
          accion={
            puedeRegistrar && sucursalActivaId !== null && vendedorId ? (
              <Button
                disabled={armar.pendiente}
                onClick={() =>
                  void armar.ejecutar({
                    vendedorId,
                    sucursalId: sucursalActivaId,
                    fecha: fechaHoy,
                  })
                }
              >
                Armar mi ruta de hoy
              </Button>
            ) : undefined
          }
        />
      ) : ruta ? (
        <ContenidoDeRuta
          ruta={ruta}
          nombresDeClientes={nombresDeClientes}
          gasolina={gasolina.datos}
          ventaDelDia={venta.datos}
          puedeRegistrar={puedeRegistrar}
          ocupado={registrar.pendiente}
          onVisitada={(parada) => void registrarEn({ tipo: "visitada", parada })}
          onOmitir={setPorOmitir}
          onCerrar={() => void registrarEn({ tipo: "cerrar" })}
          onSolicitarGasolina={() => setDialogoGasolina(true)}
        />
      ) : null}

      <DialogoGasolina
        abierto={dialogoGasolina}
        onAbiertoChange={setDialogoGasolina}
        vendedorId={vendedorId}
        restante={gasolina.datos?.resumen.restante ?? 0}
      />

      <DialogoOmitir
        parada={porOmitir}
        nombreCliente={porOmitir ? nombreDeParada(porOmitir, nombresDeClientes) : ""}
        pendiente={registrar.pendiente}
        onCerrar={() => setPorOmitir(null)}
        onConfirmar={async (motivo) => {
          if (!porOmitir) return;
          const resultado = await registrarEn({
            tipo: "omitida",
            parada: porOmitir,
            motivo,
          });
          if (resultado?.ok) setPorOmitir(null);
        }}
      />
    </>
  );
}

function ContenidoDeRuta({
  ruta,
  nombresDeClientes,
  gasolina,
  ventaDelDia,
  puedeRegistrar,
  ocupado,
  onVisitada,
  onOmitir,
  onCerrar,
  onSolicitarGasolina,
}: {
  ruta: RutaDeReparto;
  nombresDeClientes: ReadonlyMap<string, string>;
  gasolina: Awaited<ReturnType<typeof gasolinaDelMes>> | undefined;
  ventaDelDia: number | undefined;
  puedeRegistrar: boolean;
  ocupado: boolean;
  onVisitada: (parada: ParadaDeRuta) => void;
  onOmitir: (parada: ParadaDeRuta) => void;
  onCerrar: () => void;
  onSolicitarGasolina: () => void;
}) {
  const base = ubicacionDeSucursal(ruta.sucursalId);
  const puntos = puntosDeRuta(ruta);
  const llegadas = llegadasPlaneadasDe(ruta);
  const nombreDeParadaPorId = (paradaId: string) => {
    const parada = ruta.paradas.find((p) => p.id === paradaId);
    return parada ? nombreDeParada(parada, nombresDeClientes) : "";
  };
  const traslados = trasladosDeRuta({
    salida: ruta.salida,
    base,
    puntos,
    nombreDe: nombreDeParadaPorId,
  });
  const avance = avanceDeVisitas(ruta);
  const todasResueltas = ruta.paradas.every(paradaResuelta);

  const pines: PinMapa[] = [
    {
      id: "base",
      coordenadas: base,
      etiqueta: "Sucursal",
      tono: "neutro",
      forma: "rombo",
    },
    ...ruta.paradas.map((p, i): PinMapa => ({
      id: p.id,
      coordenadas: puntos[i].coordenadas,
      etiqueta: `${p.orden}. ${nombreDeParada(p, nombresDeClientes)} · ${ETIQUETA_ESTADO_PARADA[p.estado]}`,
      tono: TONO_ESTADO_PARADA[p.estado],
      valor: String(p.orden),
      tamano: "sm",
    })),
  ];
  const trayectos: TrayectoMapa[] = [
    {
      id: ruta.id,
      etiqueta: `Ruta de ${formatCantidad(ruta.paradas.length, "visita", "visitas")}: ${traslados.total}`,
      puntos: [base, ...puntos.map((p) => p.coordenadas), base],
      tono: "azul",
    },
  ];

  const tarjetas =
    gasolina && ventaDelDia !== undefined
      ? tarjetasDeEficiencia({
          kmDeHoy: gasolina.kmDeHoy,
          kmDelPlan: gasolina.kmDelPlan,
          parametros: gasolina.parametros,
          ventaDelDia,
        })
      : undefined;
  const resumen = gasolina?.resumen;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-2">
          <Mapa
            pines={pines}
            trayectos={trayectos}
            altura={380}
            etiqueta="Mapa de la ruta del día"
          />
          <p className="text-xs text-texto-secundario">
            El rombo es la sucursal; los números, el orden de visita. Trayectos en línea
            recta, distancias aproximadas.
          </p>
        </div>
        <SectionCard
          titulo="Traslados"
          extra={<span className="text-xs text-texto-secundario">{traslados.total}</span>}
        >
          <ol className="grid gap-2">
            {traslados.filas.map((f, i) => (
              <li
                key={i}
                className="flex min-w-0 items-start justify-between gap-3 text-sm"
              >
                <span className="min-w-0">
                  <span className="block truncate text-texto">
                    {f.desde} → {f.hasta}
                  </span>
                  <span className="text-xs text-texto-secundario tabular-nums">
                    llega {f.llegada}
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs text-texto-secundario tabular-nums">
                  {formatNumero(f.minutos)} min · {formatNumero(f.km)} km
                </span>
              </li>
            ))}
          </ol>
        </SectionCard>
      </div>

      <SectionCard
        titulo="Gasolina del mes"
        extra={
          resumen ? (
            <StatusChip
              tono={TONO_GASOLINA[resumen.estado]}
              etiqueta={ETIQUETA_GASOLINA[resumen.estado]}
            />
          ) : null
        }
      >
        {gasolina && resumen ? (
          <div className="grid gap-3">
            <BarraProgreso
              valor={resumen.presupuesto > 0 ? resumen.gastado / resumen.presupuesto : 0}
              tono={TONO_GASOLINA[resumen.estado]}
              etiqueta="Gasolina gastada contra el presupuesto del mes"
            />
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums">
              <span>
                Gastado <strong>{formatMoneda(resumen.gastado)}</strong> de{" "}
                {formatMoneda(resumen.presupuesto)}
              </span>
              <span className="text-texto-secundario">
                Tope {formatMoneda(resumen.topeEfectivo)}
                {gasolina.topeExtra > 0
                  ? ` (incluye ${formatMoneda(gasolina.topeExtra)} adicionales)`
                  : ""}
              </span>
              <span className="text-texto-secundario">
                Hoy {formatNumero(gasolina.kmDeHoy)} de {formatNumero(gasolina.kmDelPlan)}{" "}
                km del plan
              </span>
            </p>
            <p role="status" className="flex items-start gap-2 text-sm text-texto">
              <Fuel
                aria-hidden
                className={
                  resumen.teAlcanza
                    ? "size-4 shrink-0 text-exito"
                    : "size-4 shrink-0 text-peligro"
                }
              />
              {avisoDeGasolina(resumen)}
            </p>
            <SoloConPermiso permiso="logistica.ruta-del-dia.solicitar">
              <div>
                <Button variant="outline" onClick={onSolicitarGasolina}>
                  Solicitar gasolina adicional
                </Button>
              </div>
            </SoloConPermiso>
          </div>
        ) : (
          <p className="text-sm text-texto-secundario">Cargando…</p>
        )}
      </SectionCard>

      <section aria-labelledby="eficiencia" className="flex flex-col gap-2">
        <h2 id="eficiencia" className="text-sm font-medium text-texto">
          Eficiencia de los desplazamientos
        </h2>
        <KpiRow>
          <KpiCard
            etiqueta="Km de la ruta"
            valor={tarjetas?.textos.km ?? "—"}
            subtexto="recorridos contra el plan"
            cargando={!tarjetas}
          />
          <KpiCard
            etiqueta="Costo del día"
            valor={tarjetas?.textos.costo ?? "—"}
            subtexto="traslado del plan y sus litros"
            cargando={!tarjetas}
          />
          <KpiCard
            etiqueta="Tiempo en el auto"
            valor={tarjetas?.textos.tiempo ?? "—"}
            subtexto="de una jornada de 8 horas"
            tono={tarjetas?.alertaEnAuto ? "alerta" : undefined}
            cargando={!tarjetas}
          />
          <KpiCard
            etiqueta="Venta por peso de gasolina"
            valor={tarjetas?.textos.ventaPorPeso ?? "—"}
            subtexto="venta del día sin IVA entre el costo"
            cargando={!tarjetas}
          />
        </KpiRow>
        {tarjetas?.alertaEnAuto ? (
          <p
            role="status"
            className="flex items-start gap-2 rounded-lg border border-atencion bg-atencion-sutil px-3 py-2 text-sm text-texto"
          >
            <CarFront aria-hidden className="size-4 shrink-0 text-atencion" />
            <span>
              <strong>Demasiado tiempo en el auto.</strong> Agrupa por zona antes de
              salir.
            </span>
          </p>
        ) : null}
      </section>

      <SectionCard
        titulo="Paradas"
        extra={
          <span className="flex items-center gap-2 text-xs text-texto-secundario">
            {avance.texto}
            <StatusChip
              tono={TONO_ESTADO_RUTA[ruta.estado]}
              etiqueta={ETIQUETA_ESTADO_RUTA[ruta.estado]}
            />
          </span>
        }
      >
        <div className="grid gap-3">
          <BarraProgreso
            valor={avance.total > 0 ? avance.hechas / avance.total : 0}
            tono="marca"
            etiqueta="Visitas hechas"
          />
          <ol className="grid gap-2">
            {ruta.paradas.map((p, i) => {
              const pendiente = !paradaResuelta(p);
              return (
                <li
                  key={p.id}
                  className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-borde pb-2 last:border-b-0"
                >
                  <span className="w-5 shrink-0 text-right font-medium tabular-nums">
                    {p.orden}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium text-texto">
                      {nombreDeParada(p, nombresDeClientes)}
                    </span>
                    <span className="truncate text-xs text-texto-secundario">
                      {p.motivo} ·{" "}
                      {p.llegadaReal
                        ? `llegó ${p.llegadaReal}`
                        : `llega ${llegadas[i] ?? "—"}`}
                    </span>
                  </span>
                  <StatusChip
                    tono={TONO_ESTADO_PARADA[p.estado]}
                    etiqueta={ETIQUETA_ESTADO_PARADA[p.estado]}
                  />
                  {pendiente && puedeRegistrar && ruta.estado !== "COMPLETADA" ? (
                    <span className="flex gap-2">
                      <Button
                        size="sm"
                        disabled={ocupado}
                        onClick={() => onVisitada(p)}
                        aria-label={`Marcar visitada la parada ${p.orden}`}
                      >
                        <Check aria-hidden />
                        Marcar visitada
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={ocupado}
                        onClick={() => onOmitir(p)}
                        aria-label={`Omitir la parada ${p.orden}`}
                      >
                        <SkipForward aria-hidden />
                        Omitir
                      </Button>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
          {todasResueltas && ruta.estado === "EN_CURSO" && puedeRegistrar ? (
            <div className="flex justify-end">
              <Button disabled={ocupado} onClick={onCerrar}>
                Cerrar mi ruta
              </Button>
            </div>
          ) : null}
          {!puedeRegistrar ? (
            <p className="flex items-center gap-1 text-xs text-texto-secundario">
              <Info aria-hidden className="size-3.5" />
              Solo lectura: tu rol no registra visitas.
            </p>
          ) : null}
        </div>
      </SectionCard>
    </div>
  );
}

/** «Omitir» una parada: pide el motivo antes de registrarla. */
function DialogoOmitir({
  parada,
  nombreCliente,
  pendiente,
  onCerrar,
  onConfirmar,
}: {
  parada: ParadaDeRuta | null;
  nombreCliente: string;
  pendiente: boolean;
  onCerrar: () => void;
  onConfirmar: (motivo: string) => Promise<void>;
}) {
  return (
    <Dialog
      open={parada !== null}
      onOpenChange={(abrir) => {
        if (!abrir) onCerrar();
      }}
    >
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Omitir la visita</DialogTitle>
          <DialogDescription>
            {parada ? descripcionDeOmitir(parada.orden, nombreCliente) : null}
          </DialogDescription>
        </DialogHeader>
        {parada ? (
          <FormularioOmitir
            key={parada.id}
            pendiente={pendiente}
            onCerrar={onCerrar}
            onConfirmar={onConfirmar}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** Se monta con cada parada: su motivo y su error no pasan a la siguiente. */
function FormularioOmitir({
  pendiente,
  onCerrar,
  onConfirmar,
}: {
  pendiente: boolean;
  onCerrar: () => void;
  onConfirmar: (motivo: string) => Promise<void>;
}) {
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(evento) => {
        evento.preventDefault();
        if (!motivo.trim()) {
          setError("Escribe el motivo para omitir la visita.");
          return;
        }
        void onConfirmar(motivo.trim());
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="omitir-motivo">Motivo</Label>
        <Textarea
          id="omitir-motivo"
          rows={3}
          value={motivo}
          aria-invalid={error ? true : undefined}
          onChange={(evento) => {
            setMotivo(evento.target.value);
            setError(null);
          }}
        />
        {error ? (
          <p role="alert" className="text-xs text-peligro">
            {error}
          </p>
        ) : null}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pendiente} onClick={onCerrar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pendiente}>
          Omitir
        </Button>
      </DialogFooter>
    </form>
  );
}
