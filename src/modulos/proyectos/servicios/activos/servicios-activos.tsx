"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, Wrench } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MotivoDeshabilitado,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { repoSedes } from "@/modulos/mantenimiento";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatNumero } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { EnlacesAccesibles } from "../../comun/piezas";
import { FiltrosDeServicios, useFiltroDeServicios } from "../comun/filtros-de-servicios";
import { repoServicios } from "../datos/repositorio";
import {
  FILTRO_DE_SERVICIOS_INICIAL,
  enlacesDeServicio,
  filtrarServicios,
  hayFiltrosDeServicios,
  indicadoresDeServicios,
} from "../dominio/expedientes";
import {
  ETIQUETA_ESTADO_DE_ETAPA,
  ETIQUETA_ETAPA_DE_SERVICIO,
  ETIQUETA_TIPO_DE_SERVICIO,
  TONO_ESTADO_DE_ETAPA,
  etapaActual,
  zonasDe,
} from "../dominio/servicios";
import type { ServicioContratado } from "../dominio/tipos";
import { DialogoServicio } from "./dialogo-servicio";

const ID_MOTIVO_NUEVO = "servicios-nuevo-motivo";

function BotonNuevoServicio({
  motivo,
  onClick,
}: {
  motivo: string | undefined;
  onClick: () => void;
}) {
  return (
    <SoloConPermiso permiso="proyectos.servicios.crear">
      <div className="flex flex-col items-end gap-1">
        <Button
          disabled={motivo !== undefined}
          aria-describedby={motivo ? ID_MOTIVO_NUEVO : undefined}
          onClick={onClick}
        >
          <Plus aria-hidden />
          Nuevo servicio
        </Button>
        {motivo ? <MotivoDeshabilitado id={ID_MOTIVO_NUEVO} motivo={motivo} /> : null}
      </div>
    </SoloConPermiso>
  );
}

/** La etapa actual con su insignia: ámbar si está vencida; «Cerrado» si ya no hay etapas. */
function EtapaActualChip({
  servicio,
  hoy,
}: {
  servicio: ServicioContratado;
  hoy: string;
}) {
  const actual = etapaActual(servicio, hoy);
  if (!actual) return <StatusChip tono="verde" etiqueta="Cerrado" />;
  return (
    <StatusChip
      tono={TONO_ESTADO_DE_ETAPA[actual.estado]}
      etiqueta={`${ETIQUETA_ETAPA_DE_SERVICIO[actual.etapa.etapa]} · ${ETIQUETA_ESTADO_DE_ETAPA[actual.estado]}`}
    />
  );
}

/**
 * Servicios activos (captura p07-3, decisión 5 del sub-plan 16): los cuatro
 * indicadores, filtros por línea, zona y tipo, y la tabla con la etapa actual
 * de cada servicio y sus atajos a las pantallas que el rol puede abrir.
 */
export function PantallaServiciosActivos() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const servicios = useLista(repoServicios);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const sedes = useLista(repoSedes);
  const hoy = hoyReal();
  const zonas = zonasDe(sedes.datos);
  const [filtro, setFiltro] = useFiltroDeServicios(zonas);
  const [creando, setCreando] = useState(false);

  const listas = [servicios, clientes, usuarios, sedes];
  const cargando = listas.some((l) => l.cargando);
  const error = listas.find((l) => l.error !== null)?.error ?? null;

  const nombreCliente = new Map(clientes.datos.map((c) => [c.id, c.nombre]));
  const nombreUsuario = new Map(usuarios.datos.map((u) => [u.id, u.nombre]));
  const indicadores = indicadoresDeServicios(servicios.datos, hoy);
  const visibles = filtrarServicios(servicios.datos, filtro, hoy);
  const motivoNuevo =
    sucursalActivaId === null
      ? "Elige una sucursal: el servicio se registra en ella."
      : undefined;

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
      id: "etapa",
      header: "Etapa actual",
      accessorFn: (s) => etapaActual(s, hoy)?.etapa.fechaPlan ?? s.fin,
      cell: ({ row }) => <EtapaActualChip servicio={row.original} hoy={hoy} />,
    },
    {
      id: "atajos",
      header: "Atajos",
      enableSorting: false,
      cell: ({ row }) => (
        <EnlacesAccesibles
          enlaces={enlacesDeServicio(row.original)}
          sinEnlaces={<span className="text-xs text-texto-secundario">—</span>}
        />
      ),
    },
    {
      id: "tipo",
      header: "Tipo",
      accessorFn: (s) => ETIQUETA_TIPO_DE_SERVICIO[s.tipo],
    },
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (s) => nombreCliente.get(s.clienteId) ?? s.clienteId,
    },
    { id: "zona", header: "Zona", accessorFn: (s) => s.zona },
    {
      id: "responsable",
      header: "Responsable",
      accessorFn: (s) => nombreUsuario.get(s.responsableId) ?? s.responsableId,
    },
  ];

  const sinServicios = !cargando && servicios.datos.length === 0;

  return (
    <>
      <PageHeader
        titulo="Servicios activos"
        conteo={cargando ? undefined : visibles.length}
        descripcion="Arrendamientos, proyectos y servicios bajo contrato con la etapa en la que va cada uno."
        acciones={
          <BotonNuevoServicio motivo={motivoNuevo} onClick={() => setCreando(true)} />
        }
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : sinServicios ? (
        <EmptyState
          icono={Wrench}
          titulo="Sin servicios"
          descripcion="Registra el primer servicio para seguir sus seis etapas."
          accion={
            <BotonNuevoServicio motivo={motivoNuevo} onClick={() => setCreando(true)} />
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Arrendamientos vigentes"
              valor={formatNumero(indicadores.arrendamientos)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Proyectos bajo contrato"
              valor={formatNumero(indicadores.proyectos)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Servicios en curso"
              valor={formatNumero(indicadores.servicios)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Con focos"
              valor={formatNumero(indicadores.conFocos)}
              subtexto="Etapas vencidas o partidas pendientes"
              tono={indicadores.conFocos > 0 ? "alerta" : "neutro"}
              cargando={cargando}
            />
          </KpiRow>
          <SectionCard sinPadding>
            <div className="px-4">
              <FiltrosDeServicios
                id="servicios"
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
              filtrosActivos={hayFiltrosDeServicios(filtro)}
              onLimpiarFiltros={() => setFiltro(FILTRO_DE_SERVICIOS_INICIAL)}
              vacio={
                <EmptyState
                  icono={Wrench}
                  titulo="No hay servicios activos"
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
              ocultarEnMovil={["cliente", "zona", "responsable"]}
            />
          </SectionCard>
        </div>
      )}
      <DialogoServicio
        abierto={creando}
        onAbiertoChange={setCreando}
        onCreado={() => setFiltro(FILTRO_DE_SERVICIOS_INICIAL)}
      />
    </>
  );
}
