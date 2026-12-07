"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, Tags } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  PageHeader,
  PillsFiltro,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { repoCategorias } from "../datos/repositorios";
import { ETIQUETA_CLASIFICACION, ETIQUETA_TIPO_CATEGORIA } from "../dominio/reglas";
import type { Categoria, TipoCategoria } from "../dominio/tipos";
import { DialogoCategoria } from "./dialogo-categoria";

type FiltroTipo = "todas" | TipoCategoria;

/**
 * Pantalla de Categorías: una sola tabla con pestañas por tipo. Excepción
 * declarada a C5: no lleva franja de indicadores (doce filas no la justifican).
 */
export function PantallaCategorias() {
  const categorias = useLista(repoCategorias);
  const clienteConsultas = useQueryClient();
  const puedeCrear = usePermiso("catalogos.categorias.crear");
  const puedeEditar = usePermiso("catalogos.categorias.editar");

  const [tipo, setTipo] = useState<FiltroTipo>("todas");
  const [dialogo, setDialogo] = useState<{ categoria?: Categoria } | null>(null);

  const filtradas = useMemo(
    () =>
      tipo === "todas"
        ? categorias.datos
        : categorias.datos.filter((categoria) => categoria.tipo === tipo),
    [categorias.datos, tipo],
  );
  const ingresos = categorias.datos.filter(
    (categoria) => categoria.tipo === "INGRESO",
  ).length;
  // El diálogo lee la fila vigente: tras desactivarla, muestra su estado nuevo.
  const enEdicion = dialogo?.categoria
    ? (categorias.datos.find((c) => c.id === dialogo.categoria?.id) ?? dialogo.categoria)
    : undefined;

  const columnas: ColumnDef<Categoria>[] = [
    {
      accessorKey: "nombre",
      header: "Nombre",
      cell: ({ row }) => (
        <span className="font-medium text-texto">{row.original.nombre}</span>
      ),
    },
    {
      id: "tipo",
      header: "Tipo",
      accessorFn: (categoria) => ETIQUETA_TIPO_CATEGORIA[categoria.tipo],
    },
    {
      id: "clasificacion",
      header: "Clasificación del gasto",
      accessorFn: (categoria) =>
        categoria.clasificacion ? ETIQUETA_CLASIFICACION[categoria.clasificacion] : "",
      cell: ({ getValue }) =>
        getValue<string>() || <span className="text-texto-terciario">—</span>,
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (categoria) => (categoria.activa ? "Activa" : "Inactiva"),
      cell: ({ row }) => (
        <StatusChip
          tono={row.original.activa ? "verde" : "neutro"}
          etiqueta={row.original.activa ? "Activa" : "Inactiva"}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Categorías"
        conteo={categorias.datos.length}
        descripcion="Cómo se clasifican los ingresos y los egresos; las de egreso alimentan el presupuesto de cada proyecto."
        acciones={
          <SoloConPermiso permiso="catalogos.categorias.crear">
            <Button onClick={() => setDialogo({})}>
              <Plus aria-hidden />
              Nueva categoría
            </Button>
          </SoloConPermiso>
        }
      />

      {categorias.error ? (
        <EstadoError
          error={categorias.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <BarraFiltros>
            <PillsFiltro<FiltroTipo>
              etiqueta="Tipo"
              valor={tipo}
              onChange={setTipo}
              opciones={[
                { valor: "todas", etiqueta: "Todas", conteo: categorias.datos.length },
                { valor: "INGRESO", etiqueta: "Ingresos", conteo: ingresos },
                {
                  valor: "EGRESO",
                  etiqueta: "Egresos",
                  conteo: categorias.datos.length - ingresos,
                },
              ]}
            />
          </BarraFiltros>
          <DataTable
            columnas={columnas}
            datos={filtradas}
            cargando={categorias.cargando}
            idDeFila={(categoria) => categoria.id}
            busqueda={{ marcador: "Buscar categoría" }}
            exportar={{ nombreArchivo: "categorias" }}
            onFilaClick={
              puedeEditar ? (categoria) => setDialogo({ categoria }) : undefined
            }
            filaActivaId={enEdicion?.id}
            filtrosActivos={tipo !== "todas"}
            onLimpiarFiltros={() => setTipo("todas")}
            ocultarEnMovil={["tipo"]}
            vacio={
              <EmptyState
                icono={Tags}
                titulo="Todavía no hay categorías"
                descripcion="Crea las de ingreso y egreso con que clasificas tus cuentas."
                accion={
                  puedeCrear ? (
                    <Button onClick={() => setDialogo({})}>
                      <Plus aria-hidden />
                      Nueva categoría
                    </Button>
                  ) : undefined
                }
              />
            }
          />
        </div>
      )}

      <DialogoCategoria
        abierto={dialogo !== null}
        onAbiertoChange={(abrir) => !abrir && setDialogo(null)}
        categoria={enEdicion}
        categorias={categorias.datos}
      />
    </>
  );
}
