"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus, Recycle } from "lucide-react";

import {
  CampoFormulario,
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  PageHeader,
  SelectorBuscable,
  SoloConPermiso,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { RAIZ_CONSULTAS, useConsulta } from "@/nucleo/datos/hooks";
import { hoy, mesDe } from "@/nucleo/fechas";
import { formatMesAnio } from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import {
  leerTableroDeRecoleccion,
  mesAlAbrir,
  type TableroDeRecoleccion,
} from "./datos/lectura";
import { DialogoServicio } from "./dialogo-servicio";
import { PanelServicio } from "./panel-servicio";
import { MenuDescargarReporte, ReporteRecoleccion } from "./reporte/reporte-recoleccion";
import { resumenDeReporte } from "./reporte/reporte";
import { ResumenDelMes } from "./resumen-del-mes";
import { ServicioActivo } from "./servicio-activo";
import { ServiciosDelMes } from "./servicios-del-mes";

const PERMISO_CREAR = "logistica.recoleccion.crear";

/** Flechas ‹ › que no salen de los meses disponibles del cliente. */
function SelectorDePeriodo({
  mes,
  meses,
  onCambiar,
}: {
  mes: string;
  /** `undefined` mientras el tablero carga: las flechas esperan. */
  meses: readonly string[] | undefined;
  onCambiar: (mes: string) => void;
}) {
  const indice = meses?.indexOf(mes) ?? -1;
  const anterior = meses && indice > 0 ? meses[indice - 1] : undefined;
  const siguiente = meses && indice >= 0 ? meses[indice + 1] : undefined;
  return (
    <div role="group" aria-label="Periodo" className="flex items-center gap-1">
      <Button
        variant="outline"
        size="icon"
        aria-label="Mes anterior"
        disabled={anterior === undefined}
        onClick={() => {
          if (anterior) onCambiar(anterior);
        }}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <span
        aria-live="polite"
        className="min-w-24 text-center text-sm font-medium text-texto tabular-nums"
      >
        {formatMesAnio(mes)}
      </span>
      <Button
        variant="outline"
        size="icon"
        aria-label="Mes siguiente"
        disabled={siguiente === undefined}
        onClick={() => {
          if (siguiente) onCambiar(siguiente);
        }}
      >
        <ChevronRight aria-hidden />
      </Button>
    </div>
  );
}

function BotonNuevoServicio({ onClick }: { onClick: () => void }) {
  return (
    <SoloConPermiso permiso={PERMISO_CREAR}>
      <Button onClick={onClick}>
        <Plus aria-hidden />
        Nuevo servicio
      </Button>
    </SoloConPermiso>
  );
}

function TableroDeLaSucursal() {
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();
  const [clienteElegido, setClienteElegido] = useState<string | undefined>(undefined);
  const [mesElegido, setMesElegido] = useState<string | undefined>(undefined);
  const [seleccionado, setSeleccionado] = useState<string | undefined>(undefined);
  const [nuevo, setNuevo] = useState(false);
  const [imprimible, setImprimible] = useState(false);
  const mes = mesElegido ?? mesDe(fechaHoy);

  const consulta = useConsulta(
    ["logistica.serviciosDeRecoleccion", "tablero", clienteElegido ?? "", mes, fechaHoy],
    () => leerTableroDeRecoleccion(clienteElegido, mes, fechaHoy),
  );
  const tablero: TableroDeRecoleccion | undefined = consulta.datos;
  const cliente = tablero?.cliente;
  const resumen =
    tablero && cliente ? resumenDeReporte(cliente, mes, tablero) : undefined;
  const fila = tablero?.serviciosDelMes.find((f) => f.servicio.id === seleccionado);

  const elegirCliente = (clienteId: string) => {
    setClienteElegido(clienteId);
    setMesElegido(undefined);
    setSeleccionado(undefined);
  };
  const abrirServicio = (servicioId: string, fecha: string) => {
    setMesElegido(mesAlAbrir(fecha, tablero?.meses ?? [], fechaHoy));
    setSeleccionado(servicioId);
  };

  if (imprimible && resumen) {
    return <ReporteRecoleccion resumen={resumen} onVolver={() => setImprimible(false)} />;
  }

  const sinClientes = tablero !== undefined && tablero.clientes.length === 0;

  return (
    <>
      <PageHeader
        titulo="Recolección de residuos"
        descripcion={
          <span className="inline-flex flex-wrap items-center gap-2">
            Servicios de recolección, toneladas y CO2e de cada cliente generador
            <InsigniaDemostracion />
          </span>
        }
        acciones={
          <>
            <MenuDescargarReporte
              resumen={resumen}
              onVistaImprimible={() => setImprimible(true)}
            />
            <BotonNuevoServicio onClick={() => setNuevo(true)} />
          </>
        }
      />
      {consulta.error ? (
        <EstadoError
          error={consulta.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : sinClientes ? (
        <EmptyState
          icono={Recycle}
          titulo="Sin clientes generadores en esta sucursal"
          descripcion="Programa el primer servicio de recolección para un cliente."
          accion={<BotonNuevoServicio onClick={() => setNuevo(true)} />}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="w-full max-w-sm min-w-0">
              <CampoFormulario etiqueta="Cliente generador" htmlFor="recoleccion-cliente">
                <SelectorBuscable
                  id="recoleccion-cliente"
                  opciones={(tablero?.clientes ?? []).map((c) => ({
                    valor: c.id,
                    etiqueta: c.nombre,
                  }))}
                  valor={cliente?.id}
                  onChange={elegirCliente}
                  marcador={consulta.cargando ? "Cargando clientes…" : "Elige un cliente"}
                  disabled={tablero === undefined}
                />
              </CampoFormulario>
            </div>
            <SelectorDePeriodo
              mes={mes}
              meses={tablero?.meses}
              onCambiar={setMesElegido}
            />
          </div>
          {tablero ? (
            <ServicioActivo
              tablero={tablero}
              onAbrir={(servicio) => abrirServicio(servicio.id, servicio.fecha)}
            />
          ) : null}
          <ResumenDelMes
            tablero={tablero}
            periodo={formatMesAnio(mes)}
            cliente={cliente?.nombre ?? "el cliente"}
            cargando={consulta.cargando}
          />
          <ServiciosDelMes
            filas={tablero?.serviciosDelMes ?? []}
            cargando={consulta.cargando}
            nombreArchivo={`servicios-recoleccion-${cliente?.id ?? "cliente"}-${mes}`}
            seleccionadoId={seleccionado}
            onSeleccionar={setSeleccionado}
          />
        </div>
      )}
      <PanelServicio
        fila={fila}
        hoy={fechaHoy}
        onCerrar={() => setSeleccionado(undefined)}
      />
      <DialogoServicio
        abierto={nuevo}
        onAbiertoChange={setNuevo}
        clienteInicial={cliente?.id ?? ""}
        onGuardado={(servicio) => {
          setClienteElegido(servicio.clienteId);
          abrirServicio(servicio.id, servicio.fecha);
        }}
      />
    </>
  );
}

/**
 * Recolección de residuos (sub-plan 11c, captura p32-1): el tablero de un
 * cliente generador visto por Logística. Al cambiar de sucursal, la elección
 * de cliente, mes y servicio vuelve a empezar.
 */
export function PantallaRecoleccion() {
  const { sucursalActivaId } = useSesion();
  return <TableroDeLaSucursal key={sucursalActivaId ?? "todas"} />;
}
