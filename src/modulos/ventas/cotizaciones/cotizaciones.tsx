"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FilePlus2, FileText } from "lucide-react";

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
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes, repoProductos } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { FiltroVendedor, useAlcanceVentas } from "../comun/piezas";
import { repoCotizaciones, repoProspectos } from "../datos/repositorios";
import {
  ETIQUETA_ESTADO_COTIZACION,
  TONO_ESTADO_COTIZACION,
  estadoVisibleCotizacion,
} from "../dominio/documentos";
import { prospectoActivo } from "../dominio/prospectos";
import type { Cotizacion } from "../dominio/tipos";
import {
  CUALQUIER_VENDEDOR,
  vendedorPorOmision,
  visiblesPara,
} from "../dominio/visibilidad";
import {
  ESTADOS_FILTRO_COTIZACION,
  conteoPorEstado,
  cotizacionesVisibles,
  filtrarPorEstado,
  importeEnEstado,
  nombreDestinatario,
  productosVendibles,
  type FiltroEstadoCotizacion,
} from "./agregados";
import { DialogoCotizacion } from "./dialogo-cotizacion";

/**
 * Pantalla de Cotizaciones: lista con estados, búsqueda, exportación y alta de
 * borradores. Con `?cliente=` de un cliente activo, y si el usuario puede
 * crear, abre el alta con ese cliente elegido.
 */
export function PantallaCotizaciones({ clienteInicial }: { clienteInicial?: string }) {
  const router = useRouter();
  const cotizaciones = useLista(repoCotizaciones);
  const prospectos = useLista(repoProspectos);
  const clientes = useLista(repoClientes);
  const productos = useLista(repoProductos);
  const usuarios = useLista(repoUsuarios);
  const clienteConsultas = useQueryClient();
  const { usuarioId, verEquipo } = useAlcanceVentas();
  const puedeCrear = usePermiso("ventas.cotizaciones.crear");
  const hoy = hoyReal();

  const [estado, setEstado] = useState<FiltroEstadoCotizacion>("TODAS");
  const [vendedorId, setVendedorId] = useState(CUALQUIER_VENDEDOR);
  const [creando, setCreando] = useState(false);
  const [inicialCerrado, setInicialCerrado] = useState(false);

  const nombreUsuario = useMemo(
    () => new Map(usuarios.datos.map((u) => [u.id, u.nombre])),
    [usuarios.datos],
  );
  const vendedores = useMemo(
    () => usuarios.datos.filter((u) => u.esVendedor),
    [usuarios.datos],
  );
  const alcance = useMemo(() => ({ usuarioId, verEquipo }), [usuarioId, verEquipo]);
  const visibles = useMemo(
    () => cotizacionesVisibles(cotizaciones.datos, alcance, vendedorId),
    [cotizaciones.datos, alcance, vendedorId],
  );
  const filtradas = filtrarPorEstado(visibles, estado, hoy);
  const conteo = conteoPorEstado(visibles, hoy);
  const hayFiltros = estado !== "TODAS" || vendedorId !== CUALQUIER_VENDEDOR;
  const vendedorInicial = vendedorPorOmision(vendedores, usuarioId);
  const clienteDePartida =
    clienteInicial !== undefined &&
    puedeCrear &&
    clientes.datos.some((c) => c.id === clienteInicial && c.activo)
      ? clienteInicial
      : undefined;
  const abiertoConCliente = clienteDePartida !== undefined && !inicialCerrado;

  const error =
    cotizaciones.error ??
    prospectos.error ??
    clientes.error ??
    productos.error ??
    usuarios.error;
  const cargando =
    cotizaciones.cargando ||
    prospectos.cargando ||
    clientes.cargando ||
    productos.cargando ||
    usuarios.cargando;

  function limpiarFiltros() {
    setEstado("TODAS");
    setVendedorId(CUALQUIER_VENDEDOR);
  }

  const botonNueva = (
    <Button onClick={() => setCreando(true)}>
      <FilePlus2 aria-hidden />
      Nueva cotización
    </Button>
  );

  const columnas: ColumnDef<Cotizacion>[] = [
    {
      id: "folio",
      header: "Folio",
      accessorFn: (c) => c.folio,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
    },
    {
      id: "destinatario",
      header: "Cliente o prospecto",
      accessorFn: (c) => nombreDestinatario(c, clientes.datos, prospectos.datos),
      cell: ({ getValue }) => (
        <span className="block truncate font-medium text-texto">
          {getValue<string>()}
        </span>
      ),
    },
    {
      id: "vendedor",
      header: "Vendedor",
      accessorFn: (c) => nombreUsuario.get(c.vendedorId) ?? "",
    },
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (c) => c.fecha,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.fecha)}</span>
      ),
    },
    {
      id: "vigencia",
      header: "Vigencia",
      accessorFn: (c) => c.vigencia,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.vigencia)}</span>
      ),
    },
    {
      id: "total",
      header: "Total",
      accessorFn: (c) => c.total,
      cell: ({ row }) => <MoneyAmount valor={row.original.total} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (c) => ETIQUETA_ESTADO_COTIZACION[estadoVisibleCotizacion(c, hoy)],
      cell: ({ row }) => {
        const visible = estadoVisibleCotizacion(row.original, hoy);
        return (
          <StatusChip
            tono={TONO_ESTADO_COTIZACION[visible]}
            etiqueta={ETIQUETA_ESTADO_COTIZACION[visible]}
          />
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Cotizaciones"
        conteo={visibles.length}
        descripcion="Propuestas a clientes y prospectos, del borrador a la aceptación."
        acciones={
          <SoloConPermiso permiso="ventas.cotizaciones.crear">
            {botonNueva}
          </SoloConPermiso>
        }
      />

      <KpiRow>
        <KpiCard
          etiqueta="En borrador"
          valor={formatNumero(conteo.BORRADOR)}
          subtexto="por enviar"
          cargando={cargando}
          onClick={() => setEstado("BORRADOR")}
          activo={estado === "BORRADOR"}
        />
        <KpiCard
          etiqueta="Enviadas vigentes"
          valor={formatMonedaCompacta(importeEnEstado(visibles, "ENVIADA", hoy))}
          subtexto={`${formatNumero(conteo.ENVIADA)} esperando respuesta`}
          cargando={cargando}
          onClick={() => setEstado("ENVIADA")}
          activo={estado === "ENVIADA"}
        />
        <KpiCard
          etiqueta="Vencidas"
          valor={formatNumero(conteo.VENCIDA)}
          subtexto="enviadas sin respuesta a tiempo"
          tono={conteo.VENCIDA > 0 ? "alerta" : "neutro"}
          cargando={cargando}
          onClick={() => setEstado("VENCIDA")}
          activo={estado === "VENCIDA"}
        />
        <KpiCard
          etiqueta="Aceptadas"
          valor={formatMonedaCompacta(importeEnEstado(visibles, "ACEPTADA", hoy))}
          subtexto={`${formatNumero(conteo.ACEPTADA)} cotizaciones`}
          tono="positivo"
          cargando={cargando}
          onClick={() => setEstado("ACEPTADA")}
          activo={estado === "ACEPTADA"}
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
            <PillsFiltro<FiltroEstadoCotizacion>
              etiqueta="Estado"
              valor={estado}
              onChange={setEstado}
              opciones={[
                { valor: "TODAS", etiqueta: "Todas", conteo: conteo.TODAS },
                ...ESTADOS_FILTRO_COTIZACION.map((e) => ({
                  valor: e,
                  etiqueta: ETIQUETA_ESTADO_COTIZACION[e],
                  conteo: conteo[e],
                })),
              ]}
            />
            {verEquipo ? (
              <FiltroVendedor
                vendedores={vendedores}
                valor={vendedorId}
                onChange={setVendedorId}
              />
            ) : null}
          </BarraFiltros>
          <DataTable
            columnas={columnas}
            datos={filtradas}
            cargando={cargando}
            idDeFila={(c) => c.id}
            busqueda={{ marcador: "Buscar por folio, cliente o vendedor" }}
            exportar={{ nombreArchivo: "cotizaciones" }}
            onFilaClick={(c) => router.push(`/ventas/cotizaciones/${c.id}`)}
            filtrosActivos={hayFiltros}
            onLimpiarFiltros={limpiarFiltros}
            ocultarEnMovil={["vendedor", "fecha"]}
            vacio={
              <EmptyState
                icono={FileText}
                titulo="Todavía no hay cotizaciones"
                descripcion="Arma la primera con productos del catálogo y envíala a tu cliente."
                accion={puedeCrear ? botonNueva : undefined}
              />
            }
          />
        </div>
      )}

      {vendedorInicial ? (
        <DialogoCotizacion
          abierto={creando || abiertoConCliente}
          onAbiertoChange={(abrir) => {
            setCreando(abrir);
            if (!abrir) setInicialCerrado(true);
          }}
          clienteIdInicial={abiertoConCliente ? clienteDePartida : undefined}
          clientes={clientes.datos.filter((c) => c.activo)}
          prospectos={visiblesPara(prospectos.datos, usuarioId, verEquipo).filter(
            prospectoActivo,
          )}
          productos={productosVendibles(productos.datos)}
          vendedores={vendedores}
          vendedorPorOmision={vendedorInicial}
          puedeElegirVendedor={verEquipo}
          hoy={hoy}
          onGuardada={(cotizacion) =>
            router.push(`/ventas/cotizaciones/${cotizacion.id}`)
          }
        />
      ) : null}
    </>
  );
}
