"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { CreditCard, Plus, Search } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  SelectorBuscable,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useConsulta, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  ETIQUETA_SEMAFORO,
  SEMAFOROS,
  TONO_SEMAFORO,
  type LineaDeCredito,
} from "../dominio/credito";
import type { CuentaPorCobrar, Pago } from "../dominio/tipos";
import type { SolicitudDeCredito } from "../dominio/solicitudes-credito";
import { repoCuentasPorCobrar, repoPagos } from "../datos/repositorios";
import {
  repoLineasDeCredito,
  repoSolicitudesDeCredito,
} from "../datos/repositorios-credito";
import {
  conteoPorSemaforo,
  filasDeLineas,
  filtrarLineas,
  kpisCredito,
  vistaDeCliente,
  type FilaLinea,
  type FiltroSemaforo,
} from "./agregados";
import { DialogoLinea } from "./dialogo-linea";
import { MedidorDeLinea } from "./medidor-de-linea";
import { PanelCredito } from "./panel-credito";

const SIN_CUENTAS: CuentaPorCobrar[] = [];
const SIN_PAGOS: Pago[] = [];
const SIN_SOLICITUDES: SolicitudDeCredito[] = [];

/**
 * Crédito y estado de cuenta (captura p22-1): las líneas de crédito con su
 * medidor y semáforo y, por cliente (también por `?cliente=`), su estado de
 * cuenta, validaciones y si está autorizado para vender. La línea es de la
 * empresa: se leen las cuentas y cobros de todas las sucursales.
 */
export function PantallaCredito({ clienteInicial }: { clienteInicial?: string }) {
  const lineas = useLista(repoLineasDeCredito);
  const clientes = useLista(repoClientes);
  const cuentas = useConsulta([repoCuentasPorCobrar.coleccion, "todas"], () =>
    repoCuentasPorCobrar.listarTodas(),
  );
  const pagos = useConsulta([repoPagos.coleccion, "todas"], () =>
    repoPagos.listarTodas(),
  );
  const solicitudes = useConsulta([repoSolicitudesDeCredito.coleccion, "todas"], () =>
    repoSolicitudesDeCredito.listarTodas(),
  );
  const clienteConsultas = useQueryClient();
  const puedeEditar = usePermiso("finanzas.credito.editar");
  const fechaHoy = hoy();

  const [semaforo, setSemaforo] = useState<FiltroSemaforo>("TODOS");
  const [busqueda, setBusqueda] = useState("");
  const [clienteId, setClienteId] = useState<string | undefined>(clienteInicial);
  const [captura, setCaptura] = useState<{ linea?: LineaDeCredito } | null>(null);

  const consultas = [lineas, clientes, cuentas, pagos, solicitudes];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;
  const datosCuentas = cuentas.datos ?? SIN_CUENTAS;

  const filas = useMemo(
    () => filasDeLineas(lineas.datos, clientes.datos, datosCuentas, fechaHoy),
    [lineas.datos, clientes.datos, datosCuentas, fechaHoy],
  );
  const visibles = filtrarLineas(filas, semaforo, busqueda);
  const conteo = conteoPorSemaforo(filas);
  const kpis = kpisCredito(filas);
  const filtrando = semaforo !== "TODOS" || busqueda.trim() !== "";
  const vista =
    clienteId && !cargando
      ? vistaDeCliente(
          clienteId,
          {
            clientes: clientes.datos,
            lineas: lineas.datos,
            cuentas: datosCuentas,
            pagos: pagos.datos ?? SIN_PAGOS,
            solicitudes: solicitudes.datos ?? SIN_SOLICITUDES,
          },
          fechaHoy,
        )
      : undefined;
  const conLinea = new Set(lineas.datos.map((linea) => linea.clienteId));

  const columnas: ColumnDef<FilaLinea>[] = [
    {
      accessorKey: "cliente",
      header: "Cliente",
      cell: ({ row }) => (
        <span className="block max-w-56 truncate font-medium">
          {row.original.cliente}
        </span>
      ),
    },
    {
      id: "limite",
      header: "Límite",
      accessorFn: (fila) => fila.linea.limite,
      cell: ({ row }) => <MoneyAmount valor={row.original.linea.limite} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "usado",
      header: "Usado",
      accessorFn: (fila) => fila.resumen.usado,
      cell: ({ row }) => <MoneyAmount valor={row.original.resumen.usado} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "disponible",
      header: "Disponible",
      accessorFn: (fila) => fila.resumen.porcentajeDisponible ?? 0,
      cell: ({ row }) => <MedidorDeLinea resumen={row.original.resumen} compacto />,
    },
    {
      id: "plazo",
      header: "Plazo",
      accessorFn: (fila) => fila.linea.plazoDias,
      cell: ({ row }) => `${row.original.linea.plazoDias} días`,
    },
    {
      id: "vencido",
      header: "Vencido",
      accessorFn: (fila) => fila.resumen.vencido,
      cell: ({ row }) =>
        row.original.resumen.vencido > 0 ? (
          <MoneyAmount valor={row.original.resumen.vencido} className="text-peligro" />
        ) : (
          <span className="text-texto-secundario">—</span>
        ),
      meta: { alinear: "derecha" },
    },
    {
      id: "semaforo",
      header: "Semáforo",
      accessorFn: (fila) => ETIQUETA_SEMAFORO[fila.resumen.semaforo],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_SEMAFORO[row.original.resumen.semaforo]}
          etiqueta={ETIQUETA_SEMAFORO[row.original.resumen.semaforo]}
        />
      ),
    },
  ];

  const botonNueva = (
    <Button onClick={() => setCaptura({})}>
      <Plus aria-hidden />
      Nueva línea
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Crédito y estado de cuenta"
        conteo={lineas.datos.length}
        descripcion="Líneas de crédito por cliente, su medidor, las validaciones automáticas y el estado de cuenta. La fórmula del medidor y el candado de ventas son diseño propio, por validar con Allan."
        acciones={
          <div data-no-imprimir className="flex flex-wrap items-center gap-2">
            <div className="w-64">
              <SelectorBuscable
                id="credito-cliente"
                opciones={clientes.datos.map((cliente) => ({
                  valor: cliente.id,
                  etiqueta: cliente.nombre,
                  descripcion: conLinea.has(cliente.id) ? "Con línea" : "Sin línea",
                }))}
                valor={clienteId}
                onChange={setClienteId}
                marcador="Estado de cuenta de…"
              />
            </div>
            <SoloConPermiso permiso="finanzas.credito.editar">
              {botonNueva}
            </SoloConPermiso>
          </div>
        }
      />

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : vista ? (
        <PanelCredito
          vista={vista}
          hoy={fechaHoy}
          onVolver={() => setClienteId(undefined)}
          onEditarLinea={(linea) => setCaptura({ linea })}
        />
      ) : clienteId && !cargando ? (
        <EmptyState
          icono={CreditCard}
          titulo="No se encontró el cliente"
          descripcion="Puede que se haya dado de baja del catálogo."
          accion={
            <Button variant="outline" onClick={() => setClienteId(undefined)}>
              Ver las líneas de crédito
            </Button>
          }
        />
      ) : (
        <>
          <KpiRow>
            <KpiCard
              etiqueta="Crédito otorgado"
              valor={formatMonedaCompacta(kpis.otorgado)}
              subtexto="Límites de las líneas activas"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Usado"
              valor={formatMonedaCompacta(kpis.usado)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Vencido"
              valor={formatMonedaCompacta(kpis.vencido)}
              tono={kpis.vencido > 0 ? "alerta" : "neutro"}
              cargando={cargando}
              onClick={() => setSemaforo("CON_VENCIDO")}
              activo={semaforo === "CON_VENCIDO"}
            />
            <KpiCard
              etiqueta="Líneas rebasadas"
              valor={formatNumero(kpis.rebasadas)}
              tono={kpis.rebasadas > 0 ? "peligro" : "neutro"}
              cargando={cargando}
              onClick={() => setSemaforo("REBASADA")}
              activo={semaforo === "REBASADA"}
            />
          </KpiRow>

          <div className="flex flex-col gap-3">
            <BarraFiltros
              onLimpiar={
                filtrando
                  ? () => {
                      setSemaforo("TODOS");
                      setBusqueda("");
                    }
                  : undefined
              }
            >
              <PillsFiltro<FiltroSemaforo>
                etiqueta="Semáforo"
                valor={semaforo}
                onChange={setSemaforo}
                opciones={[
                  { valor: "TODOS", etiqueta: "Todas", conteo: filas.length },
                  ...SEMAFOROS.filter((s) => s !== "SIN_LINEA").map((valor) => ({
                    valor,
                    etiqueta: ETIQUETA_SEMAFORO[valor],
                    conteo: conteo[valor],
                  })),
                ]}
              />
            </BarraFiltros>
            <div className="w-full max-w-xs">
              <InputGroup>
                <InputGroupAddon>
                  <Search aria-hidden />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  aria-label="Buscar cliente"
                  placeholder="Buscar cliente"
                  value={busqueda}
                  onChange={(evento) => setBusqueda(evento.target.value)}
                />
              </InputGroup>
            </div>
            <DataTable
              columnas={columnas}
              datos={visibles}
              cargando={cargando}
              idDeFila={(fila) => fila.linea.id}
              exportar={{ nombreArchivo: "lineas-de-credito" }}
              onFilaClick={(fila) => setClienteId(fila.linea.clienteId)}
              filtrosActivos={filtrando}
              onLimpiarFiltros={() => {
                setSemaforo("TODOS");
                setBusqueda("");
              }}
              ocultarEnMovil={["limite", "plazo", "vencido"]}
              vacio={
                <EmptyState
                  icono={CreditCard}
                  titulo="Todavía no hay líneas de crédito"
                  descripcion="Crea una para un cliente o acepta una solicitud de crédito."
                  accion={puedeEditar ? botonNueva : undefined}
                />
              }
            />
          </div>
        </>
      )}

      <DialogoLinea
        abierto={captura !== null}
        onAbiertoChange={(abrir) => !abrir && setCaptura(null)}
        linea={captura?.linea}
        clientes={clientes.datos}
        clientesConLinea={conLinea}
      />
    </>
  );
}
