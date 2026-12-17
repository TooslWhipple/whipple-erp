"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileSearch, FolderOpen } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  SectionCard,
} from "@/components/shared";
import { FONDO_TONO } from "@/components/shared/status-chip";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { etiquetaDeActivo, repoActivos, repoSedes } from "@/modulos/mantenimiento";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatCantidad, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";
import { cn } from "@/lib/utils";

import { repoProyectos } from "../../datos/repositorios";
import { FiltrosDeServicios, useFiltroDeServicios } from "../comun/filtros-de-servicios";
import { repoServicios } from "../datos/repositorio";
import {
  FILTRO_DE_SERVICIOS_INICIAL,
  abastoDeServicio,
  filtrarServicios,
  focosDe,
  hayFiltrosDeServicios,
  respaldoDe,
  resumenDeAbasto,
} from "../dominio/expedientes";
import {
  ETIQUETA_ESTADO_DE_ETAPA,
  ETIQUETA_ETAPA_DE_SERVICIO,
  TONO_ESTADO_DE_ETAPA,
  estadoVisibleDeEtapa,
  zonasDe,
} from "../dominio/servicios";
import type { ServicioContratado } from "../dominio/tipos";
import { FichaServicio, type NombresDeFicha } from "./ficha-servicio";

const MOTIVO_SOLO_LECTURA =
  "Con «Todas las sucursales» el expediente es de solo lectura: elige una sucursal para operarlo.";

/** Seis segmentos, uno por etapa, con el tono de su estado visible. */
function BarraDeEtapas({ servicio, hoy }: { servicio: ServicioContratado; hoy: string }) {
  const resumen = servicio.etapas
    .map(
      (etapa) =>
        `${ETIQUETA_ETAPA_DE_SERVICIO[etapa.etapa]}: ${ETIQUETA_ESTADO_DE_ETAPA[estadoVisibleDeEtapa(etapa, hoy)].toLowerCase()}`,
    )
    .join("; ");
  return (
    <span role="img" aria-label={resumen} className="flex w-28 gap-0.5" title={resumen}>
      {servicio.etapas.map((etapa) => (
        <span
          key={etapa.etapa}
          aria-hidden
          className={cn(
            "h-2 flex-1 rounded-full",
            FONDO_TONO[TONO_ESTADO_DE_ETAPA[estadoVisibleDeEtapa(etapa, hoy)]],
          )}
        />
      ))}
    </span>
  );
}

/**
 * Expediente por servicio (captura p07-2, decisiones 4 y 13 del sub-plan 16):
 * los indicadores de abasto y respaldo de los servicios del filtro, la lista
 * de expedientes con sus seis etapas y sus focos, y la ficha del elegido (o
 * del `?id=` de la ruta).
 */
export function PantallaExpedientes({ idInicial }: { idInicial?: string }) {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const puedeEditar = usePermiso("proyectos.expedientes.editar");
  const servicios = useLista(repoServicios);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const proyectos = useLista(repoProyectos);
  const activos = useLista(repoActivos);
  const sedes = useLista(repoSedes);
  const hoy = hoyReal();
  const zonas = zonasDe(sedes.datos);
  const [filtro, setFiltro] = useFiltroDeServicios(zonas);
  const [seleccionId, setSeleccionId] = useState<string | undefined>(idInicial);
  const ficha = useRef<HTMLDivElement>(null);

  const listas = [servicios, clientes, usuarios, proyectos, activos, sedes];
  const cargando = listas.some((l) => l.cargando);
  const error = listas.find((l) => l.error !== null)?.error ?? null;

  const visibles = filtrarServicios(servicios.datos, filtro, hoy);
  const abasto = resumenDeAbasto(visibles);
  const respaldo = respaldoDe(visibles);
  const seleccionado = cargando
    ? undefined
    : servicios.datos.find((s) => s.id === seleccionId);
  const operable = sucursalActivaId !== null;

  function nombresDe(servicio: ServicioContratado): NombresDeFicha {
    const proyecto = proyectos.datos.find((p) => p.id === servicio.proyectoId);
    return {
      cliente:
        clientes.datos.find((c) => c.id === servicio.clienteId)?.nombre ??
        servicio.clienteId,
      responsable:
        usuarios.datos.find((u) => u.id === servicio.responsableId)?.nombre ??
        servicio.responsableId,
      ...(proyecto ? { proyecto: `${proyecto.clave} · ${proyecto.nombre}` } : {}),
      equipos: servicio.activoIds.map((id) => {
        const activo = activos.datos.find((a) => a.id === id);
        return activo ? etiquetaDeActivo(activo) : id;
      }),
    };
  }

  function elegir(servicio: ServicioContratado) {
    setSeleccionId(servicio.id);
    ficha.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const columnas: ColumnDef<ServicioContratado>[] = [
    {
      id: "servicio",
      header: "Servicio",
      accessorFn: (s) => `${s.nombre} ${s.folio}`,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-texto">{row.original.nombre}</span>
          <span className="text-xs text-texto-secundario tabular-nums">
            {row.original.folio}
          </span>
        </span>
      ),
    },
    {
      id: "etapas",
      header: "Etapas",
      enableSorting: false,
      cell: ({ row }) => <BarraDeEtapas servicio={row.original} hoy={hoy} />,
    },
    {
      id: "focos",
      header: "Focos",
      accessorFn: (s) => focosDe(s, hoy),
      cell: ({ row }) => {
        const focos = focosDe(row.original, hoy);
        return focos > 0 ? (
          <span className="font-medium whitespace-nowrap text-peligro tabular-nums">
            {formatCantidad(focos, "foco", "focos")}
          </span>
        ) : (
          <span className="text-texto-secundario">—</span>
        );
      },
    },
    {
      id: "fillRate",
      header: "Fill rate",
      accessorFn: (s) => abastoDeServicio(s).fillRate ?? -1,
      cell: ({ row }) => {
        const { fillRate } = abastoDeServicio(row.original);
        return (
          <span className="tabular-nums">
            {fillRate === null ? "—" : formatPorcentaje(fillRate)}
          </span>
        );
      },
    },
    { id: "zona", header: "Zona", accessorFn: (s) => s.zona },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div data-no-imprimir>
        <PageHeader
          titulo="Expediente por servicio"
          conteo={cargando ? undefined : visibles.length}
          descripcion="Abasto, respaldo y las seis etapas de cada servicio, de la firma del contrato a las evidencias."
        />
      </div>
      {error ? (
        <div data-no-imprimir>
          <EstadoError
            error={error}
            onReintentar={() =>
              void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
            }
          />
        </div>
      ) : !cargando && servicios.datos.length === 0 ? (
        <div data-no-imprimir>
          <EmptyState
            icono={FolderOpen}
            titulo="Sin expedientes"
            descripcion="Los expedientes aparecen al dar de alta un servicio en Servicios activos."
          />
        </div>
      ) : (
        <>
          <div data-no-imprimir>
            <KpiRow>
              <KpiCard
                etiqueta="Requerido"
                valor={formatNumero(abasto.requerido)}
                cargando={cargando}
              />
              <KpiCard
                etiqueta="Surtido"
                valor={formatNumero(abasto.surtido)}
                subtexto={`Fill rate ${abasto.fillRate === null ? "—" : formatPorcentaje(abasto.fillRate)}`}
                cargando={cargando}
              />
              <KpiCard
                etiqueta="Pendiente (backorder)"
                valor={formatNumero(abasto.pendiente)}
                tono={abasto.pendiente > 0 ? "alerta" : "neutro"}
                cargando={cargando}
              />
              <KpiCard
                etiqueta="Respaldo"
                valor={respaldo === null ? "—" : formatPorcentaje(respaldo)}
                subtexto="Etapas con evidencia"
                cargando={cargando}
              />
            </KpiRow>
          </div>
          <div
            className={cn(
              "grid min-w-0 gap-4",
              seleccionId !== undefined &&
                "xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:items-start",
            )}
          >
            <div data-no-imprimir className="min-w-0">
              <SectionCard sinPadding>
                <div className="px-4">
                  <FiltrosDeServicios
                    id="expedientes"
                    servicios={servicios.datos}
                    zonas={zonas}
                    filtro={filtro}
                    onChange={setFiltro}
                    hoy={hoy}
                    mostrarConteo={!cargando}
                  />
                </div>
                <DataTable
                  columnas={columnas}
                  datos={visibles}
                  cargando={cargando}
                  tamanoPagina={10}
                  idDeFila={(s) => s.id}
                  filaActivaId={seleccionId}
                  onFilaClick={elegir}
                  filtrosActivos={hayFiltrosDeServicios(filtro)}
                  onLimpiarFiltros={() => setFiltro(FILTRO_DE_SERVICIOS_INICIAL)}
                  vacio={
                    <EmptyState
                      icono={FolderOpen}
                      titulo="No hay expedientes activos"
                      descripcion="Todos los servicios de la sucursal están cerrados."
                      accion={
                        <Button
                          variant="outline"
                          onClick={() =>
                            setFiltro({
                              ...FILTRO_DE_SERVICIOS_INICIAL,
                              incluirCerrados: true,
                            })
                          }
                        >
                          Incluir cerrados
                        </Button>
                      }
                    />
                  }
                  ocultarEnMovil={["zona"]}
                />
              </SectionCard>
            </div>
            <div ref={ficha} className="min-w-0 scroll-mt-4">
              {seleccionId === undefined || cargando ? null : seleccionado ? (
                <FichaServicio
                  servicio={seleccionado}
                  nombres={nombresDe(seleccionado)}
                  hoy={hoy}
                  editable={puedeEditar && operable}
                  motivoSoloLectura={
                    puedeEditar && !operable ? MOTIVO_SOLO_LECTURA : undefined
                  }
                  onCerrar={() => setSeleccionId(undefined)}
                />
              ) : (
                <div data-no-imprimir>
                  <SectionCard>
                    <EmptyState
                      icono={FileSearch}
                      titulo="Expediente no encontrado"
                      descripcion="No existe o es de otra sucursal. Elige un servicio de la lista."
                      accion={
                        <Button
                          variant="outline"
                          onClick={() => setSeleccionId(undefined)}
                        >
                          Cerrar
                        </Button>
                      }
                    />
                  </SectionCard>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
