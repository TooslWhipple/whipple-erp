"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { BatteryCharging, Plus } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  PanelDetalle,
  PillsFiltro,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { repoSucursales } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repoCascos } from "../datos/repositorios";
import {
  DIAS_SALDO_VIEJO,
  ETIQUETA_SENTIDO_CASCO,
  ETIQUETA_TIPO_CASCO,
  TIPOS_DE_CASCO,
} from "../dominio/cascos";
import {
  TODOS_LOS_TIPOS,
  filasDeCascos,
  filtrarPorTipo,
  historialDeCliente,
  tarjetasDeCascos,
  type FilaCascos,
  type FiltroTipoCasco,
} from "./agregados";
import { DialogoCascos } from "./dialogo-cascos";

const OPCIONES_TIPO: readonly { valor: FiltroTipoCasco; etiqueta: string }[] = [
  { valor: TODOS_LOS_TIPOS, etiqueta: "Todos" },
  ...TIPOS_DE_CASCO.map((tipo) => ({ valor: tipo, etiqueta: ETIQUETA_TIPO_CASCO[tipo] })),
];

/**
 * Control de cascos (plugin de Car Master, sin captura; decisión 14): el saldo
 * de cascos de batería por devolver de cada cliente y tipo, con su antigüedad
 * por orden de llegada, el historial del cliente y el registro de entregas y
 * devoluciones. Diseño propio, por validar con Allan.
 */
export function PantallaCascos() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const movimientos = useLista(repoCascos);
  const clientes = useLista(repoClientes);
  const sucursales = useLista(repoSucursales);
  const hoy = hoyReal();

  const [tipo, setTipo] = useState<FiltroTipoCasco>(TODOS_LOS_TIPOS);
  const [seleccion, setSeleccion] = useState<
    { sucursalId: string; clienteId: string } | undefined
  >(undefined);
  const [registrando, setRegistrando] = useState(false);

  const nombreCliente = useMemo(
    () => new Map(clientes.datos.map((c) => [c.id, c.nombre])),
    [clientes.datos],
  );
  const nombreSucursal = new Map(sucursales.datos.map((s) => [s.id, s.nombre]));
  const filas = useMemo(
    () => filasDeCascos(movimientos.datos, hoy, nombreCliente),
    [movimientos.datos, hoy, nombreCliente],
  );
  const visibles = filtrarPorTipo(filas, tipo);
  const tarjetas = tarjetasDeCascos(visibles);
  const historial = seleccion
    ? historialDeCliente(
        movimientos.datos.filter((m) => m.sucursalId === seleccion.sucursalId),
        seleccion.clienteId,
      )
    : [];

  const error = movimientos.error ?? clientes.error;
  const cargando = movimientos.cargando || clientes.cargando;

  const columnas: ColumnDef<FilaCascos>[] = [
    { id: "cliente", header: "Cliente", accessorFn: (f) => f.cliente },
    {
      id: "sucursal",
      header: "Sucursal",
      accessorFn: (f) => nombreSucursal.get(f.sucursalId) ?? f.sucursalId,
    },
    {
      id: "tipo",
      header: "Tipo de casco",
      accessorFn: (f) => ETIQUETA_TIPO_CASCO[f.tipo],
    },
    {
      id: "saldo",
      header: "Por devolver",
      accessorFn: (f) => f.saldo,
      cell: ({ getValue }) => (
        <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "antiguedad",
      header: "Antigüedad",
      accessorFn: (f) => f.antiguedad,
      cell: ({ row }) => (
        <StatusChip
          tono={row.original.viejo ? "ambar" : "neutro"}
          etiqueta={`${formatNumero(row.original.antiguedad)} días`}
        />
      ),
      meta: { etiquetaCsv: "Antigüedad en días" },
    },
  ];

  const botonRegistrar = (
    <Button disabled={sucursalActivaId === null} onClick={() => setRegistrando(true)}>
      <Plus /> {sucursalActivaId === null ? "Elige una sucursal" : "Registrar movimiento"}
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Control de cascos"
        conteo={filas.length}
        descripcion="Cascos de batería que cada cliente debe devolver, por tipo y sucursal; lo más viejo se devuelve primero. Diseño propio, por validar con Allan."
        acciones={
          <SoloConPermiso permiso="inventario.cascos.crear">
            {botonRegistrar}
          </SoloConPermiso>
        }
      />

      <KpiRow>
        <KpiCard
          etiqueta="Cascos por devolver"
          valor={formatNumero(tarjetas.porDevolver)}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Clientes con saldo"
          valor={formatNumero(tarjetas.clientesConSaldo)}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Saldo más antiguo"
          valor={
            tarjetas.masAntiguo === null
              ? "—"
              : `${formatNumero(tarjetas.masAntiguo)} días`
          }
          tono={
            tarjetas.masAntiguo !== null && tarjetas.masAntiguo > DIAS_SALDO_VIEJO
              ? "alerta"
              : "neutro"
          }
          subtexto={`en ámbar después de ${DIAS_SALDO_VIEJO} días`}
          cargando={cargando}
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
          <BarraFiltros>
            <PillsFiltro<FiltroTipoCasco>
              etiqueta="Tipo de casco"
              valor={tipo}
              onChange={setTipo}
              opciones={OPCIONES_TIPO}
            />
          </BarraFiltros>
          <DataTable
            columnas={columnas}
            datos={visibles}
            cargando={cargando}
            idDeFila={(f) => f.clave}
            filaActivaId={
              seleccion
                ? filas.find(
                    (f) =>
                      f.clienteId === seleccion.clienteId &&
                      f.sucursalId === seleccion.sucursalId,
                  )?.clave
                : undefined
            }
            onFilaClick={(f) =>
              setSeleccion({ sucursalId: f.sucursalId, clienteId: f.clienteId })
            }
            exportar={{ nombreArchivo: "control-de-cascos" }}
            filtrosActivos={tipo !== TODOS_LOS_TIPOS}
            onLimpiarFiltros={() => setTipo(TODOS_LOS_TIPOS)}
            ocultarEnMovil={["sucursal"]}
            vacio={
              <EmptyState
                icono={BatteryCharging}
                titulo="Nadie debe cascos"
                descripcion="Las entregas de baterías con casco por devolver aparecen aquí."
              />
            }
          />
        </div>
      )}

      {seleccion ? (
        <PanelDetalle
          abierto
          onCerrar={() => setSeleccion(undefined)}
          titulo={nombreCliente.get(seleccion.clienteId) ?? seleccion.clienteId}
          subtitulo={nombreSucursal.get(seleccion.sucursalId)}
          secciones={[
            {
              titulo: "Historial de cascos",
              contenido:
                historial.length === 0 ? (
                  <p className="text-texto-secundario">Sin movimientos.</p>
                ) : (
                  <ul className="divide-y divide-borde">
                    {historial.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center justify-between gap-3 py-2"
                      >
                        <span className="min-w-0">
                          <span className="block text-texto">
                            {ETIQUETA_SENTIDO_CASCO[m.sentido]} ·{" "}
                            {ETIQUETA_TIPO_CASCO[m.tipo]}
                          </span>
                          <span className="text-xs text-texto-secundario">
                            {formatFecha(m.fecha)} · {m.referencia}
                          </span>
                        </span>
                        <span className="text-texto tabular-nums">
                          {m.sentido === "SALIDA" ? "+" : "−"}
                          {formatNumero(m.cantidad)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ),
            },
          ]}
          acciones={
            <SoloConPermiso permiso="inventario.cascos.crear">
              <Button
                disabled={sucursalActivaId !== seleccion.sucursalId}
                onClick={() => setRegistrando(true)}
              >
                <Plus /> Registrar movimiento
              </Button>
            </SoloConPermiso>
          }
        />
      ) : null}
      {sucursalActivaId !== null ? (
        <DialogoCascos
          abierto={registrando}
          onAbiertoChange={setRegistrando}
          sucursalId={sucursalActivaId}
          clientes={clientes.datos}
          movimientos={movimientos.datos.filter((m) => m.sucursalId === sucursalActivaId)}
          hoy={hoy}
          clienteInicial={
            seleccion?.sucursalId === sucursalActivaId ? seleccion.clienteId : undefined
          }
        />
      ) : null}
    </>
  );
}
