"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, Power, PowerOff, UserCog, UserPlus } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  DialogoConfirmar,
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
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";
import { repoRoles, repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import type { Usuario } from "@/nucleo/sesion/tipos";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  filtrarUsuarios,
  puedeActivarse,
  puedeDesactivarse,
  type ContextoUsuarios,
  type EstadoUsuario,
} from "./agregados";
import { DialogoUsuario } from "./dialogo-usuario";

type FiltroEstado = "todos" | EstadoUsuario;
const TODOS_LOS_ROLES = "todos";

interface FilaUsuario {
  usuario: Usuario;
  rol: string;
  sucursal: string;
}

/** Pantalla de Usuarios: lista, indicadores, filtros, alta, edición y activación. */
export function PantallaUsuarios() {
  const usuarios = useLista(repoUsuarios);
  const clienteConsultas = useQueryClient();
  const roles = useLista(repoRoles);
  const sucursales = useLista(repoSucursales);
  const { usuario: usuarioSesion } = useSesion();
  const puedeCrear = usePermiso("administracion.usuarios.crear");
  const puedeEditar = usePermiso("administracion.usuarios.editar");
  const puedeActivar = usePermiso("administracion.usuarios.eliminar");

  const [estado, setEstado] = useState<FiltroEstado>("todos");
  const [rolId, setRolId] = useState(TODOS_LOS_ROLES);
  const [dialogo, setDialogo] = useState<{ usuario?: Usuario } | null>(null);
  const [porCambiar, setPorCambiar] = useState<Usuario | null>(null);

  const contexto: ContextoUsuarios = {
    usuarios: usuarios.datos,
    roles: roles.datos,
    usuarioSesionId: usuarioSesion?.id,
  };

  const cambiarEstado = useMutacion({
    ejecutar: async (objetivo: Usuario) => {
      const [actuales, sucursalesActuales] = await Promise.all([
        repoUsuarios.listarTodas(),
        repoSucursales.listarTodas(),
      ]);
      const fresco = actuales.find((u) => u.id === objetivo.id) ?? objetivo;
      const veredicto = fresco.activo
        ? puedeDesactivarse(fresco, {
            usuarios: actuales,
            roles: contexto.roles,
            usuarioSesionId: contexto.usuarioSesionId,
          })
        : puedeActivarse(fresco, sucursalesActuales);
      if (!veredicto.permitido) {
        throw new ErrorDeNegocio(veredicto.motivo);
      }
      return repoUsuarios.actualizar(fresco.id, { activo: !fresco.activo });
    },
    exito: (salida) => (salida.activo ? "Usuario activado." : "Usuario desactivado."),
  });

  const nombreRol = useMemo(
    () => new Map(roles.datos.map((rol) => [rol.id, rol.nombre])),
    [roles.datos],
  );
  const nombreSucursal = useMemo(
    () => new Map(sucursales.datos.map((s) => [s.id, s.nombre])),
    [sucursales.datos],
  );

  const filtrados = useMemo(
    () =>
      filtrarUsuarios(usuarios.datos, {
        rolId: rolId === TODOS_LOS_ROLES ? undefined : rolId,
        estado: estado === "todos" ? undefined : estado,
      }),
    [usuarios.datos, rolId, estado],
  );
  const filas: FilaUsuario[] = filtrados.map((usuario) => ({
    usuario,
    rol: nombreRol.get(usuario.rolId) ?? "Sin rol",
    sucursal: nombreSucursal.get(usuario.sucursalId) ?? "Sin sucursal",
  }));

  const activos = usuarios.datos.filter((u) => u.activo).length;
  const inactivos = usuarios.datos.length - activos;
  const vendedores = usuarios.datos.filter((u) => u.esVendedor && u.activo).length;
  const hayFiltros = estado !== "todos" || rolId !== TODOS_LOS_ROLES;

  function limpiarFiltros() {
    setEstado("todos");
    setRolId(TODOS_LOS_ROLES);
  }

  const columnas: ColumnDef<FilaUsuario>[] = [
    {
      id: "nombre",
      header: "Nombre",
      accessorFn: (fila) => fila.usuario.nombre,
      cell: ({ row }) => (
        <span className="font-medium text-texto">{row.original.usuario.nombre}</span>
      ),
    },
    {
      id: "correo",
      header: "Correo",
      accessorFn: (fila) => fila.usuario.correo,
    },
    {
      id: "cargo",
      header: "Cargo",
      accessorFn: (fila) => fila.usuario.cargo,
    },
    { id: "rol", header: "Rol", accessorFn: (fila) => fila.rol },
    { id: "sucursal", header: "Sucursal", accessorFn: (fila) => fila.sucursal },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (fila) => (fila.usuario.activo ? "Activo" : "Inactivo"),
      cell: ({ row }) => (
        <StatusChip
          tono={row.original.usuario.activo ? "verde" : "neutro"}
          etiqueta={row.original.usuario.activo ? "Activo" : "Inactivo"}
        />
      ),
    },
    {
      id: "acciones",
      header: () => <span className="sr-only">Acciones</span>,
      enableSorting: false,
      cell: ({ row }) => {
        const objetivo = row.original.usuario;
        return (
          <div className="flex justify-end gap-1">
            {puedeEditar ? (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Editar a ${objetivo.nombre}`}
                onClick={() => setDialogo({ usuario: objetivo })}
              >
                <Pencil aria-hidden />
              </Button>
            ) : null}
            {puedeActivar ? (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`${objetivo.activo ? "Desactivar" : "Activar"} a ${objetivo.nombre}`}
                onClick={() => setPorCambiar(objetivo)}
              >
                {objetivo.activo ? <PowerOff aria-hidden /> : <Power aria-hidden />}
              </Button>
            ) : null}
          </div>
        );
      },
    },
  ];

  const error = usuarios.error ?? roles.error ?? sucursales.error;
  const cargando = usuarios.cargando || roles.cargando || sucursales.cargando;

  return (
    <>
      <PageHeader
        titulo="Usuarios"
        conteo={usuarios.datos.length}
        descripcion="Quién entra al ERP, con qué rol y en qué sucursal."
        acciones={
          <SoloConPermiso permiso="administracion.usuarios.crear">
            <Button onClick={() => setDialogo({})}>
              <UserPlus aria-hidden />
              Nuevo usuario
            </Button>
          </SoloConPermiso>
        }
      />

      <KpiRow>
        <KpiCard etiqueta="Activos" valor={formatNumero(activos)} cargando={cargando} />
        <KpiCard
          etiqueta="Inactivos"
          valor={formatNumero(inactivos)}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Vendedores"
          valor={formatNumero(vendedores)}
          subtexto="activos"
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
                { valor: "todos", etiqueta: "Todos", conteo: usuarios.datos.length },
                { valor: "activos", etiqueta: "Activos", conteo: activos },
                { valor: "inactivos", etiqueta: "Inactivos", conteo: inactivos },
              ]}
            />
            <Select
              items={{
                [TODOS_LOS_ROLES]: "Todos los roles",
                ...Object.fromEntries(roles.datos.map((rol) => [rol.id, rol.nombre])),
              }}
              value={rolId}
              onValueChange={(valor) => setRolId(valor ?? TODOS_LOS_ROLES)}
            >
              <SelectTrigger size="sm" aria-label="Filtrar por rol" className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS_LOS_ROLES}>Todos los roles</SelectItem>
                {roles.datos.map((rol) => (
                  <SelectItem key={rol.id} value={rol.id}>
                    {rol.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </BarraFiltros>
          <DataTable
            columnas={columnas}
            datos={filas}
            cargando={cargando}
            idDeFila={(fila) => fila.usuario.id}
            busqueda={{ marcador: "Buscar usuario" }}
            exportar={{ nombreArchivo: "usuarios" }}
            filtrosActivos={hayFiltros}
            onLimpiarFiltros={limpiarFiltros}
            ocultarEnMovil={["correo", "cargo", "sucursal"]}
            vacio={
              <EmptyState
                icono={UserCog}
                titulo="Todavía no hay usuarios"
                descripcion="Crea el primero para que pueda entrar al ERP."
                accion={
                  puedeCrear ? (
                    <Button onClick={() => setDialogo({})}>
                      <UserPlus aria-hidden />
                      Nuevo usuario
                    </Button>
                  ) : undefined
                }
              />
            }
          />
        </div>
      )}

      <DialogoUsuario
        abierto={dialogo !== null}
        onAbiertoChange={(abrir) => !abrir && setDialogo(null)}
        usuario={dialogo?.usuario}
        roles={roles.datos}
        sucursales={sucursales.datos}
        contexto={contexto}
      />

      <DialogoConfirmar
        abierto={porCambiar !== null}
        onAbiertoChange={(abrir) => !abrir && setPorCambiar(null)}
        destructivo={porCambiar?.activo}
        titulo={
          porCambiar?.activo
            ? `¿Desactivar a ${porCambiar.nombre}?`
            : `¿Activar a ${porCambiar?.nombre ?? ""}?`
        }
        descripcion={
          porCambiar?.activo
            ? "Ya no aparecerá en la pantalla de entrada. Su historial se conserva y puedes activarlo después."
            : "Volverá a aparecer en la pantalla de entrada."
        }
        textoConfirmar={porCambiar?.activo ? "Desactivar usuario" : "Activar usuario"}
        onConfirmar={async () => {
          if (!porCambiar) return;
          const resultado = await cambiarEstado.ejecutar(porCambiar);
          if (resultado.ok) {
            setPorCambiar(null);
          }
        }}
      />
    </>
  );
}
