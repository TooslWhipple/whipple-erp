"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Building, Building2, Pencil, Plus, Power, PowerOff } from "lucide-react";

import {
  DataTable,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  PageHeader,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";
import { repoEmpresas, repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import type { Empresa, Sucursal } from "@/nucleo/sesion/tipos";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  mensajeDeMotivos,
  puedeActivarseSucursal,
  puedeDesactivarseEmpresa,
  puedeDesactivarseSucursal,
} from "./agregados";
import { DialogoEmpresa } from "./dialogo-empresa";
import { DialogoSucursal } from "./dialogo-sucursal";

interface FilaSucursal {
  sucursal: Sucursal;
  empresa: string;
  usuarios: number;
}

function ChipEstado({ activa }: { activa: boolean }) {
  return (
    <StatusChip
      tono={activa ? "verde" : "neutro"}
      etiqueta={activa ? "Activa" : "Inactiva"}
    />
  );
}

/** Pantalla de Empresas y sucursales: dos secciones; nada se borra, se desactiva. */
export function PantallaEmpresas() {
  const empresas = useLista(repoEmpresas);
  const clienteConsultas = useQueryClient();
  const sucursales = useLista(repoSucursales);
  const usuarios = useLista(repoUsuarios);
  const { sucursalActivaId } = useSesion();
  const puedeEditar = usePermiso("administracion.empresas.editar");
  const puedeCrear = usePermiso("administracion.empresas.crear");

  const [dialogoEmpresa, setDialogoEmpresa] = useState<{ empresa?: Empresa } | null>(
    null,
  );
  const [dialogoSucursal, setDialogoSucursal] = useState<{
    sucursal?: Sucursal;
  } | null>(null);
  const [empresaPorCambiar, setEmpresaPorCambiar] = useState<Empresa | null>(null);
  const [sucursalPorCambiar, setSucursalPorCambiar] = useState<Sucursal | null>(null);

  const cambiarEmpresa = useMutacion({
    ejecutar: async (objetivo: Empresa) => {
      const fresca = (await repoEmpresas.listarTodas()).find((e) => e.id === objetivo.id);
      const actual = fresca ?? objetivo;
      if (actual.activa) {
        const veredicto = puedeDesactivarseEmpresa(
          actual,
          await repoSucursales.listarTodas(),
        );
        if (!veredicto.permitido) {
          throw new ErrorDeNegocio(mensajeDeMotivos(veredicto.motivos));
        }
      }
      return repoEmpresas.actualizar(actual.id, { activa: !actual.activa });
    },
    exito: (salida) => (salida.activa ? "Empresa activada." : "Empresa desactivada."),
  });

  const cambiarSucursal = useMutacion({
    ejecutar: async (objetivo: Sucursal) => {
      const fresca = (await repoSucursales.listarTodas()).find(
        (s) => s.id === objetivo.id,
      );
      const actual = fresca ?? objetivo;
      const veredicto = actual.activa
        ? puedeDesactivarseSucursal(actual, {
            usuarios: await repoUsuarios.listarTodas(),
            sucursalActivaId,
          })
        : puedeActivarseSucursal(actual, await repoEmpresas.listarTodas());
      if (!veredicto.permitido) {
        throw new ErrorDeNegocio(mensajeDeMotivos(veredicto.motivos));
      }
      return repoSucursales.actualizar(actual.id, { activa: !actual.activa });
    },
    exito: (salida) => (salida.activa ? "Sucursal activada." : "Sucursal desactivada."),
  });

  const filasSucursal = useMemo<FilaSucursal[]>(() => {
    const nombreEmpresa = new Map(empresas.datos.map((e) => [e.id, e.razonSocial]));
    return sucursales.datos.map((sucursal) => ({
      sucursal,
      empresa: nombreEmpresa.get(sucursal.empresaId) ?? "Sin empresa",
      usuarios: usuarios.datos.filter((u) => u.sucursalId === sucursal.id).length,
    }));
  }, [empresas.datos, sucursales.datos, usuarios.datos]);

  const columnasEmpresa: ColumnDef<Empresa>[] = [
    {
      id: "razonSocial",
      header: "Razón social",
      accessorFn: (empresa) => empresa.razonSocial,
      cell: ({ row }) => (
        <span className="font-medium text-texto">{row.original.razonSocial}</span>
      ),
    },
    {
      id: "rfc",
      header: "RFC",
      accessorFn: (empresa) => empresa.rfc,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.rfc}</span>,
    },
    {
      id: "regimen",
      header: "Régimen fiscal",
      accessorFn: (empresa) => empresa.regimenFiscal,
    },
    {
      id: "codigoPostal",
      header: "Código postal",
      accessorFn: (empresa) => empresa.codigoPostal,
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (empresa) => (empresa.activa ? "Activa" : "Inactiva"),
      cell: ({ row }) => <ChipEstado activa={row.original.activa} />,
    },
    {
      id: "acciones",
      header: () => <span className="sr-only">Acciones</span>,
      enableSorting: false,
      cell: ({ row }) =>
        puedeEditar ? (
          <div className="flex justify-end gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Editar ${row.original.razonSocial}`}
              onClick={() => setDialogoEmpresa({ empresa: row.original })}
            >
              <Pencil aria-hidden />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${row.original.activa ? "Desactivar" : "Activar"} ${row.original.razonSocial}`}
              onClick={() => setEmpresaPorCambiar(row.original)}
            >
              {row.original.activa ? <PowerOff aria-hidden /> : <Power aria-hidden />}
            </Button>
          </div>
        ) : null,
    },
  ];

  const columnasSucursal: ColumnDef<FilaSucursal>[] = [
    {
      id: "codigo",
      header: "Código",
      accessorFn: (fila) => fila.sucursal.codigo,
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.sucursal.codigo}</span>
      ),
    },
    {
      id: "nombre",
      header: "Nombre",
      accessorFn: (fila) => fila.sucursal.nombre,
      cell: ({ row }) => (
        <span className="font-medium text-texto">{row.original.sucursal.nombre}</span>
      ),
    },
    { id: "ciudad", header: "Ciudad", accessorFn: (fila) => fila.sucursal.ciudad },
    { id: "empresa", header: "Empresa", accessorFn: (fila) => fila.empresa },
    {
      id: "usuarios",
      header: "Usuarios",
      accessorFn: (fila) => fila.usuarios,
      cell: ({ row }) => formatNumero(row.original.usuarios),
      meta: { alinear: "derecha" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (fila) => (fila.sucursal.activa ? "Activa" : "Inactiva"),
      cell: ({ row }) => <ChipEstado activa={row.original.sucursal.activa} />,
    },
    {
      id: "acciones",
      header: () => <span className="sr-only">Acciones</span>,
      enableSorting: false,
      cell: ({ row }) =>
        puedeEditar ? (
          <div className="flex justify-end gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Editar ${row.original.sucursal.nombre}`}
              onClick={() => setDialogoSucursal({ sucursal: row.original.sucursal })}
            >
              <Pencil aria-hidden />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${row.original.sucursal.activa ? "Desactivar" : "Activar"} ${row.original.sucursal.nombre}`}
              onClick={() => setSucursalPorCambiar(row.original.sucursal)}
            >
              {row.original.sucursal.activa ? (
                <PowerOff aria-hidden />
              ) : (
                <Power aria-hidden />
              )}
            </Button>
          </div>
        ) : null,
    },
  ];

  const error = empresas.error ?? sucursales.error ?? usuarios.error;
  const cargando = empresas.cargando || sucursales.cargando || usuarios.cargando;

  return (
    <>
      <PageHeader
        titulo="Empresas y sucursales"
        descripcion="Las razones sociales y los lugares donde opera el ERP. Nada se borra: se desactiva."
        acciones={
          <SoloConPermiso permiso="administracion.empresas.crear">
            <Button onClick={() => setDialogoSucursal({})}>
              <Plus aria-hidden />
              Nueva sucursal
            </Button>
          </SoloConPermiso>
        }
      />

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <section className="flex flex-col gap-3" aria-labelledby="titulo-empresas">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="titulo-empresas"
                className="text-base font-semibold tracking-[-0.01em] text-texto"
              >
                Empresas
              </h2>
              <SoloConPermiso permiso="administracion.empresas.crear">
                <Button variant="outline" onClick={() => setDialogoEmpresa({})}>
                  <Building aria-hidden />
                  Nueva empresa
                </Button>
              </SoloConPermiso>
            </div>
            <DataTable
              columnas={columnasEmpresa}
              datos={empresas.datos}
              cargando={cargando}
              idDeFila={(empresa) => empresa.id}
              vacio={
                <EmptyState
                  icono={Building}
                  titulo="Todavía no hay empresas"
                  descripcion="Crea la primera para poder dar de alta sucursales."
                  accion={
                    puedeCrear ? (
                      <Button variant="outline" onClick={() => setDialogoEmpresa({})}>
                        <Building aria-hidden />
                        Nueva empresa
                      </Button>
                    ) : undefined
                  }
                />
              }
            />
          </section>

          <section className="flex flex-col gap-3" aria-labelledby="titulo-sucursales">
            <h2
              id="titulo-sucursales"
              className="text-base font-semibold tracking-[-0.01em] text-texto"
            >
              Sucursales
            </h2>
            <DataTable
              columnas={columnasSucursal}
              datos={filasSucursal}
              cargando={cargando}
              idDeFila={(fila) => fila.sucursal.id}
              busqueda={{ marcador: "Buscar sucursal" }}
              vacio={
                <EmptyState
                  icono={Building2}
                  titulo="Todavía no hay sucursales"
                  descripcion="Crea la primera para que los usuarios tengan dónde operar."
                  accion={
                    puedeCrear ? (
                      <Button variant="outline" onClick={() => setDialogoSucursal({})}>
                        <Plus aria-hidden />
                        Nueva sucursal
                      </Button>
                    ) : undefined
                  }
                />
              }
            />
          </section>
        </>
      )}

      <DialogoEmpresa
        abierto={dialogoEmpresa !== null}
        onAbiertoChange={(abrir) => !abrir && setDialogoEmpresa(null)}
        empresa={dialogoEmpresa?.empresa}
        empresas={empresas.datos}
      />
      <DialogoSucursal
        abierto={dialogoSucursal !== null}
        onAbiertoChange={(abrir) => !abrir && setDialogoSucursal(null)}
        sucursal={dialogoSucursal?.sucursal}
        empresas={empresas.datos}
        sucursales={sucursales.datos}
      />

      <DialogoConfirmar
        abierto={empresaPorCambiar !== null}
        onAbiertoChange={(abrir) => !abrir && setEmpresaPorCambiar(null)}
        destructivo={empresaPorCambiar?.activa}
        titulo={
          empresaPorCambiar?.activa
            ? `¿Desactivar ${empresaPorCambiar.razonSocial}?`
            : `¿Activar ${empresaPorCambiar?.razonSocial ?? ""}?`
        }
        descripcion={
          empresaPorCambiar?.activa
            ? "Ya no se podrán dar de alta sucursales en ella. Solo se puede desactivar si no tiene sucursales activas."
            : "Volverá a poder tener sucursales activas."
        }
        textoConfirmar={
          empresaPorCambiar?.activa ? "Desactivar empresa" : "Activar empresa"
        }
        onConfirmar={async () => {
          if (!empresaPorCambiar) return;
          const resultado = await cambiarEmpresa.ejecutar(empresaPorCambiar);
          if (resultado.ok) {
            setEmpresaPorCambiar(null);
          }
        }}
      />
      <DialogoConfirmar
        abierto={sucursalPorCambiar !== null}
        onAbiertoChange={(abrir) => !abrir && setSucursalPorCambiar(null)}
        destructivo={sucursalPorCambiar?.activa}
        titulo={
          sucursalPorCambiar?.activa
            ? `¿Desactivar ${sucursalPorCambiar.nombre}?`
            : `¿Activar ${sucursalPorCambiar?.nombre ?? ""}?`
        }
        descripcion={
          sucursalPorCambiar?.activa
            ? "Dejará de aparecer en el selector de sucursal. Sus datos se conservan."
            : "Volverá a aparecer en el selector de sucursal."
        }
        textoConfirmar={
          sucursalPorCambiar?.activa ? "Desactivar sucursal" : "Activar sucursal"
        }
        onConfirmar={async () => {
          if (!sucursalPorCambiar) return;
          const resultado = await cambiarSucursal.ejecutar(sucursalPorCambiar);
          if (resultado.ok) {
            setSucursalPorCambiar(null);
          }
        }}
      />
    </>
  );
}
