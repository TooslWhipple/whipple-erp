"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Headset, Plus } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  PillsFiltro,
  SectionCard,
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
import { repoClientes } from "@/modulos/catalogos";
import { repoCuentasPorCobrar } from "@/modulos/finanzas";
import { repoOrdenes } from "@/modulos/mantenimiento";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { ahora as ahoraReal } from "@/nucleo/fechas";
import { formatNumero, formatPorcentaje, haceCuanto } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";

import { repoLocales, repoPlazas } from "../../datos/repositorios";
import {
  ESTATUS_DE_CASO,
  ETIQUETA_ESTADO_DE_META,
  ETIQUETA_ESTATUS_DE_CASO,
  ETIQUETA_PRIORIDAD_DE_CASO,
  ETIQUETA_TIPO_DE_CASO,
  PRIORIDADES_DE_CASO,
  TIPOS_DE_CASO,
  TONO_ESTADO_DE_META,
  TONO_PRIORIDAD_DE_CASO,
  TONO_ESTATUS_DE_CASO,
  estadoDeMeta,
  indicadoresDeCasos,
} from "../dominio/casos";
import type { CasoDeServicio } from "../dominio/tipos";
import { repoCasosDeServicio } from "../datos/repositorios";
import {
  SIN_FILTROS,
  TODAS,
  filtrarCasos,
  hayFiltros,
  ordenarPorMeta,
  type FiltrosDeCasos,
} from "./agregados";
import { DialogoCaso } from "./dialogo-caso";
import { PanelCaso, type NombresDeCaso } from "./panel-caso";

/** Un filtro compacto de lista con la opción «todas» (valor `TODAS`). */
function FiltroLista({
  id,
  etiqueta,
  todas,
  opciones,
  valor,
  onChange,
}: {
  id: string;
  etiqueta: string;
  todas: string;
  opciones: readonly { valor: string; etiqueta: string }[];
  valor: string;
  onChange: (valor: string) => void;
}) {
  const items: Record<string, string> = Object.fromEntries([
    [TODAS, todas],
    ...opciones.map((opcion) => [opcion.valor, opcion.etiqueta]),
  ]);
  return (
    <div className="flex items-center gap-2 py-1.5">
      <label htmlFor={id} className="text-xs text-texto-secundario">
        {etiqueta}
      </label>
      <Select
        items={items}
        value={valor}
        onValueChange={(nuevo) => onChange(nuevo === null ? TODAS : String(nuevo))}
      >
        <SelectTrigger id={id} className="w-44" size="sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={TODAS}>{todas}</SelectItem>
          {opciones.map((opcion) => (
            <SelectItem key={opcion.valor} value={opcion.valor}>
              {opcion.etiqueta}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function BotonNuevoCaso({ onClick }: { onClick: () => void }) {
  return (
    <SoloConPermiso permiso="inmuebles.casos.crear">
      <Button onClick={onClick}>
        <Plus aria-hidden />
        Nuevo caso
      </Button>
    </SoloConPermiso>
  );
}

/**
 * Servicio a clientes (sub-plan 12, decisiones 10 a 12): los casos de los
 * locatarios con su meta de primera respuesta, ordenados por lo que urge, y su
 * atención hasta el cierre con calificación o el escalamiento a mantenimiento.
 */
export function PantallaServicioAClientes() {
  const clienteConsultas = useQueryClient();
  const ahora = ahoraReal();
  const casos = useLista(repoCasosDeServicio);
  const plazas = useLista(repoPlazas);
  const locales = useLista(repoLocales);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const ordenes = useLista(repoOrdenes);
  const cuentas = useLista(repoCuentasPorCobrar);
  const consultas = [casos, plazas, locales, clientes, usuarios, ordenes, cuentas];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const [filtros, setFiltros] = useState<FiltrosDeCasos>(SIN_FILTROS);
  const [seleccionadoId, setSeleccionadoId] = useState<string | undefined>(undefined);
  const [nuevo, setNuevo] = useState(false);

  const nombreDeCliente = useMemo(
    () => new Map(clientes.datos.map((cliente) => [cliente.id, cliente.nombre])),
    [clientes.datos],
  );
  const nombreDePlaza = useMemo(
    () => new Map(plazas.datos.map((plaza) => [plaza.id, plaza.nombre])),
    [plazas.datos],
  );
  const codigoDeLocal = useMemo(
    () => new Map(locales.datos.map((local) => [local.id, local.codigo])),
    [locales.datos],
  );
  const nombreDeUsuario = useMemo(
    () => new Map(usuarios.datos.map((usuario) => [usuario.id, usuario.nombre])),
    [usuarios.datos],
  );

  const ubicacionDe = (caso: CasoDeServicio) => {
    const plaza = nombreDePlaza.get(caso.plazaId) ?? caso.plazaId;
    return caso.localId === undefined
      ? plaza
      : `${plaza} · Local ${codigoDeLocal.get(caso.localId) ?? caso.localId}`;
  };

  const visibles = ordenarPorMeta(filtrarCasos(casos.datos, filtros), ahora);
  const indicadores = indicadoresDeCasos(casos.datos, ahora);
  const seleccionado = casos.datos.find((caso) => caso.id === seleccionadoId);
  const nombres: NombresDeCaso | undefined = seleccionado
    ? {
        locatario: nombreDeCliente.get(seleccionado.clienteId) ?? seleccionado.clienteId,
        ubicacion: ubicacionDe(seleccionado),
        folioOrden: ordenes.datos.find((orden) => orden.id === seleccionado.ordenId)
          ?.folio,
        folioCuenta: cuentas.datos.find((cuenta) => cuenta.id === seleccionado.cuentaId)
          ?.folio,
        usuarios: nombreDeUsuario,
      }
    : undefined;

  const cambiar = (cambios: Partial<FiltrosDeCasos>) =>
    setFiltros((actuales) => ({ ...actuales, ...cambios }));

  const columnas: ColumnDef<CasoDeServicio>[] = [
    {
      id: "folio",
      header: "Folio",
      accessorFn: (caso) => caso.folio,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
    },
    {
      id: "locatario",
      header: "Locatario y local",
      accessorFn: (caso) =>
        `${nombreDeCliente.get(caso.clienteId) ?? caso.clienteId} ${ubicacionDe(caso)}`,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">
            {nombreDeCliente.get(row.original.clienteId) ?? row.original.clienteId}
          </span>
          <span className="truncate text-xs text-texto-secundario">
            {ubicacionDe(row.original)}
          </span>
        </span>
      ),
    },
    {
      id: "tipo",
      header: "Tipo",
      accessorFn: (caso) => ETIQUETA_TIPO_DE_CASO[caso.tipo],
    },
    {
      id: "prioridad",
      header: "Prioridad",
      accessorFn: (caso) => ETIQUETA_PRIORIDAD_DE_CASO[caso.prioridad],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_PRIORIDAD_DE_CASO[row.original.prioridad]}
          etiqueta={ETIQUETA_PRIORIDAD_DE_CASO[row.original.prioridad]}
        />
      ),
    },
    {
      id: "estatus",
      header: "Estatus",
      accessorFn: (caso) => ETIQUETA_ESTATUS_DE_CASO[caso.estatus],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTATUS_DE_CASO[row.original.estatus]}
          etiqueta={ETIQUETA_ESTATUS_DE_CASO[row.original.estatus]}
        />
      ),
    },
    {
      id: "meta",
      header: "Primera respuesta",
      accessorFn: (caso) => ETIQUETA_ESTADO_DE_META[estadoDeMeta(caso, ahora)],
      cell: ({ row }) => {
        const meta = estadoDeMeta(row.original, ahora);
        return (
          <StatusChip
            tono={TONO_ESTADO_DE_META[meta]}
            etiqueta={ETIQUETA_ESTADO_DE_META[meta]}
          />
        );
      },
    },
    {
      id: "antiguedad",
      header: "Antigüedad",
      accessorFn: (caso) => caso.abiertoEl,
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-texto-secundario">
          {haceCuanto(row.original.abiertoEl, ahora)}
        </span>
      ),
    },
  ];

  const sinCasos = !cargando && casos.datos.length === 0;

  return (
    <>
      <PageHeader
        titulo="Servicio a clientes"
        conteo={cargando ? undefined : casos.datos.length}
        descripcion="Casos de los locatarios con su meta de primera respuesta; las fallas, fugas y daños se escalan a mantenimiento."
        acciones={<BotonNuevoCaso onClick={() => setNuevo(true)} />}
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : sinCasos ? (
        <EmptyState
          icono={Headset}
          titulo="Sin casos de servicio"
          descripcion="Cuando un locatario reporte una falla o una duda, regístrala aquí."
          accion={<BotonNuevoCaso onClick={() => setNuevo(true)} />}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Abiertos"
              valor={formatNumero(indicadores.abiertos)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Fuera de tiempo"
              valor={formatNumero(indicadores.fueraDeTiempo)}
              tono={indicadores.fueraDeTiempo > 0 ? "peligro" : "neutro"}
              subtexto="Abiertos sin primera respuesta a tiempo"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Primera respuesta en tiempo"
              valor={
                indicadores.enTiempo === null
                  ? "Sin dato"
                  : formatPorcentaje(indicadores.enTiempo)
              }
              subtexto="Últimos 30 días"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Calificación promedio"
              valor={
                indicadores.calificacionPromedio === null
                  ? "Sin dato"
                  : `${formatNumero(Math.round(indicadores.calificacionPromedio * 10) / 10)} de 5`
              }
              subtexto="Últimos 30 días"
              cargando={cargando}
            />
          </KpiRow>
          <SectionCard
            titulo={
              <BarraFiltros
                onLimpiar={
                  hayFiltros(filtros) ? () => setFiltros(SIN_FILTROS) : undefined
                }
              >
                <PillsFiltro<EstatusOTodas>
                  etiqueta="Estatus"
                  valor={filtros.estatus}
                  onChange={(estatus) => cambiar({ estatus })}
                  opciones={[
                    {
                      valor: TODAS,
                      etiqueta: "Todos",
                      conteo: cargando ? undefined : casos.datos.length,
                    },
                    ...ESTATUS_DE_CASO.map((estatus) => ({
                      valor: estatus,
                      etiqueta: ETIQUETA_ESTATUS_DE_CASO[estatus],
                      conteo: cargando
                        ? undefined
                        : casos.datos.filter((caso) => caso.estatus === estatus).length,
                    })),
                  ]}
                />
                <FiltroLista
                  id="casos-plaza"
                  etiqueta="Plaza"
                  todas="Todas las plazas"
                  opciones={plazas.datos.map((plaza) => ({
                    valor: plaza.id,
                    etiqueta: plaza.nombre,
                  }))}
                  valor={filtros.plazaId}
                  onChange={(plazaId) => cambiar({ plazaId })}
                />
                <FiltroLista
                  id="casos-prioridad"
                  etiqueta="Prioridad"
                  todas="Todas"
                  opciones={PRIORIDADES_DE_CASO.map((prioridad) => ({
                    valor: prioridad,
                    etiqueta: ETIQUETA_PRIORIDAD_DE_CASO[prioridad],
                  }))}
                  valor={filtros.prioridad}
                  onChange={(valor) =>
                    cambiar({
                      prioridad: PRIORIDADES_DE_CASO.find((p) => p === valor) ?? TODAS,
                    })
                  }
                />
                <FiltroLista
                  id="casos-tipo"
                  etiqueta="Tipo"
                  todas="Todos"
                  opciones={TIPOS_DE_CASO.map((tipo) => ({
                    valor: tipo,
                    etiqueta: ETIQUETA_TIPO_DE_CASO[tipo],
                  }))}
                  valor={filtros.tipo}
                  onChange={(valor) =>
                    cambiar({ tipo: TIPOS_DE_CASO.find((t) => t === valor) ?? TODAS })
                  }
                />
              </BarraFiltros>
            }
            sinPadding
          >
            <DataTable
              columnas={columnas}
              datos={visibles}
              cargando={cargando}
              tamanoPagina={15}
              busqueda={{ marcador: "Buscar folio, locatario o local" }}
              exportar={{ nombreArchivo: "casos-de-servicio" }}
              idDeFila={(caso) => caso.id}
              filaActivaId={seleccionadoId}
              onFilaClick={(caso) => setSeleccionadoId(caso.id)}
              filtrosActivos={hayFiltros(filtros)}
              onLimpiarFiltros={() => setFiltros(SIN_FILTROS)}
              ocultarEnMovil={["estatus", "meta", "antiguedad"]}
              vacio={
                <EmptyState
                  icono={Headset}
                  titulo="Sin casos con estos filtros"
                  descripcion="Limpia los filtros para ver todos los casos."
                />
              }
            />
          </SectionCard>
        </div>
      )}
      <PanelCaso
        caso={seleccionado}
        nombres={nombres}
        ahora={ahora}
        onCerrar={() => setSeleccionadoId(undefined)}
      />
      <DialogoCaso
        abierto={nuevo}
        onAbiertoChange={setNuevo}
        onAbierto={(caso) => setSeleccionadoId(caso.id)}
      />
    </>
  );
}

type EstatusOTodas = FiltrosDeCasos["estatus"];
