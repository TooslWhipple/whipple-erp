"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, RefreshCw, RotateCcw, Route, WifiOff } from "lucide-react";

import {
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  PageHeader,
  SectionCard,
  SegmentedControl,
  SelectorBuscable,
  StatusChip,
  VistaTelefono,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { repoClientes, repoProductos, type Producto } from "@/modulos/catalogos";
import {
  repoCierresDiarios,
  type CuentaBancaria,
  type CuentaPorCobrar,
  repoCuentasBancarias,
  repoCuentasPorCobrar,
  repoPagos,
  repoTickets,
} from "@/modulos/finanzas";
import { repoPedidos } from "@/modulos/ventas";
import { RAIZ_CONSULTAS, useConsulta, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatCantidad, formatFechaLarga, formatNumero } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import { repoRutas } from "../../datos/repositorios";
import type { RutaDeReparto } from "../../dominio/tipos";
import {
  colaDelUsuario,
  fijarSinSenal,
  reintentarAccion,
  sincronizarCola,
  visitarEnRuta,
} from "../datos/servicios-asesores";
import {
  resumenDelCierre,
  type AccionEnCola,
  type ResumenDelCierre,
} from "../dominio/asesores";
import { clientesDeLaRuta, filasDeCola } from "./agregados";
import {
  PantallaCierre,
  PantallaCobranza,
  PantallaNuevoPedido,
} from "./pantallas-de-asesor";

type Pestana = "PEDIDO" | "COBRANZA" | "CIERRE";

/** Una ruta de visitas siempre lleva a su asesor. */
type RutaDeAsesor = RutaDeReparto & { operadorId: string };

function esRutaDeAsesor(ruta: RutaDeReparto): ruta is RutaDeAsesor {
  return ruta.tipo === "VISITAS" && ruta.operadorId !== undefined;
}

const PESTANAS: readonly {
  valor: Pestana;
  etiqueta: string;
  solucion: IdSolucion;
  nombre: string;
}[] = [
  {
    valor: "PEDIDO",
    etiqueta: "Nuevo pedido",
    solucion: "ventas-y-crm",
    nombre: "Ventas y CRM",
  },
  {
    valor: "COBRANZA",
    etiqueta: "Cobranza",
    solucion: "cobranza-multiforma",
    nombre: "Cobranza multiforma",
  },
  {
    valor: "CIERRE",
    etiqueta: "Cierre del día",
    solucion: "cierre-diario-del-asesor",
    nombre: "Cierre diario del asesor",
  },
];

/**
 * App de asesores (decisiones 10 y 11 del sub-plan 11b, captura p13-1): el
 * vendedor en ruta levanta pedidos, cobra y cierra su día desde el teléfono;
 * sin señal, lo que captura se guarda en una cola y se sincroniza después.
 */
export function PantallaAppDeAsesores() {
  const clienteConsultas = useQueryClient();
  const { usuario, sucursalActivaId } = useSesion();
  const puedeOperar = usePermiso("logistica.asesores.operar");
  const prendidas: Readonly<Record<Pestana, boolean>> = {
    PEDIDO: useSolucionActiva("ventas-y-crm"),
    COBRANZA: useSolucionActiva("cobranza-multiforma"),
    CIERRE: useSolucionActiva("cierre-diario-del-asesor"),
  };
  const rutas = useLista(repoRutas);
  const clientes = useLista(repoClientes);
  const productos = useLista(repoProductos);
  const cuentas = useLista(repoCuentasPorCobrar);
  const bancos = useLista(repoCuentasBancarias);
  const pagos = useLista(repoPagos);
  const tickets = useLista(repoTickets);
  const cierres = useLista(repoCierresDiarios);
  const pedidos = useLista(repoPedidos);
  const usuarios = useLista(repoUsuarios);
  const cola = useConsulta(["logistica", "cola-de-campo", usuario?.id], colaDelUsuario);
  const [elegidaId, setElegidaId] = useState<string | undefined>(undefined);
  const [pestana, setPestana] = useState<Pestana>("PEDIDO");

  const fechaHoy = hoy();
  const deHoy = useMemo(
    () =>
      rutas.datos
        .filter(esRutaDeAsesor)
        .filter((r) => r.fecha === fechaHoy && r.estado !== "CANCELADA"),
    [rutas.datos, fechaHoy],
  );
  const propia = deHoy.find((r) => r.operadorId === usuario?.id);
  const ruta = propia ?? deHoy.find((r) => r.id === elegidaId);
  const nombres = useMemo(
    () => new Map(clientes.datos.map((c) => [c.id, c.nombre])),
    [clientes.datos],
  );
  const nombreDeUsuario = (id: string | undefined) =>
    usuarios.datos.find((u) => u.id === id)?.nombre ?? "";

  const todas = sucursalActivaId === null;
  const esDueno = ruta !== undefined && ruta.id === propia?.id;
  const opera = (esDueno || puedeOperar) && !todas;

  const listas = [
    rutas,
    clientes,
    productos,
    cuentas,
    bancos,
    pagos,
    tickets,
    cierres,
    pedidos,
    usuarios,
  ];
  const error = listas.find((l) => l.error)?.error ?? cola.error ?? null;
  const cargando = listas.some((l) => l.cargando);
  const reintentar = () =>
    void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] });

  const selector =
    !propia && deHoy.length > 0 ? (
      <div className="w-full sm:w-72">
        <Label htmlFor="asesores-ruta" className="sr-only">
          Ruta de visitas
        </Label>
        <SelectorBuscable
          id="asesores-ruta"
          opciones={deHoy.map((r) => ({
            valor: r.id,
            etiqueta: nombreDeUsuario(r.operadorId) || r.nombre,
            descripcion: r.folio,
          }))}
          valor={ruta?.id}
          onChange={setElegidaId}
          marcador="Elige al asesor"
        />
      </div>
    ) : null;

  return (
    <>
      <PageHeader
        titulo="App de asesores"
        descripcion={
          <span className="inline-flex flex-wrap items-center gap-2">
            {formatFechaLarga(fechaHoy)}
            {ruta ? ` · ${nombreDeUsuario(ruta.operadorId)}` : ""}
            <InsigniaDemostracion />
          </span>
        }
        acciones={selector}
      />
      {error ? (
        <EstadoError error={error} onReintentar={reintentar} />
      ) : cargando ? null : deHoy.length === 0 ? (
        <EmptyState
          icono={Route}
          titulo="No tienes ruta de visitas hoy"
          descripcion="Arma tu ruta en «Ruta del día» para levantar pedidos, cobrar y cerrar tu día desde aquí."
        />
      ) : !ruta ? (
        <EmptyState
          icono={Route}
          titulo="Elige un asesor"
          descripcion="No tienes ruta de visitas hoy: elige la de un asesor para verla."
        />
      ) : (
        <ContenidoDeAsesor
          ruta={ruta}
          clientes={clientesDeLaRuta(ruta, (id) => nombres.get(id) ?? id)}
          esDueno={esDueno}
          opera={opera}
          todas={todas}
          pestana={pestana}
          onPestana={setPestana}
          prendidas={prendidas}
          productos={productos.datos.filter((p) => p.activo && p.moneda === "MXN")}
          cuentas={cuentas.datos}
          bancos={bancos.datos}
          hoy={fechaHoy}
          resumen={resumenDelCierre({
            usuarioId: ruta.operadorId,
            hoy: fechaHoy,
            pedidos: pedidos.datos,
            pagos: pagos.datos,
            tickets: tickets.datos,
            paradas: ruta.paradas,
          })}
          cerrado={cierres.datos.some(
            (c) => c.asesorId === ruta.operadorId && c.fecha === fechaHoy,
          )}
          cola={cola.datos ?? []}
        />
      )}
    </>
  );
}

function ContenidoDeAsesor({
  ruta,
  clientes,
  esDueno,
  opera,
  todas,
  pestana,
  onPestana,
  prendidas,
  productos,
  cuentas,
  bancos,
  hoy,
  resumen,
  cerrado,
  cola,
}: {
  ruta: RutaDeAsesor;
  clientes: ReturnType<typeof clientesDeLaRuta>;
  esDueno: boolean;
  opera: boolean;
  todas: boolean;
  pestana: Pestana;
  onPestana: (pestana: Pestana) => void;
  prendidas: Readonly<Record<Pestana, boolean>>;
  productos: readonly Producto[];
  cuentas: readonly CuentaPorCobrar[];
  bancos: readonly CuentaBancaria[];
  hoy: FechaISO;
  resumen: ResumenDelCierre;
  cerrado: boolean;
  cola: readonly AccionEnCola[];
}) {
  const senal = useMutacion({
    ejecutar: (sinSenal: boolean) => fijarSinSenal(ruta.id, sinSenal),
    exito: (r) =>
      r.sinSenal
        ? "Sin señal: lo que captures se guarda en la cola."
        : "Señal recuperada.",
  });
  const visitar = useMutacion({
    ejecutar: (paradaId: string) => visitarEnRuta(ruta.id, paradaId),
    exito: (r) =>
      r.encolada
        ? "Visita guardada: se sincroniza al tener señal."
        : "Visita registrada.",
  });
  const sincronizar = useMutacion({
    ejecutar: sincronizarCola,
    exito: (r) =>
      `${formatCantidad(r.sincronizadas, "acción sincronizada", "acciones sincronizadas")}${
        r.fallidas > 0 ? `, ${formatCantidad(r.fallidas, "falló", "fallaron")}` : ""
      }.`,
  });
  const reintentar = useMutacion({
    ejecutar: reintentarAccion,
    exito: "La acción volvió a la cola.",
  });
  const { filas, resumen: resumenCola } = filasDeCola(cola);
  const actual = PESTANAS.find((p) => p.valor === pestana) ?? PESTANAS[0];

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
      <VistaTelefono titulo={`Ruta de hoy · ${clientes.avance}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {ruta.sinSenal ? (
            <StatusChip tono="rojo" etiqueta="Sin señal" />
          ) : (
            <StatusChip tono="verde" etiqueta="Con señal" />
          )}
          {opera ? (
            <div className="flex items-center gap-2">
              <Label htmlFor="asesores-sin-senal" className="text-xs">
                Sin señal
              </Label>
              <Switch
                id="asesores-sin-senal"
                checked={ruta.sinSenal === true}
                disabled={senal.pendiente}
                onCheckedChange={(valor) => void senal.ejecutar(valor)}
              />
            </div>
          ) : null}
        </div>
        {todas ? (
          <p role="status" className="text-xs text-texto-secundario">
            Estás viendo todas las sucursales: elige una para operar.
          </p>
        ) : !opera ? (
          <p role="status" className="text-xs text-texto-secundario">
            Vista de solo lectura de la ruta de otro asesor.
          </p>
        ) : null}
        <SegmentedControl
          etiqueta="Pantalla de la app"
          opciones={PESTANAS}
          valor={pestana}
          onChange={onPestana}
        />
        {!prendidas[actual.valor] ? (
          <p role="status" className="text-xs text-texto-secundario">
            «{actual.etiqueta}» está apagada: prende la solución «{actual.nombre}» en
            Configuración para usarla.
          </p>
        ) : pestana === "PEDIDO" ? (
          <PantallaNuevoPedido
            ruta={ruta}
            vendedorId={ruta.operadorId}
            clientes={clientes.clientes}
            productos={productos}
            hoy={hoy}
            opera={opera}
          />
        ) : pestana === "COBRANZA" ? (
          <PantallaCobranza
            ruta={ruta}
            clientes={clientes.clientes}
            cuentas={cuentas}
            bancos={bancos}
            hoy={hoy}
            opera={opera}
          />
        ) : (
          <PantallaCierre
            ruta={ruta}
            resumen={resumen}
            hoy={hoy}
            cerrado={cerrado}
            opera={opera && esDueno}
          />
        )}
      </VistaTelefono>

      <div className="grid gap-4">
        <SectionCard
          titulo="Clientes de hoy"
          extra={<span className="text-xs text-texto-secundario">{clientes.avance}</span>}
        >
          <ol className="grid gap-2">
            {clientes.clientes.map((c) => (
              <li
                key={c.paradaId}
                className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span className="min-w-0">
                  <span className="block truncate">
                    {formatNumero(c.orden)}. {c.cliente}
                  </span>
                  <span className="text-xs text-texto-secundario">{c.motivo}</span>
                </span>
                <span className="flex items-center gap-2">
                  <StatusChip tono={c.tono} etiqueta={c.etiqueta} />
                  {opera && c.pendiente ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={visitar.pendiente}
                      onClick={() => void visitar.ejecutar(c.paradaId)}
                    >
                      <Check aria-hidden />
                      Marcar visitada
                    </Button>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        </SectionCard>

        {opera ? (
          <SectionCard
            titulo="Cola sin señal"
            extra={
              <span className="text-xs text-texto-secundario">
                {formatCantidad(resumenCola.pendientes, "pendiente", "pendientes")}
              </span>
            }
          >
            <div className="grid gap-3">
              {ruta.sinSenal ? (
                <p className="flex items-center gap-2 text-xs text-texto-secundario">
                  <WifiOff aria-hidden className="size-4" />
                  Apaga «Sin señal» para sincronizar.
                </p>
              ) : (
                <div>
                  <Button
                    variant="outline"
                    disabled={sincronizar.pendiente || resumenCola.pendientes === 0}
                    onClick={() => void sincronizar.ejecutar(undefined)}
                  >
                    <RefreshCw aria-hidden />
                    Sincronizar
                  </Button>
                </div>
              )}
              {filas.length === 0 ? (
                <p className="text-xs text-texto-secundario">No hay nada en la cola.</p>
              ) : (
                <ol className="grid gap-2">
                  {filas.map((f) => (
                    <li
                      key={f.id}
                      className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm"
                    >
                      <span className="min-w-0">
                        <span className="block">{f.tipo}</span>
                        {f.detalle ? (
                          <span
                            className={
                              f.estado === "FALLIDA"
                                ? "text-xs text-peligro"
                                : "text-xs text-texto-secundario"
                            }
                          >
                            {f.detalle}
                          </span>
                        ) : null}
                      </span>
                      <span className="flex items-center gap-2">
                        <StatusChip tono={f.tono} etiqueta={f.etiqueta} />
                        {f.puedeReintentar && !ruta.sinSenal ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={reintentar.pendiente}
                            onClick={() => void reintentar.ejecutar(f.id)}
                          >
                            <RotateCcw aria-hidden />
                            Reintentar
                          </Button>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </SectionCard>
        ) : null}
      </div>
    </div>
  );
}
