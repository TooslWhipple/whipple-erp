"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ScrollText } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  PageHeader,
  StatusChip,
  type TonoChip,
} from "@/components/shared";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  repoBitacora,
  type AccionBitacora,
  type EventoBitacora,
} from "@/nucleo/auditoria/bitacora";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatMomento, haceCuanto } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";
import { MODULOS } from "@/modulos/registro";

import { MODULO_SISTEMA, filtrarEventos, moduloDeColeccion } from "./agregados";

const TODOS = "todos";

const ETIQUETA_ACCION: Record<AccionBitacora, string> = {
  CREAR: "Creación",
  EDITAR: "Edición",
  ELIMINAR: "Eliminación",
  PAGO: "Pago",
  ESTADO: "Cambio de estado",
  CONFIGURACION: "Configuración",
};

const TONO_ACCION: Record<AccionBitacora, TonoChip> = {
  CREAR: "verde",
  EDITAR: "azul",
  ELIMINAR: "rojo",
  PAGO: "morado",
  ESTADO: "ambar",
  CONFIGURACION: "neutro",
};

const ACCIONES = Object.keys(ETIQUETA_ACCION) as AccionBitacora[];

const ETIQUETA_MODULO: Record<string, string> = {
  ...Object.fromEntries(MODULOS.map((modulo) => [modulo.id, modulo.nombre])),
  [MODULO_SISTEMA]: "Sistema",
};

function esAccion(valor: string): valor is AccionBitacora {
  return (ACCIONES as string[]).includes(valor);
}

/** Pantalla de Bitácora: quién hizo qué, sobre qué registro y cuándo. Solo lectura. */
export function PantallaBitacora() {
  const eventos = useLista(repoBitacora);
  const clienteConsultas = useQueryClient();
  const usuarios = useLista(repoUsuarios);
  const { sucursalActivaId } = useSesion();

  const [usuarioId, setUsuarioId] = useState(TODOS);
  const [accion, setAccion] = useState(TODOS);
  const [modulo, setModulo] = useState(TODOS);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");

  const nombreUsuario = useMemo(
    () => new Map(usuarios.datos.map((usuario) => [usuario.id, usuario.nombre])),
    [usuarios.datos],
  );

  const filtrados = useMemo(
    () =>
      filtrarEventos(eventos.datos, {
        usuarioId: usuarioId === TODOS ? undefined : usuarioId,
        accion: esAccion(accion) ? accion : undefined,
        modulo: modulo === TODOS ? undefined : modulo,
        desde: desde || undefined,
        hasta: hasta || undefined,
        sucursalActivaId,
      }),
    [eventos.datos, usuarioId, accion, modulo, desde, hasta, sucursalActivaId],
  );

  const hayFiltros =
    usuarioId !== TODOS ||
    accion !== TODOS ||
    modulo !== TODOS ||
    desde !== "" ||
    hasta !== "";

  function limpiarFiltros() {
    setUsuarioId(TODOS);
    setAccion(TODOS);
    setModulo(TODOS);
    setDesde("");
    setHasta("");
  }

  const columnas: ColumnDef<EventoBitacora>[] = [
    {
      id: "fecha",
      header: "Fecha y hora",
      accessorFn: (evento) => evento.creadoEn,
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          {formatMomento(row.original.creadoEn)}
          <span className="ml-2 text-xs text-texto-terciario">
            {haceCuanto(row.original.creadoEn)}
          </span>
        </span>
      ),
      meta: {
        etiquetaCsv: "Fecha y hora",
        valorCsv: (evento) => formatMomento(evento.creadoEn),
      },
    },
    {
      id: "usuario",
      header: "Usuario",
      accessorFn: (evento) => nombreUsuario.get(evento.usuarioId) ?? "Usuario eliminado",
    },
    {
      id: "accion",
      header: "Acción",
      accessorFn: (evento) => ETIQUETA_ACCION[evento.accion],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ACCION[row.original.accion]}
          etiqueta={ETIQUETA_ACCION[row.original.accion]}
        />
      ),
    },
    {
      id: "modulo",
      header: "Módulo",
      accessorFn: (evento) =>
        ETIQUETA_MODULO[moduloDeColeccion(evento.coleccion, MODULOS) ?? MODULO_SISTEMA],
    },
    {
      id: "registro",
      header: "Registro",
      accessorFn: (evento) => evento.etiqueta,
      cell: ({ row }) => (
        <span>
          {row.original.etiqueta}
          {row.original.entidadId ? (
            <span className="ml-2 font-mono text-xs text-texto-terciario">
              {row.original.entidadId}
            </span>
          ) : null}
        </span>
      ),
      meta: {
        etiquetaCsv: "Registro",
        valorCsv: (evento) =>
          evento.entidadId ? `${evento.etiqueta} ${evento.entidadId}` : evento.etiqueta,
      },
    },
    {
      id: "descripcion",
      header: "Descripción",
      accessorFn: (evento) => evento.descripcion,
      meta: { textoLargo: true },
    },
  ];

  const error = eventos.error ?? usuarios.error;

  return (
    <>
      <PageHeader
        titulo="Bitácora"
        conteo={filtrados.length}
        descripcion="Quién hizo qué, sobre qué registro y cuándo. Solo lectura."
      />

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <BarraFiltros onLimpiar={hayFiltros ? limpiarFiltros : undefined}>
            <div className="flex flex-wrap items-center gap-2 py-1.5">
              <Select
                items={{
                  [TODOS]: "Todos los usuarios",
                  ...Object.fromEntries(usuarios.datos.map((u) => [u.id, u.nombre])),
                }}
                value={usuarioId}
                onValueChange={(valor) => setUsuarioId(valor ?? TODOS)}
              >
                <SelectTrigger
                  size="sm"
                  aria-label="Filtrar por usuario"
                  className="w-48"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todos los usuarios</SelectItem>
                  {usuarios.datos.map((usuario) => (
                    <SelectItem key={usuario.id} value={usuario.id}>
                      {usuario.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                items={{ [TODOS]: "Todas las acciones", ...ETIQUETA_ACCION }}
                value={accion}
                onValueChange={(valor) => setAccion(valor ?? TODOS)}
              >
                <SelectTrigger size="sm" aria-label="Filtrar por acción" className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todas las acciones</SelectItem>
                  {ACCIONES.map((valor) => (
                    <SelectItem key={valor} value={valor}>
                      {ETIQUETA_ACCION[valor]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                items={{ [TODOS]: "Todos los módulos", ...ETIQUETA_MODULO }}
                value={modulo}
                onValueChange={(valor) => setModulo(valor ?? TODOS)}
              >
                <SelectTrigger size="sm" aria-label="Filtrar por módulo" className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todos los módulos</SelectItem>
                  {Object.entries(ETIQUETA_MODULO).map(([valor, etiqueta]) => (
                    <SelectItem key={valor} value={valor}>
                      {etiqueta}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="date"
                aria-label="Desde"
                value={desde}
                max={hasta || undefined}
                onChange={(evento) => setDesde(evento.target.value)}
                className="w-40"
              />
              <Input
                type="date"
                aria-label="Hasta"
                value={hasta}
                min={desde || undefined}
                onChange={(evento) => setHasta(evento.target.value)}
                className="w-40"
              />
            </div>
          </BarraFiltros>
          <DataTable
            columnas={columnas}
            datos={filtrados}
            cargando={eventos.cargando || usuarios.cargando}
            idDeFila={(evento) => evento.id}
            busqueda={{ marcador: "Buscar en la bitácora" }}
            exportar={{ nombreArchivo: "bitacora" }}
            filtrosActivos={hayFiltros}
            onLimpiarFiltros={limpiarFiltros}
            vacio={
              <EmptyState
                icono={ScrollText}
                titulo="Todavía no hay eventos"
                descripcion="Cada alta, cambio o baja que se haga en el ERP quedará registrada aquí."
              />
            }
          />
        </div>
      )}
    </>
  );
}
