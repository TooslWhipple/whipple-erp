"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Inbox, MailPlus, TimerOff } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  KpiCard,
  KpiRow,
  PageHeader,
  PillsFiltro,
  SegmentedControl,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { diasEntre, hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { repoCotizacionesSolicitud, repoSolicitudes } from "../datos/repositorios";
import { simularSolicitudes } from "../datos/servicios";
import { ETIQUETA_ESTADO_SOLICITUD, TONO_ESTADO_SOLICITUD } from "../dominio/solicitudes";
import type { SolicitudCotizacion } from "../dominio/tipos";
import {
  conteoSolicitudes,
  estadosDeSolicitudes,
  filtrarSolicitudes,
  historialDeCotizaciones,
  lineasDelHistorial,
  solicitudesPerdidas,
  totalesDelHistorial,
  type FiltroSolicitud,
} from "./agregados";
import { HistorialCotizaciones } from "./historial";
import { PanelSolicitud } from "./panel-solicitud";

type Vista = "solicitudes" | "historial" | "perdidas";

/** Solicitudes de cliente del portal: filtrarlas, cotizarlas, su historial y las perdidas. */
export function PantallaSolicitudes() {
  const solicitudes = useLista(repoSolicitudes);
  const cotizaciones = useLista(repoCotizacionesSolicitud);
  const clientes = useLista(repoClientes);
  const clienteConsultas = useQueryClient();
  const puedeCotizar = usePermiso("ventas.solicitudes.cotizar");
  const hoy = hoyReal();

  const [vista, setVista] = useState<Vista>("solicitudes");
  const [filtro, setFiltro] = useState<FiltroSolicitud>("TODAS");
  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    null,
  );

  const nombreCliente = useMemo(
    () => new Map(clientes.datos.map((c) => [c.id, c.nombre])),
    [clientes.datos],
  );
  const estados = useMemo(
    () => estadosDeSolicitudes(solicitudes.datos, cotizaciones.datos, hoy),
    [solicitudes.datos, cotizaciones.datos, hoy],
  );
  const conteo = conteoSolicitudes(estados);
  const filtradas = filtrarSolicitudes(solicitudes.datos, estados, filtro);
  const perdidas = solicitudesPerdidas(solicitudes.datos, estados);
  const historial = historialDeCotizaciones(cotizaciones.datos, solicitudes.datos);
  const totalesHistorial = totalesDelHistorial(historial);
  const seleccionada = inspector
    ? solicitudes.datos.find((s) => s.id === inspector.id)
    : undefined;

  const simular = useMutacion({
    ejecutar: () => simularSolicitudes(),
    exito: (creadas) =>
      `Llegaron ${creadas.length} solicitudes nuevas: ${creadas.map((s) => s.folio).join(", ")}.`,
  });

  const error = solicitudes.error ?? cotizaciones.error ?? clientes.error;
  const cargando = solicitudes.cargando || cotizaciones.cargando || clientes.cargando;

  function abrir(solicitud: SolicitudCotizacion) {
    setInspector({ id: solicitud.id, abierto: true });
  }

  const botonSimular = (
    <Button disabled={simular.pendiente} onClick={() => void simular.ejecutar(undefined)}>
      <MailPlus aria-hidden />
      Simular solicitudes nuevas
    </Button>
  );

  const columnaFolio: ColumnDef<SolicitudCotizacion> = {
    id: "folio",
    header: "Folio",
    accessorFn: (s) => s.folio,
    cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
  };
  const columnaCliente: ColumnDef<SolicitudCotizacion> = {
    id: "cliente",
    header: "Cliente",
    accessorFn: (s) => nombreCliente.get(s.clienteId) ?? "",
    cell: ({ getValue }) => (
      <span className="block truncate font-medium text-texto">
        {getValue<string>() || "Cliente no encontrado"}
      </span>
    ),
  };
  const columnaVigencia: ColumnDef<SolicitudCotizacion> = {
    id: "vigencia",
    header: "Vigencia",
    accessorFn: (s) => s.vigencia,
    cell: ({ row }) => (
      <span className="tabular-nums">{formatFecha(row.original.vigencia)}</span>
    ),
  };
  const columnaPartidas: ColumnDef<SolicitudCotizacion> = {
    id: "partidas",
    header: "Partidas",
    accessorFn: (s) => s.partidas.length,
    meta: { alinear: "derecha" },
  };

  const columnas: ColumnDef<SolicitudCotizacion>[] = [
    columnaFolio,
    columnaCliente,
    {
      id: "fecha",
      header: "Recibida",
      accessorFn: (s) => s.fecha,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.fecha)}</span>
      ),
    },
    columnaVigencia,
    columnaPartidas,
    {
      id: "urgencia",
      header: "Urgencia",
      accessorFn: (s) => (s.partidas.some((p) => p.urgente) ? "Urgente" : "Normal"),
      cell: ({ row }) =>
        row.original.partidas.some((p) => p.urgente) ? (
          <StatusChip tono="ambar" etiqueta="Urgente" />
        ) : (
          <span className="text-texto-secundario">Normal</span>
        ),
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (s) => {
        const estado = estados.get(s.id);
        return estado ? ETIQUETA_ESTADO_SOLICITUD[estado] : "";
      },
      cell: ({ row }) => {
        const estado = estados.get(row.original.id);
        return estado ? (
          <StatusChip
            tono={TONO_ESTADO_SOLICITUD[estado]}
            etiqueta={ETIQUETA_ESTADO_SOLICITUD[estado]}
          />
        ) : null;
      },
    },
  ];

  const columnasPerdidas: ColumnDef<SolicitudCotizacion>[] = [
    columnaFolio,
    columnaCliente,
    columnaVigencia,
    {
      id: "vencida",
      header: "Días vencida",
      accessorFn: (s) => diasEntre(s.vigencia, hoy),
      cell: ({ getValue }) => (
        <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
      ),
      meta: { alinear: "derecha" },
    },
    columnaPartidas,
  ];

  const vacioSolicitudes = (
    <EmptyState
      icono={Inbox}
      titulo="No hay solicitudes de clientes"
      descripcion="Las solicitudes llegan del portal de clientes. En la demostración puedes simular unas nuevas."
      accion={puedeCotizar ? botonSimular : undefined}
    />
  );

  function contenido() {
    if (vista === "historial") {
      return (
        <HistorialCotizaciones
          filas={historial}
          lineas={lineasDelHistorial(cotizaciones.datos, solicitudes.datos)}
          nombreCliente={nombreCliente}
          cargando={cargando}
        />
      );
    }
    if (vista === "perdidas") {
      return (
        <DataTable
          columnas={columnasPerdidas}
          datos={perdidas}
          cargando={cargando}
          idDeFila={(s) => s.id}
          busqueda={{ marcador: "Buscar por folio o cliente" }}
          exportar={{ nombreArchivo: "solicitudes-perdidas" }}
          onFilaClick={abrir}
          filaActivaId={inspector?.abierto ? inspector.id : undefined}
          ocultarEnMovil={["partidas"]}
          vacio={
            <EmptyState
              icono={TimerOff}
              titulo="No hay solicitudes perdidas"
              descripcion="Aquí aparecen las que vencen sin cotización."
            />
          }
        />
      );
    }
    return (
      <div className="flex flex-col gap-3">
        <BarraFiltros
          onLimpiar={filtro !== "TODAS" ? () => setFiltro("TODAS") : undefined}
        >
          <PillsFiltro<FiltroSolicitud>
            etiqueta="Estado"
            valor={filtro}
            onChange={setFiltro}
            opciones={[
              { valor: "TODAS", etiqueta: "Todas", conteo: conteo.TODAS },
              { valor: "VENCIDAS", etiqueta: "Vencidas", conteo: conteo.VENCIDAS },
              { valor: "URGENTES", etiqueta: "Urgentes", conteo: conteo.URGENTES },
              { valor: "A_TIEMPO", etiqueta: "A tiempo", conteo: conteo.A_TIEMPO },
            ]}
          />
        </BarraFiltros>
        <DataTable
          columnas={columnas}
          datos={filtradas}
          cargando={cargando}
          idDeFila={(s) => s.id}
          busqueda={{ marcador: "Buscar por folio o cliente" }}
          exportar={{ nombreArchivo: "solicitudes" }}
          onFilaClick={abrir}
          filaActivaId={inspector?.abierto ? inspector.id : undefined}
          filtrosActivos={filtro !== "TODAS"}
          onLimpiarFiltros={() => setFiltro("TODAS")}
          ocultarEnMovil={["fecha", "partidas"]}
          vacio={vacioSolicitudes}
        />
      </div>
    );
  }

  return (
    <>
      <PageHeader
        titulo="Solicitudes de cliente"
        conteo={conteo.TODAS}
        descripcion="Peticiones de cotización que llegan del portal de clientes."
        acciones={
          <>
            <InsigniaDemostracion />
            <SoloConPermiso permiso="ventas.solicitudes.cotizar">
              {botonSimular}
            </SoloConPermiso>
          </>
        }
      />

      <KpiRow>
        <KpiCard
          etiqueta="Abiertas"
          valor={formatNumero(conteo.abiertas)}
          subtexto="sin cotización"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Urgentes"
          valor={formatNumero(conteo.URGENTES)}
          subtexto="vigentes por cotizar"
          tono={conteo.URGENTES > 0 ? "alerta" : "neutro"}
          cargando={cargando}
          onClick={() => {
            setVista("solicitudes");
            setFiltro("URGENTES");
          }}
          activo={vista === "solicitudes" && filtro === "URGENTES"}
        />
        <KpiCard
          etiqueta="Perdidas"
          valor={formatNumero(conteo.VENCIDAS)}
          subtexto="vencieron sin cotizar"
          tono={conteo.VENCIDAS > 0 ? "peligro" : "neutro"}
          cargando={cargando}
          onClick={() => setVista("perdidas")}
          activo={vista === "perdidas"}
        />
        <KpiCard
          etiqueta="Cotizado"
          valor={formatMonedaCompacta(totalesHistorial.venta)}
          subtexto={`ganancia de ${formatMonedaCompacta(totalesHistorial.ganancia)}`}
          cargando={cargando}
          onClick={() => setVista("historial")}
          activo={vista === "historial"}
        />
      </KpiRow>

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <SegmentedControl<Vista>
            etiqueta="Vista"
            valor={vista}
            onChange={setVista}
            opciones={[
              { valor: "solicitudes", etiqueta: "Solicitudes" },
              { valor: "historial", etiqueta: "Historial" },
              { valor: "perdidas", etiqueta: "Perdidas" },
            ]}
          />
          {contenido()}
        </div>
      )}

      <PanelSolicitud
        abierto={inspector?.abierto ?? false}
        onCerrar={() => setInspector((actual) => actual && { ...actual, abierto: false })}
        solicitud={seleccionada}
        estado={seleccionada ? estados.get(seleccionada.id) : undefined}
        cotizacion={
          seleccionada
            ? cotizaciones.datos.find((c) => c.solicitudId === seleccionada.id)
            : undefined
        }
        nombreCliente={
          seleccionada ? nombreCliente.get(seleccionada.clienteId) : undefined
        }
        historial={cotizaciones.datos}
      />
    </>
  );
}
