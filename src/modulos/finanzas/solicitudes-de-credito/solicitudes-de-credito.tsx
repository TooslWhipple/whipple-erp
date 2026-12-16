"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileSignature, Plus, Search } from "lucide-react";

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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatMomento, formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  ETIQUETA_ESTADO_SOLICITUD,
  ETIQUETA_TIPO_SOLICITUD,
  TONO_ESTADO_SOLICITUD,
  type SolicitudDeCredito,
} from "../dominio/solicitudes-credito";
import { repoSolicitudesDeCredito } from "../datos/repositorios-credito";
import {
  ETIQUETA_PESTANA_SOLICITUDES,
  PESTANAS_SOLICITUDES,
  conteoPorPestanaSolicitud,
  filtrarSolicitudes,
  kpisSolicitudes,
  type PestanaSolicitudes,
} from "./agregados";
import { DialogoSolicitud } from "./dialogo-solicitud";
import { PanelSolicitud } from "./panel-solicitud";

/**
 * Solicitudes de crédito (captura p09-1): la lista por estado con búsqueda,
 * el alta de un cliente nuevo o de una ampliación, la validación simulada y
 * la resolución. El detalle es diseño propio, por validar con Allan.
 */
export function PantallaSolicitudesDeCredito() {
  const solicitudes = useLista(repoSolicitudesDeCredito);
  const clientes = useLista(repoClientes);
  const clienteConsultas = useQueryClient();
  const puedeCrear = usePermiso("finanzas.solicitudes-credito.crear");

  const [pestana, setPestana] = useState<PestanaSolicitudes>("TODAS");
  const [busqueda, setBusqueda] = useState("");
  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    null,
  );
  const [captura, setCaptura] = useState<{ solicitud?: SolicitudDeCredito } | null>(null);

  const cargando = solicitudes.cargando || clientes.cargando;
  const error = solicitudes.error ?? clientes.error;
  const filas = useMemo(
    () => filtrarSolicitudes(solicitudes.datos, pestana, busqueda),
    [solicitudes.datos, pestana, busqueda],
  );
  const conteo = conteoPorPestanaSolicitud(solicitudes.datos, busqueda);
  const kpis = kpisSolicitudes(solicitudes.datos);
  const filtrando = pestana !== "TODAS" || busqueda.trim() !== "";
  const seleccionada = inspector
    ? solicitudes.datos.find((solicitud) => solicitud.id === inspector.id)
    : undefined;

  const columnas: ColumnDef<SolicitudDeCredito>[] = [
    {
      accessorKey: "folio",
      header: "ID",
      cell: ({ row }) => (
        <span className="font-mono text-xs font-medium">{row.original.folio}</span>
      ),
    },
    {
      id: "estatus",
      header: "Estatus",
      accessorFn: (solicitud) => ETIQUETA_ESTADO_SOLICITUD[solicitud.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_SOLICITUD[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_SOLICITUD[row.original.estado]}
        />
      ),
    },
    {
      accessorKey: "nombre",
      header: "Nombre",
      cell: ({ row }) => (
        <span className="block max-w-56 truncate font-medium">{row.original.nombre}</span>
      ),
    },
    {
      id: "telefono",
      header: "Teléfono",
      accessorFn: (solicitud) => solicitud.telefono ?? "",
      cell: ({ row }) => row.original.telefono ?? "—",
    },
    {
      id: "solicitado",
      header: "Solicitado",
      accessorFn: (solicitud) => solicitud.enviadaEn ?? solicitud.creadoEn,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatMomento(row.original.enviadaEn ?? row.original.creadoEn)}
        </span>
      ),
    },
    {
      id: "domicilio",
      header: "Domicilio",
      accessorFn: (solicitud) => solicitud.domicilio ?? "",
      cell: ({ row }) => (
        <span className="block max-w-64 truncate">{row.original.domicilio ?? "—"}</span>
      ),
    },
    {
      id: "tipo",
      header: "Tipo",
      accessorFn: (solicitud) => ETIQUETA_TIPO_SOLICITUD[solicitud.tipo],
    },
  ];

  const botonNueva = (
    <Button onClick={() => setCaptura({})}>
      <Plus aria-hidden />
      Nueva solicitud
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Solicitudes de crédito"
        conteo={solicitudes.datos.length}
        descripcion="Alta de clientes nuevos y ampliaciones con validación de identidad, buró y aseguradora simulada. El detalle y la línea sugerida son diseño propio, por validar con Allan."
        acciones={
          <SoloConPermiso permiso="finanzas.solicitudes-credito.crear">
            {botonNueva}
          </SoloConPermiso>
        }
      />
      <div className="flex flex-wrap items-center gap-3 text-sm text-texto-secundario">
        <Badge variant="outline">Conexión de demostración</Badge>
        <span>RFC, INE, prueba de vida, buró y aseguradora son simulados.</span>
      </div>

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <KpiRow>
            <KpiCard
              etiqueta="Pendientes de revisión"
              valor={formatNumero(kpis.pendientes)}
              tono={kpis.pendientes > 0 ? "alerta" : "neutro"}
              cargando={cargando}
              onClick={() => setPestana("PENDIENTES")}
              activo={pestana === "PENDIENTES"}
            />
            <KpiCard
              etiqueta="Borradores"
              valor={formatNumero(kpis.borradores)}
              subtexto="Sin enviar a revisión"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Aceptadas"
              valor={formatNumero(kpis.aceptadas)}
              tono={kpis.aceptadas > 0 ? "positivo" : "neutro"}
              cargando={cargando}
              onClick={() => setPestana("ACEPTADAS")}
              activo={pestana === "ACEPTADAS"}
            />
            <KpiCard
              etiqueta="Crédito aprobado"
              valor={formatMonedaCompacta(kpis.montoAprobado)}
              subtexto="Suma de las aceptadas"
              cargando={cargando}
            />
          </KpiRow>

          <div className="flex flex-col gap-3">
            <BarraFiltros
              onLimpiar={
                filtrando
                  ? () => {
                      setPestana("TODAS");
                      setBusqueda("");
                    }
                  : undefined
              }
            >
              <PillsFiltro<PestanaSolicitudes>
                etiqueta="Estatus"
                valor={pestana}
                onChange={setPestana}
                opciones={PESTANAS_SOLICITUDES.map((valor) => ({
                  valor,
                  etiqueta: ETIQUETA_PESTANA_SOLICITUDES[valor],
                  conteo: conteo[valor],
                }))}
              />
            </BarraFiltros>
            <div className="w-full max-w-xs">
              <InputGroup>
                <InputGroupAddon>
                  <Search aria-hidden />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  aria-label="Buscar por nombre o folio"
                  placeholder="Buscar por nombre o folio"
                  value={busqueda}
                  onChange={(evento) => setBusqueda(evento.target.value)}
                />
              </InputGroup>
            </div>
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={cargando}
              idDeFila={(solicitud) => solicitud.id}
              exportar={{ nombreArchivo: "solicitudes-de-credito" }}
              onFilaClick={(solicitud) =>
                setInspector({ id: solicitud.id, abierto: true })
              }
              filaActivaId={inspector?.abierto ? inspector.id : undefined}
              filtrosActivos={filtrando}
              onLimpiarFiltros={() => {
                setPestana("TODAS");
                setBusqueda("");
              }}
              ocultarEnMovil={["telefono", "domicilio", "tipo"]}
              vacio={
                <EmptyState
                  icono={FileSignature}
                  titulo="Todavía no hay solicitudes"
                  descripcion="Captura la primera para un cliente nuevo o para ampliar la línea de uno existente."
                  accion={puedeCrear ? botonNueva : undefined}
                />
              }
            />
          </div>
        </>
      )}

      <PanelSolicitud
        abierto={inspector?.abierto ?? false}
        onCerrar={() => setInspector((actual) => actual && { ...actual, abierto: false })}
        solicitud={seleccionada}
        onEditar={(solicitud) => {
          setInspector((actual) => actual && { ...actual, abierto: false });
          setCaptura({ solicitud });
        }}
      />

      <DialogoSolicitud
        abierto={captura !== null}
        onAbiertoChange={(abrir) => !abrir && setCaptura(null)}
        solicitud={captura?.solicitud}
        clientes={clientes.datos}
        onGuardada={(guardada) => setInspector({ id: guardada.id, abierto: true })}
      />
    </>
  );
}
