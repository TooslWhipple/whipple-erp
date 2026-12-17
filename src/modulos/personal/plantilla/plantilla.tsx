"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, Users } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  ListaDesplegable,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  SectionCard,
  SoloConPermiso,
  StatusChip,
  type OpcionSelector,
} from "@/components/shared";
import { RAIZ_CONSULTAS, useConsulta, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatMoneda,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePorSucursal } from "@/nucleo/sesion/use-por-sucursal";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { BotonConMotivo, motivoSinSucursal } from "../comun/piezas";
import { parametrosDePersonal } from "../datos/parametros";
import { repoCursos, repoEmpleados, repoParticipaciones } from "../datos/repositorios";
import { darDeBajaEmpleado, reactivarEmpleado } from "../datos/servicios";
import {
  ETIQUETA_ESTADO_EMPLEADO,
  TONO_ESTADO_EMPLEADO,
  antiguedadEnAnios,
  departamentosDe,
  esUsuarioInterno,
  estadoDeEmpleado,
  gruposPorDepartamento,
  ligadoA,
  resumenDePlantilla,
  zonasDe,
  type EstadoDeEmpleado,
} from "../dominio/plantilla";
import type { Empleado } from "../dominio/tipos";
import { situacionDeEmpleado } from "../dominio/vigencias";
import { DialogoEmpleado } from "./dialogo-empleado";
import { PanelEmpleado } from "./panel-empleado";

const TODOS = "TODOS";
type FiltroEstado = EstadoDeEmpleado | typeof TODOS;

/** Las pestañas: activos, bajas y todos; abre en activos. */
const PESTANAS: readonly { valor: FiltroEstado; etiqueta: string }[] = [
  { valor: "ACTIVO", etiqueta: "Activos" },
  { valor: "BAJA", etiqueta: "Bajas" },
  { valor: TODOS, etiqueta: "Todos" },
];

interface FilaEmpleado {
  empleado: Empleado;
  sucursal: string;
  antiguedad: number;
}

function enEstado(empleado: Empleado, filtro: FiltroEstado): boolean {
  return filtro === TODOS || estadoDeEmpleado(empleado) === filtro;
}

/**
 * Plantilla (paso 8 del sub-plan 16b): cuánta gente hay, cuánto cuesta con
 * cargas sociales y quién es. Las cargas se leen de `parametrosDePersonal()`
 * y no se editan aquí (las edita «Reglas» del tablero). Con «Todas» lista a
 * todos y las escrituras piden elegir sucursal.
 */
export function PantallaPlantilla() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const hoy = hoyReal();
  const empleados = useLista(repoEmpleados);
  const sucursales = useLista(repoSucursales);
  const usuarios = useLista(repoUsuarios);
  const cursos = useLista(repoCursos);
  const participaciones = useLista(repoParticipaciones);
  const ligados = useConsulta([repoEmpleados.coleccion, "todas"], () =>
    repoEmpleados.listarTodas(),
  );
  const parametros = useConsulta(["personal.parametros"], parametrosDePersonal);

  const [estado, setEstado] = useState<FiltroEstado>("ACTIVO");
  const [departamentoElegido, setDepartamento] = usePorSucursal<string | undefined>(
    undefined,
  );
  const [seleccionId, setSeleccionId] = useState<string>();
  const [dialogo, setDialogo] = useState<{ empleado?: Empleado } | null>(null);
  const [cambiando, setCambiando] = useState<Empleado | null>(null);

  const baja = useMutacion({
    ejecutar: darDeBajaEmpleado,
    exito: (e) => `${e.nombre} quedó dado de baja.`,
  });
  const alta = useMutacion({
    ejecutar: reactivarEmpleado,
    exito: (e) => `${e.nombre} está activo de nuevo.`,
  });

  const listas = [
    empleados,
    sucursales,
    usuarios,
    cursos,
    participaciones,
    ligados,
    parametros,
  ];
  const cargando = listas.some((lista) => lista.cargando);
  const error = listas.find((lista) => lista.error)?.error ?? null;
  const listo = !cargando && error === null;

  // El filtro guarda la clave normalizada del departamento: si deja de existir, vuelve a «todos».
  const grupos = gruposPorDepartamento(empleados.datos);
  const departamento = grupos.find((grupo) => grupo.clave === departamentoElegido);
  const deDepartamento = departamento?.filas ?? empleados.datos;
  const visibles = deDepartamento.filter((e) => enEstado(e, estado));
  const nombreSucursal = (id: string) =>
    sucursales.datos.find((s) => s.id === id)?.nombre ?? id;
  const filas: FilaEmpleado[] = visibles.map((empleado) => ({
    empleado,
    sucursal: nombreSucursal(empleado.sucursalId),
    antiguedad: antiguedadEnAnios(empleado.ingreso, hoy),
  }));
  const cargas = parametros.datos?.cargasSociales;
  const resumen =
    cargas === undefined ? undefined : resumenDePlantilla(empleados.datos, cargas, hoy);
  const filtrando = estado !== "ACTIVO" || departamento !== undefined;
  const limpiarFiltros = () => {
    setEstado("ACTIVO");
    setDepartamento(undefined);
  };

  const seleccionado = listo
    ? empleados.datos.find((e) => e.id === seleccionId)
    : undefined;
  const motivoNuevo = motivoSinSucursal(
    sucursalActivaId,
    "el empleado se da de alta en ella.",
  );
  const usuarioLigadoA = (empleado: Empleado | undefined) =>
    usuarios.datos.find((u) => u.id === empleado?.usuarioId);
  const opcionesDeUsuario = (empleado: Empleado | undefined): OpcionSelector[] =>
    usuarios.datos
      .filter(
        (u) =>
          esUsuarioInterno(u) &&
          ligadoA(ligados.datos ?? [], u.id, empleado?.id) === undefined,
      )
      .map((u) => ({ valor: u.id, etiqueta: u.nombre, descripcion: u.cargo }));

  const columnas: ColumnDef<FilaEmpleado>[] = [
    {
      id: "numero",
      header: "Número",
      accessorFn: (f) => f.empleado.numero,
      cell: ({ row }) => (
        <span className="font-mono tabular-nums">{row.original.empleado.numero}</span>
      ),
    },
    {
      id: "nombre",
      header: "Nombre",
      accessorFn: (f) => f.empleado.nombre,
      cell: ({ row }) => (
        <span className="font-medium text-texto">{row.original.empleado.nombre}</span>
      ),
    },
    { id: "puesto", header: "Puesto", accessorFn: (f) => f.empleado.puesto },
    {
      id: "departamento",
      header: "Departamento",
      accessorFn: (f) => f.empleado.departamento,
    },
    { id: "zona", header: "Zona", accessorFn: (f) => f.empleado.zona },
    { id: "sucursal", header: "Sucursal", accessorFn: (f) => f.sucursal },
    {
      id: "sueldo",
      header: "Sueldo mensual",
      accessorFn: (f) => f.empleado.sueldoMensual,
      cell: ({ row }) => <MoneyAmount valor={row.original.empleado.sueldoMensual} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "antiguedad",
      header: "Antigüedad",
      accessorFn: (f) => f.antiguedad,
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatCantidad(row.original.antiguedad, "año", "años")}
        </span>
      ),
      meta: { alinear: "derecha", etiquetaCsv: "Antigüedad en años" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (f) => ETIQUETA_ESTADO_EMPLEADO[estadoDeEmpleado(f.empleado)],
      cell: ({ row }) => {
        const valor = estadoDeEmpleado(row.original.empleado);
        return (
          <StatusChip
            tono={TONO_ESTADO_EMPLEADO[valor]}
            etiqueta={ETIQUETA_ESTADO_EMPLEADO[valor]}
          />
        );
      },
    },
  ];

  const botonNuevo = (
    <SoloConPermiso permiso="personal.plantilla.editar">
      <BotonConMotivo
        id="plantilla-nuevo-motivo"
        motivo={motivoNuevo}
        onClick={() => setDialogo({})}
      >
        <Plus aria-hidden />
        Nuevo empleado
      </BotonConMotivo>
    </SoloConPermiso>
  );

  const confirmarCambio = async () => {
    if (!cambiando) return;
    const mutacion = cambiando.activo ? baja : alta;
    const resultado = await mutacion.ejecutar(cambiando.id);
    if (resultado.ok) setCambiando(null);
  };

  return (
    <>
      <PageHeader
        titulo="Plantilla"
        conteo={listo ? empleados.datos.length : undefined}
        descripcion="Personal por sucursal, zona y departamento, con su costo y cargas sociales."
        acciones={listo ? botonNuevo : undefined}
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : listo && empleados.datos.length === 0 ? (
        <EmptyState
          icono={Users}
          titulo="Sin empleados"
          descripcion="Da de alta al primer empleado para ver la plantilla y su costo."
          accion={botonNuevo}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Plantilla activa"
              valor={formatNumero(resumen?.activos ?? 0)}
              subtexto={
                listo
                  ? formatCantidad(
                      empleados.datos.length - (resumen?.activos ?? 0),
                      "baja",
                      "bajas",
                    )
                  : undefined
              }
              cargando={!listo}
            />
            <KpiCard
              etiqueta="Costo mensual con cargas"
              valor={formatMoneda(resumen?.costoMensual ?? 0)}
              subtexto={
                cargas === undefined
                  ? undefined
                  : `Incluye ${formatPorcentaje(cargas)} de cargas sociales`
              }
              cargando={!listo}
            />
            <KpiCard
              etiqueta="Sueldo promedio"
              valor={formatMoneda(resumen?.sueldoPromedio ?? 0)}
              subtexto="Mensual, sin cargas"
              cargando={!listo}
            />
            <KpiCard
              etiqueta="Antigüedad promedio"
              valor={formatCantidad(resumen?.antiguedadPromedio ?? 0, "año", "años")}
              cargando={!listo}
            />
          </KpiRow>
          <SectionCard sinPadding>
            <div className="px-4">
              <BarraFiltros onLimpiar={filtrando ? limpiarFiltros : undefined}>
                <PillsFiltro<FiltroEstado>
                  etiqueta="Estado"
                  valor={estado}
                  onChange={setEstado}
                  opciones={PESTANAS.map((pestana) => ({
                    ...pestana,
                    conteo: listo
                      ? deDepartamento.filter((e) => enEstado(e, pestana.valor)).length
                      : undefined,
                  }))}
                />
                <div className="w-full py-1.5 sm:w-60">
                  <ListaDesplegable
                    id="plantilla-departamento"
                    etiqueta="Departamento"
                    opciones={[
                      { valor: TODOS, etiqueta: "Todos los departamentos" },
                      ...grupos.map((g) => ({ valor: g.clave, etiqueta: g.nombre })),
                    ]}
                    valor={departamento?.clave ?? TODOS}
                    onChange={(valor) =>
                      setDepartamento(valor === TODOS ? undefined : valor)
                    }
                  />
                </div>
              </BarraFiltros>
            </div>
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={!listo}
              busqueda={{ marcador: "Buscar por número, nombre o puesto" }}
              exportar={{ nombreArchivo: "plantilla" }}
              idDeFila={(f) => f.empleado.id}
              filaActivaId={seleccionId}
              onFilaClick={(f) => setSeleccionId(f.empleado.id)}
              filtrosActivos={filtrando}
              onLimpiarFiltros={limpiarFiltros}
              ocultarEnMovil={["zona", "sucursal", "sueldo", "antiguedad", "estado"]}
            />
          </SectionCard>
        </div>
      )}
      <PanelEmpleado
        empleado={seleccionado}
        situacion={
          seleccionado
            ? situacionDeEmpleado(seleccionado, cursos.datos, participaciones.datos, hoy)
            : []
        }
        cargasSociales={cargas}
        nombreSucursal={seleccionado ? nombreSucursal(seleccionado.sucursalId) : ""}
        nombreUsuario={usuarioLigadoA(seleccionado)?.nombre}
        hoy={hoy}
        sucursalActivaId={sucursalActivaId}
        onCerrar={() => setSeleccionId(undefined)}
        onEditar={(empleado) => setDialogo({ empleado })}
        onCambiarEstado={setCambiando}
      />
      {dialogo ? (
        <DialogoEmpleado
          empleado={dialogo.empleado}
          hoy={hoy}
          departamentos={departamentosDe(empleados.datos)}
          zonas={zonasDe(empleados.datos)}
          usuarios={opcionesDeUsuario(dialogo.empleado)}
          onCerrar={() => setDialogo(null)}
          onGuardado={(guardado) => setSeleccionId(guardado.id)}
        />
      ) : null}
      <DialogoConfirmar
        abierto={cambiando !== null}
        onAbiertoChange={(abierto) => {
          if (!abierto) setCambiando(null);
        }}
        titulo={
          cambiando?.activo
            ? `¿Dar de baja a ${cambiando.nombre}?`
            : `¿Reactivar a ${cambiando?.nombre ?? ""}?`
        }
        descripcion={
          cambiando?.activo
            ? "Deja de contar en la plantilla activa, el costo y la capacitación obligatoria. Su historial se conserva y se puede reactivar."
            : "Vuelve a contar en la plantilla activa, el costo y la capacitación obligatoria."
        }
        textoConfirmar={cambiando?.activo ? "Dar de baja" : "Reactivar"}
        destructivo={cambiando?.activo}
        onConfirmar={confirmarCambio}
      />
    </>
  );
}
