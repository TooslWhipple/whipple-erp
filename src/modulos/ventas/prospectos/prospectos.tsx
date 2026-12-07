"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { SearchX, UserPlus, Users } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SegmentedControl,
  SoloConPermiso,
  StatusChip,
  TableroKanban,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import {
  formatFecha,
  formatMonedaCompacta,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { FiltroVendedor, useAlcanceVentas } from "../comun/piezas";
import { repoProspectos } from "../datos/repositorios";
import {
  ETIQUETA_ETAPA,
  ETIQUETA_ORIGEN,
  ETIQUETA_TEMPERATURA,
  ORIGENES_PROSPECTO,
  TONO_ETAPA,
  TONO_TEMPERATURA,
  diasSinContacto,
  fechaUltimoContacto,
  temperaturaProspecto,
} from "../dominio/prospectos";
import type { Prospecto } from "../dominio/tipos";
import { vendedorPorOmision } from "../dominio/visibilidad";
import {
  CUALQUIER_ORIGEN,
  FILTRO_INICIAL,
  columnasTablero,
  filtrarProspectos,
  kpisProspectos,
  type FiltroProspectos,
} from "./agregados";
import { DialogoProspecto } from "./dialogo-prospecto";
import { PanelProspecto } from "./panel-prospecto";
import { TarjetaProspecto } from "./tarjeta-prospecto";

type Vista = "tablero" | "lista";

/** Pantalla de Prospectos: tablero por etapa o lista, indicadores, filtros e inspector. */
export function PantallaProspectos() {
  const prospectos = useLista(repoProspectos);
  const usuarios = useLista(repoUsuarios);
  const clientes = useLista(repoClientes);
  const clienteConsultas = useQueryClient();
  const { usuarioId, verEquipo } = useAlcanceVentas();
  const puedeCrear = usePermiso("ventas.prospectos.crear");
  const hoy = hoyReal();

  const [vista, setVista] = useState<Vista>("tablero");
  const [filtro, setFiltro] = useState<FiltroProspectos>(FILTRO_INICIAL);
  const [creando, setCreando] = useState(false);
  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    null,
  );

  const nombreUsuario = useMemo(
    () => new Map(usuarios.datos.map((u) => [u.id, u.nombre])),
    [usuarios.datos],
  );
  const vendedores = useMemo(
    () => usuarios.datos.filter((u) => u.esVendedor),
    [usuarios.datos],
  );
  const vendedorInicial = vendedorPorOmision(vendedores, usuarioId);
  const alcance = useMemo(() => ({ usuarioId, verEquipo }), [usuarioId, verEquipo]);
  const visibles = useMemo(
    () => filtrarProspectos(prospectos.datos, alcance, FILTRO_INICIAL),
    [prospectos.datos, alcance],
  );
  const filtrados = useMemo(
    () => filtrarProspectos(prospectos.datos, alcance, filtro),
    [prospectos.datos, alcance, filtro],
  );
  const kpis = kpisProspectos(filtrados, hoy);
  const hayFiltros =
    filtro.vendedorId !== FILTRO_INICIAL.vendedorId || filtro.origen !== CUALQUIER_ORIGEN;
  const seleccionado = inspector
    ? prospectos.datos.find((p) => p.id === inspector.id)
    : undefined;

  const error = prospectos.error ?? usuarios.error ?? clientes.error;
  const cargando = prospectos.cargando || usuarios.cargando || clientes.cargando;

  function limpiarFiltros() {
    setFiltro(FILTRO_INICIAL);
  }

  function abrir(prospecto: Prospecto) {
    setInspector({ id: prospecto.id, abierto: true });
  }

  const botonNuevo = (
    <Button onClick={() => setCreando(true)}>
      <UserPlus aria-hidden />
      Nuevo prospecto
    </Button>
  );

  const columnas: ColumnDef<Prospecto>[] = [
    {
      id: "empresa",
      header: "Empresa",
      accessorFn: (p) => `${p.empresa} ${p.contacto}`,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-medium text-texto">{row.original.empresa}</span>
          <span className="shrink-0 truncate text-xs text-texto-secundario">
            {row.original.contacto}
          </span>
        </div>
      ),
      meta: { etiquetaCsv: "Empresa", valorCsv: (p) => p.empresa },
    },
    {
      id: "etapa",
      header: "Etapa",
      accessorFn: (p) => ETIQUETA_ETAPA[p.etapa],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ETAPA[row.original.etapa]}
          etiqueta={ETIQUETA_ETAPA[row.original.etapa]}
        />
      ),
    },
    {
      id: "valor",
      header: "Valor estimado",
      accessorFn: (p) => p.valorEstimado,
      cell: ({ row }) => <MoneyAmount valor={row.original.valorEstimado} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "vendedor",
      header: "Vendedor",
      accessorFn: (p) => nombreUsuario.get(p.vendedorId) ?? "",
    },
    {
      id: "origen",
      header: "Origen",
      accessorFn: (p) => ETIQUETA_ORIGEN[p.origen],
    },
    {
      id: "contacto",
      header: "Último contacto",
      accessorFn: (p) => fechaUltimoContacto(p),
      cell: ({ row }) => {
        const temperatura = temperaturaProspecto(diasSinContacto(row.original, hoy));
        return (
          <div className="flex items-center gap-2">
            <span className="tabular-nums">
              {formatFecha(fechaUltimoContacto(row.original))}
            </span>
            {temperatura ? (
              <StatusChip
                tono={TONO_TEMPERATURA[temperatura]}
                etiqueta={ETIQUETA_TEMPERATURA[temperatura]}
              />
            ) : null}
          </div>
        );
      },
    },
  ];

  function contenido() {
    if (vista === "lista") {
      return (
        <DataTable
          columnas={columnas}
          datos={filtrados}
          cargando={cargando}
          idDeFila={(p) => p.id}
          busqueda={{ marcador: "Buscar por empresa o contacto" }}
          exportar={{ nombreArchivo: "prospectos" }}
          onFilaClick={abrir}
          filaActivaId={inspector?.abierto ? inspector.id : undefined}
          filtrosActivos={hayFiltros}
          onLimpiarFiltros={limpiarFiltros}
          ocultarEnMovil={["vendedor", "origen", "contacto"]}
          vacio={
            <EmptyState
              icono={Users}
              titulo="Todavía no hay prospectos"
              descripcion="Registra a las empresas con las que estás en pláticas para seguirlas hasta el cierre."
              accion={puedeCrear ? botonNuevo : undefined}
            />
          }
        />
      );
    }
    if (cargando) {
      return (
        <div aria-busy className="flex gap-3 overflow-hidden">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-80 w-72 shrink-0 rounded-lg" />
          ))}
        </div>
      );
    }
    if (visibles.length === 0) {
      return (
        <div className="rounded-lg border border-borde bg-superficie">
          <EmptyState
            icono={Users}
            titulo="Todavía no hay prospectos"
            descripcion="Registra a las empresas con las que estás en pláticas para seguirlas hasta el cierre."
            accion={puedeCrear ? botonNuevo : undefined}
          />
        </div>
      );
    }
    if (filtrados.length === 0) {
      return (
        <div className="rounded-lg border border-borde bg-superficie">
          <EmptyState
            icono={SearchX}
            titulo="Sin resultados con estos filtros"
            accion={
              <Button variant="outline" onClick={limpiarFiltros}>
                Limpiar filtros
              </Button>
            }
          />
        </div>
      );
    }
    return (
      <TableroKanban
        etiqueta="Prospectos por etapa"
        columnas={columnasTablero(filtrados).map((columna) => ({
          id: columna.id,
          titulo: `${columna.titulo} · ${formatMonedaCompacta(columna.valor)}`,
          items: columna.items,
        }))}
        clave={(p) => p.id}
        vacio="Sin prospectos en esta etapa"
        renderTarjeta={(p) => (
          <TarjetaProspecto
            prospecto={p}
            hoy={hoy}
            nombreVendedor={nombreUsuario.get(p.vendedorId)}
            onAbrir={() => abrir(p)}
          />
        )}
      />
    );
  }

  return (
    <>
      <PageHeader
        titulo="Prospectos"
        conteo={visibles.length}
        descripcion={
          verEquipo
            ? "El embudo comercial del equipo, de la primera llamada al cierre."
            : "Tu embudo comercial, de la primera llamada al cierre."
        }
        acciones={
          <SoloConPermiso permiso="ventas.prospectos.crear">{botonNuevo}</SoloConPermiso>
        }
      />

      <KpiRow>
        <KpiCard
          etiqueta="Abiertos"
          valor={formatNumero(kpis.abiertos)}
          subtexto="sin ganar ni perder"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Valor del embudo"
          valor={formatMonedaCompacta(kpis.valorEmbudo)}
          subtexto="estimado de los abiertos"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Ganados del mes"
          valor={formatNumero(kpis.ganadosDelMes)}
          subtexto="por fecha de cierre"
          tono={kpis.ganadosDelMes > 0 ? "positivo" : "neutro"}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Tasa de cierre"
          valor={kpis.tasaCierre === null ? "—" : formatPorcentaje(kpis.tasaCierre, 0)}
          subtexto={
            kpis.tasaCierre === null ? "Sin cierres todavía" : "ganados entre cerrados"
          }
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
            <SegmentedControl<Vista>
              etiqueta="Vista"
              valor={vista}
              onChange={setVista}
              opciones={[
                { valor: "tablero", etiqueta: "Tablero" },
                { valor: "lista", etiqueta: "Lista" },
              ]}
            />
            {verEquipo ? (
              <FiltroVendedor
                vendedores={vendedores}
                valor={filtro.vendedorId}
                onChange={(vendedorId) =>
                  setFiltro((actual) => ({ ...actual, vendedorId }))
                }
              />
            ) : null}
            <Select
              items={{ [CUALQUIER_ORIGEN]: "Todos los orígenes", ...ETIQUETA_ORIGEN }}
              value={filtro.origen}
              onValueChange={(origen) =>
                setFiltro((actual) => ({
                  ...actual,
                  origen: (origen ?? CUALQUIER_ORIGEN) as FiltroProspectos["origen"],
                }))
              }
            >
              <SelectTrigger size="sm" aria-label="Filtrar por origen" className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={CUALQUIER_ORIGEN}>Todos los orígenes</SelectItem>
                {ORIGENES_PROSPECTO.map((origen) => (
                  <SelectItem key={origen} value={origen}>
                    {ETIQUETA_ORIGEN[origen]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </BarraFiltros>
          {contenido()}
        </div>
      )}

      {vendedorInicial ? (
        <>
          <PanelProspecto
            abierto={inspector?.abierto ?? false}
            onCerrar={() =>
              setInspector((actual) => actual && { ...actual, abierto: false })
            }
            prospecto={seleccionado}
            hoy={hoy}
            nombreVendedor={
              seleccionado ? nombreUsuario.get(seleccionado.vendedorId) : undefined
            }
            nombreCliente={
              seleccionado?.clienteId
                ? clientes.datos.find((c) => c.id === seleccionado.clienteId)?.nombre
                : undefined
            }
            vendedores={vendedores}
            vendedorPorOmision={vendedorInicial}
            verEquipo={verEquipo}
          />
          <DialogoProspecto
            abierto={creando}
            onAbiertoChange={setCreando}
            vendedores={vendedores}
            vendedorPorOmision={vendedorInicial}
            puedeElegirVendedor={verEquipo}
          />
        </>
      ) : null}
    </>
  );
}
