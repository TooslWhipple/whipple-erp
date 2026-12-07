"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { UserPlus, Users } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  PillsFiltro,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatNumero } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { repoClientes } from "../datos/repositorios";
import { ETIQUETA_TIPO_PERSONA } from "../dominio/reglas";
import type { Cliente } from "../dominio/tipos";
import {
  conteoPorEstado,
  filtrarClientes,
  kpisClientes,
  type FiltroEstado,
} from "./agregados";
import { DialogoCliente } from "./dialogo-cliente";
import { PanelCliente } from "./panel-cliente";

const CUALQUIER_VENDEDOR = "todos";

/** Pantalla de Clientes: indicadores, filtros, tabla, inspector y alta. */
export function PantallaClientes() {
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const clienteConsultas = useQueryClient();
  const puedeCrear = usePermiso("catalogos.clientes.crear");

  const [estado, setEstado] = useState<FiltroEstado>("todos");
  const [vendedorId, setVendedorId] = useState(CUALQUIER_VENDEDOR);
  const [creando, setCreando] = useState(false);
  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    null,
  );

  const nombreUsuario = useMemo(
    () => new Map(usuarios.datos.map((usuario) => [usuario.id, usuario.nombre])),
    [usuarios.datos],
  );
  const vendedores = useMemo(
    () => usuarios.datos.filter((usuario) => usuario.esVendedor),
    [usuarios.datos],
  );

  const filtrados = useMemo(
    () =>
      filtrarClientes(clientes.datos, {
        estado,
        vendedorId: vendedorId === CUALQUIER_VENDEDOR ? undefined : vendedorId,
      }),
    [clientes.datos, estado, vendedorId],
  );
  const conteo = conteoPorEstado(clientes.datos);
  const kpis = kpisClientes(clientes.datos, hoy());
  const hayFiltros = estado !== "todos" || vendedorId !== CUALQUIER_VENDEDOR;
  const seleccionado = inspector
    ? clientes.datos.find((cliente) => cliente.id === inspector.id)
    : undefined;

  function limpiarFiltros() {
    setEstado("todos");
    setVendedorId(CUALQUIER_VENDEDOR);
  }

  const columnas: ColumnDef<Cliente>[] = [
    {
      id: "nombre",
      header: "Cliente",
      // El RFC va en el valor para que la búsqueda también lo encuentre.
      accessorFn: (cliente) => `${cliente.nombre} ${cliente.rfc}`,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-medium text-texto">{row.original.nombre}</span>
          <span className="shrink-0 font-mono text-xs text-texto-secundario">
            {row.original.rfc}
          </span>
        </div>
      ),
      meta: { etiquetaCsv: "Cliente", valorCsv: (cliente) => cliente.nombre },
    },
    {
      id: "tipoPersona",
      header: "Persona",
      accessorFn: (cliente) => ETIQUETA_TIPO_PERSONA[cliente.tipoPersona],
    },
    {
      id: "contacto",
      header: "Contacto",
      accessorFn: (cliente) => cliente.contacto ?? "",
      cell: ({ row }) => (
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate">{row.original.contacto ?? "—"}</span>
          {row.original.telefono ? (
            <span className="shrink-0 text-xs text-texto-secundario tabular-nums">
              {row.original.telefono}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      id: "diasCredito",
      header: "Crédito",
      accessorFn: (cliente) => cliente.diasCredito,
      cell: ({ row }) =>
        row.original.diasCredito === 0 ? "Contado" : `${row.original.diasCredito} días`,
      meta: { alinear: "derecha", etiquetaCsv: "Días de crédito" },
    },
    {
      id: "vendedor",
      header: "Vendedor",
      accessorFn: (cliente) =>
        cliente.vendedorId ? (nombreUsuario.get(cliente.vendedorId) ?? "") : "",
      cell: ({ getValue }) => getValue<string>() || "—",
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (cliente) => (cliente.activo ? "Activo" : "Inactivo"),
      cell: ({ row }) => (
        <StatusChip
          tono={row.original.activo ? "verde" : "neutro"}
          etiqueta={row.original.activo ? "Activo" : "Inactivo"}
        />
      ),
    },
  ];

  const error = clientes.error ?? usuarios.error;
  const cargando = clientes.cargando || usuarios.cargando;

  return (
    <>
      <PageHeader
        titulo="Clientes"
        conteo={clientes.datos.length}
        descripcion="A quién le vendes y le cobras, con sus condiciones de crédito."
        acciones={
          <SoloConPermiso permiso="catalogos.clientes.crear">
            <Button onClick={() => setCreando(true)}>
              <UserPlus aria-hidden />
              Nuevo cliente
            </Button>
          </SoloConPermiso>
        }
      />

      <KpiRow>
        <KpiCard
          etiqueta="Activos"
          valor={formatNumero(kpis.activos)}
          subtexto={`de ${formatNumero(clientes.datos.length)} registrados`}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Con crédito"
          valor={formatNumero(kpis.conCredito)}
          subtexto={`${formatNumero(kpis.activos - kpis.conCredito)} de contado`}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Altas del mes"
          valor={formatNumero(kpis.altasDelMes)}
          subtexto="clientes nuevos"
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
          <BarraFiltros onLimpiar={hayFiltros ? limpiarFiltros : undefined}>
            <PillsFiltro<FiltroEstado>
              etiqueta="Estado"
              valor={estado}
              onChange={setEstado}
              opciones={[
                { valor: "todos", etiqueta: "Todos", conteo: conteo.todos },
                { valor: "activos", etiqueta: "Activos", conteo: conteo.activos },
                { valor: "inactivos", etiqueta: "Inactivos", conteo: conteo.inactivos },
              ]}
            />
            <Select
              items={{
                [CUALQUIER_VENDEDOR]: "Todos los vendedores",
                ...Object.fromEntries(
                  vendedores.map((usuario) => [usuario.id, usuario.nombre]),
                ),
              }}
              value={vendedorId}
              onValueChange={(valor) => setVendedorId(valor ?? CUALQUIER_VENDEDOR)}
            >
              <SelectTrigger size="sm" aria-label="Filtrar por vendedor" className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={CUALQUIER_VENDEDOR}>Todos los vendedores</SelectItem>
                {vendedores.map((usuario) => (
                  <SelectItem key={usuario.id} value={usuario.id}>
                    {usuario.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </BarraFiltros>
          <DataTable
            columnas={columnas}
            datos={filtrados}
            cargando={cargando}
            idDeFila={(cliente) => cliente.id}
            busqueda={{ marcador: "Buscar por nombre, RFC o contacto" }}
            exportar={{ nombreArchivo: "clientes" }}
            onFilaClick={(cliente) => setInspector({ id: cliente.id, abierto: true })}
            filaActivaId={inspector?.abierto ? inspector.id : undefined}
            filtrosActivos={hayFiltros}
            onLimpiarFiltros={limpiarFiltros}
            ocultarEnMovil={["tipoPersona", "contacto", "vendedor"]}
            vacio={
              <EmptyState
                icono={Users}
                titulo="Todavía no hay clientes"
                descripcion="Registra el primero para poder cotizarle, facturarle y cobrarle."
                accion={
                  puedeCrear ? (
                    <Button onClick={() => setCreando(true)}>
                      <UserPlus aria-hidden />
                      Nuevo cliente
                    </Button>
                  ) : undefined
                }
              />
            }
          />
        </div>
      )}

      <PanelCliente
        abierto={inspector?.abierto ?? false}
        onCerrar={() => setInspector((actual) => actual && { ...actual, abierto: false })}
        cliente={seleccionado}
        clientes={clientes.datos}
        vendedores={vendedores}
        nombreVendedor={
          seleccionado?.vendedorId
            ? nombreUsuario.get(seleccionado.vendedorId)
            : undefined
        }
      />

      <DialogoCliente
        abierto={creando}
        onAbiertoChange={setCreando}
        clientes={clientes.datos}
        vendedores={vendedores}
      />
    </>
  );
}
