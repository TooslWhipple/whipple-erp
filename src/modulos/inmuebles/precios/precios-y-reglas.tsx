"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";

import {
  DataTable,
  DialogoConfirmar,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SegmentedControl,
  SelectorBuscable,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  repoCambiosDePrecio,
  repoContratos,
  repoLocales,
  repoPlazas,
} from "../datos/repositorios";
import { fijarReglaLocal, fijarReglaPlaza, volverAHeredar } from "../datos/servicios";
import { ETIQUETA_ESTATUS_LOCAL } from "../dominio/ocupacion";
import {
  ETIQUETA_ORIGEN_REGLA,
  describirIncremento,
  describirRegla,
} from "../dominio/precios";
import { ETIQUETA_RANGO_RENTA, TONO_RANGO_RENTA } from "../dominio/rentas";
import type { Local, Plaza, ReglaActualizacion } from "../dominio/tipos";
import {
  filasCambiosPendientes,
  filasCambiosResueltos,
  filasLocalesPrecios,
  filasPlazasReglas,
  reportePrecios,
  resumenReporte,
  type FilaLocalPrecio,
  type FilaPlazaReglas,
} from "./agregados";
import { BandejaDeCambios } from "./bandeja-de-cambios";
import { DialogoMeta, DialogoPrecioLista, DialogoPrecioMinimo } from "./dialogos-precio";
import { EditorRegla } from "./editor-regla";
import { HistorialDeCambios } from "./historial-de-cambios";
import { ReporteContraMinimo } from "./reporte-contra-minimo";

type Vista = "locales" | "cambios" | "historial" | "reporte";

const VISTAS: readonly { valor: Vista; etiqueta: string }[] = [
  { valor: "locales", etiqueta: "Locales" },
  { valor: "cambios", etiqueta: "Cambios por aprobar" },
  { valor: "historial", etiqueta: "Historial de cambios" },
  { valor: "reporte", etiqueta: "Precios contra mínimo" },
];

/** El diálogo abierto guarda solo ids: el registro se lee fresco de las listas. */
type Edicion =
  | { tipo: "lista" | "minimo" | "reglaLocal" | "heredar"; localId: string }
  | { tipo: "reglaPlaza" | "meta"; plazaId: string };

const TODAS_LAS_PLAZAS = "";

/**
 * Precios y reglas: precio de lista, mínimo y regla de cada local, la regla
 * por omisión y la meta de cada plaza, los cambios anuales por aprobar y el
 * reporte de precios contra mínimo, más el historial de los cambios ya resueltos.
 * Cada acción respeta su permiso (decisión 7).
 */
export function PantallaPreciosYReglas() {
  const clienteConsultas = useQueryClient();
  const plazas = useLista(repoPlazas);
  const locales = useLista(repoLocales);
  const contratos = useLista(repoContratos);
  const cambios = useLista(repoCambiosDePrecio);
  const usuarios = useLista(repoUsuarios);
  const puedeEditar = usePermiso("inmuebles.precios.editar");
  const [vista, setVista] = useState<Vista>("locales");
  const [plazaId, setPlazaId] = useState<string>(TODAS_LAS_PLAZAS);
  const [edicion, setEdicion] = useState<Edicion | null>(null);

  const listas = [plazas, locales, contratos, cambios, usuarios];
  const error = listas.find((l) => l.error)?.error ?? null;
  const cargando = listas.some((l) => l.cargando);

  const fechaHoy = hoy();
  const modelo = useMemo(() => {
    const reporte = reportePrecios(
      plazas.datos,
      locales.datos,
      contratos.datos,
      fechaHoy,
    );
    return {
      locales: filasLocalesPrecios(
        plazas.datos,
        locales.datos,
        contratos.datos,
        fechaHoy,
      ),
      cambios: filasCambiosPendientes(cambios.datos, locales.datos, plazas.datos),
      resueltos: filasCambiosResueltos(
        cambios.datos,
        locales.datos,
        plazas.datos,
        new Map(usuarios.datos.map((u) => [u.id, u.nombre])),
      ),
      reglas: filasPlazasReglas(plazas.datos, locales.datos, contratos.datos, fechaHoy),
      reporte,
      resumen: resumenReporte(reporte),
    };
  }, [
    plazas.datos,
    locales.datos,
    contratos.datos,
    cambios.datos,
    usuarios.datos,
    fechaHoy,
  ]);

  const plazaVigente = plazas.datos.some((p) => p.id === plazaId)
    ? plazaId
    : TODAS_LAS_PLAZAS;
  const filasLocales =
    plazaVigente === TODAS_LAS_PLAZAS
      ? modelo.locales
      : modelo.locales.filter((f) => f.plaza.id === plazaVigente);
  const margenListaPromedio =
    modelo.locales.length === 0
      ? 0
      : modelo.locales.reduce((s, f) => s + f.margenLista, 0) / modelo.locales.length;

  const localEditado: Local | undefined =
    edicion && "localId" in edicion
      ? locales.datos.find((l) => l.id === edicion.localId)
      : undefined;
  const plazaEditada: Plaza | undefined =
    edicion && "plazaId" in edicion
      ? plazas.datos.find((p) => p.id === edicion.plazaId)
      : undefined;
  const cerrar = (abierto: boolean) => {
    if (!abierto) setEdicion(null);
  };

  const reglaLocal = useMutacion({
    ejecutar: (entrada: { id: string; regla: ReglaActualizacion }) =>
      fijarReglaLocal(entrada.id, entrada.regla),
    exito: (local) => `El local ${local.codigo} tiene ahora regla propia.`,
  });
  const reglaPlaza = useMutacion({
    ejecutar: (entrada: { id: string; regla: ReglaActualizacion }) =>
      fijarReglaPlaza(entrada.id, entrada.regla),
    exito: ({ plaza, localesActualizados }) =>
      `Regla de ${plaza.nombre} guardada; la heredan ${localesActualizados} locales.`,
  });
  const heredar = useMutacion({
    ejecutar: volverAHeredar,
    exito: (local) => `El local ${local.codigo} vuelve a heredar la regla de su plaza.`,
  });

  const columnasReglas: ColumnDef<FilaPlazaReglas>[] = [
    {
      id: "plaza",
      header: "Plaza",
      accessorFn: (f) => f.plaza.nombre,
      cell: ({ row }) => (
        <span className="font-medium text-texto">{row.original.plaza.nombre}</span>
      ),
    },
    {
      id: "regla",
      header: "Regla por omisión",
      accessorFn: (f) => describirRegla(f.plaza.reglaDefault),
    },
    {
      id: "herencia",
      header: "Heredan / propia",
      accessorFn: (f) => `${f.heredan} / ${f.propias}`,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatNumero(row.original.heredan)} / {formatNumero(row.original.propias)}
        </span>
      ),
    },
    {
      id: "cumplimiento",
      header: "Cumplimiento contra meta",
      accessorFn: (f) => f.cumplimiento.cumplimientoPct,
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-2">
          <span className="tabular-nums">
            {formatPorcentaje(row.original.cumplimiento.cumplimientoPct / 100)} de{" "}
            {formatPorcentaje(row.original.plaza.metaCumplimientoPct / 100, 0)}
          </span>
          <StatusChip
            tono={row.original.enMeta ? "verde" : "ambar"}
            etiqueta={row.original.enMeta ? "En meta" : "Bajo la meta"}
          />
        </span>
      ),
      meta: {
        etiquetaCsv: "Cumplimiento",
        valorCsv: (f) => formatPorcentaje(f.cumplimiento.cumplimientoPct / 100),
      },
    },
    ...(puedeEditar
      ? [
          {
            id: "acciones",
            header: () => <span className="sr-only">Acciones</span>,
            enableSorting: false,
            cell: ({ row }: { row: { original: FilaPlazaReglas } }) => (
              <div className="flex justify-end gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setEdicion({ tipo: "reglaPlaza", plazaId: row.original.plaza.id })
                  }
                >
                  Regla
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setEdicion({ tipo: "meta", plazaId: row.original.plaza.id })
                  }
                >
                  Meta
                </Button>
              </div>
            ),
          } satisfies ColumnDef<FilaPlazaReglas>,
        ]
      : []),
  ];

  const columnasLocales: ColumnDef<FilaLocalPrecio>[] = [
    {
      id: "local",
      header: "Local",
      accessorFn: (f) => `${f.local.codigo} ${f.plaza.nombre}`,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="font-mono font-medium">{row.original.local.codigo}</span>
          <span className="truncate text-xs text-texto-secundario">
            {row.original.plaza.nombre} ·{" "}
            {ETIQUETA_ESTATUS_LOCAL[row.original.local.estatus]}
          </span>
        </span>
      ),
      meta: { etiquetaCsv: "Local", valorCsv: (f) => f.local.codigo },
    },
    {
      id: "lista",
      header: "Lista",
      accessorFn: (f) => f.local.precioVigente,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "minimo",
      header: "Mínimo",
      accessorFn: (f) => f.local.precioMinimo,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "margen",
      header: "Margen",
      accessorFn: (f) => f.margenLista,
      cell: ({ getValue }) => (
        <span className="tabular-nums">{formatPorcentaje(getValue<number>())}</span>
      ),
      meta: { alinear: "derecha", valorCsv: (f) => formatPorcentaje(f.margenLista) },
    },
    {
      id: "renta",
      header: "Renta contra mínimo",
      accessorFn: (f) => (f.renta ? ETIQUETA_RANGO_RENTA[f.renta.rango] : ""),
      cell: ({ row }) =>
        row.original.renta ? (
          <StatusChip
            tono={TONO_RANGO_RENTA[row.original.renta.rango]}
            etiqueta={`${formatPorcentaje(row.original.renta.diferenciaPct / 100)} · ${ETIQUETA_RANGO_RENTA[row.original.renta.rango]}`}
          />
        ) : (
          <span className="text-xs text-texto-terciario">Sin rentar</span>
        ),
    },
    {
      id: "regla",
      header: "Regla",
      accessorFn: (f) =>
        `${describirIncremento(f.local.regla)} (${ETIQUETA_ORIGEN_REGLA[f.local.origenRegla]})`,
      cell: ({ row }) => (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span>{describirIncremento(row.original.local.regla)}</span>
          <StatusChip
            tono={row.original.local.origenRegla === "HEREDADA" ? "neutro" : "azul"}
            etiqueta={
              row.original.local.origenRegla === "HEREDADA" ? "Heredada" : "Propia"
            }
          />
        </span>
      ),
    },
    ...(puedeEditar
      ? [
          {
            id: "acciones",
            header: () => <span className="sr-only">Acciones</span>,
            enableSorting: false,
            cell: ({ row }: { row: { original: FilaLocalPrecio } }) => {
              const localId = row.original.local.id;
              return (
                <div className="flex justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEdicion({ tipo: "lista", localId })}
                  >
                    Lista
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEdicion({ tipo: "minimo", localId })}
                  >
                    Mínimo
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEdicion({ tipo: "reglaLocal", localId })}
                  >
                    Regla
                  </Button>
                  {row.original.local.origenRegla === "PERSONALIZADA" ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEdicion({ tipo: "heredar", localId })}
                    >
                      Heredar
                    </Button>
                  ) : null}
                </div>
              );
            },
          } satisfies ColumnDef<FilaLocalPrecio>,
        ]
      : []),
  ];

  const opcionesPlaza = [
    { valor: TODAS_LAS_PLAZAS, etiqueta: "Todas las plazas" },
    ...plazas.datos.map((p) => ({
      valor: p.id,
      etiqueta: p.nombre,
      descripcion: p.ciudad,
    })),
  ];

  return (
    <>
      <PageHeader
        titulo="Precios y reglas"
        descripcion="Precio de lista, mínimo autorizado y regla de actualización de cada local."
        acciones={
          // Cuatro vistas no caben a 390 px: el control se desplaza dentro de su caja.
          <div className="max-w-full overflow-x-auto">
            <SegmentedControl<Vista>
              etiqueta="Vista de precios"
              opciones={VISTAS}
              valor={vista}
              onChange={setVista}
            />
          </div>
        }
      />

      <KpiRow>
        <KpiCard
          etiqueta="Locales"
          valor={formatNumero(modelo.locales.length)}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Lista sobre mínimo"
          valor={formatPorcentaje(margenListaPromedio)}
          subtexto="margen promedio de la lista"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Renta sobre mínimo"
          valor={formatPorcentaje(modelo.resumen.margenGlobal)}
          subtexto={`${formatNumero(modelo.resumen.ajustados)} locales ajustados`}
          tono={modelo.resumen.ajustados > 0 ? "alerta" : "neutro"}
          cargando={cargando}
          onClick={() => setVista("reporte")}
          activo={vista === "reporte"}
        />
        <KpiCard
          etiqueta="Cambios por aprobar"
          valor={formatNumero(modelo.cambios.length)}
          cargando={cargando}
          onClick={() => setVista("cambios")}
          activo={vista === "cambios"}
        />
      </KpiRow>

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : vista === "locales" ? (
        <div className="flex flex-col gap-6">
          <SectionCard titulo="Reglas y meta por plaza" sinPadding>
            <DataTable
              columnas={columnasReglas}
              datos={modelo.reglas}
              cargando={cargando}
              idDeFila={(f) => f.plaza.id}
              exportar={{ nombreArchivo: "reglas-por-plaza" }}
              ocultarEnMovil={["herencia"]}
            />
          </SectionCard>
          <SectionCard
            titulo="Locales"
            sinPadding
            extra={
              <div className="w-64">
                <SelectorBuscable
                  id="precios-plaza"
                  opciones={opcionesPlaza}
                  valor={plazaVigente}
                  onChange={setPlazaId}
                  marcador="Todas las plazas"
                />
              </div>
            }
          >
            <DataTable
              columnas={columnasLocales}
              datos={filasLocales}
              cargando={cargando}
              idDeFila={(f) => f.local.id}
              busqueda={{ marcador: "Buscar local o plaza" }}
              exportar={{ nombreArchivo: "precios-por-local" }}
              filtrosActivos={plazaVigente !== TODAS_LAS_PLAZAS}
              onLimpiarFiltros={() => setPlazaId(TODAS_LAS_PLAZAS)}
              ocultarEnMovil={["minimo", "regla"]}
            />
          </SectionCard>
        </div>
      ) : vista === "cambios" ? (
        <BandejaDeCambios filas={modelo.cambios} cargando={cargando} />
      ) : vista === "historial" ? (
        <SectionCard titulo="Historial de cambios" sinPadding>
          <HistorialDeCambios filas={modelo.resueltos} cargando={cargando} />
        </SectionCard>
      ) : (
        <ReporteContraMinimo filas={modelo.reporte} cargando={cargando} />
      )}

      {localEditado && edicion?.tipo === "lista" ? (
        <DialogoPrecioLista
          key={localEditado.id}
          local={localEditado}
          abierto
          onAbiertoChange={cerrar}
        />
      ) : null}
      {localEditado && edicion?.tipo === "minimo" ? (
        <DialogoPrecioMinimo
          key={localEditado.id}
          local={localEditado}
          abierto
          onAbiertoChange={cerrar}
        />
      ) : null}
      {localEditado && edicion?.tipo === "reglaLocal" ? (
        <EditorRegla
          key={localEditado.id}
          titulo={`Regla propia del local ${localEditado.codigo}`}
          descripcion="Al guardarla, el local deja de heredar la regla de su plaza hasta que vuelvas a heredarla."
          regla={localEditado.regla}
          abierto
          onAbiertoChange={cerrar}
          pendiente={reglaLocal.pendiente}
          onGuardar={async (regla) =>
            (await reglaLocal.ejecutar({ id: localEditado.id, regla })).ok
          }
        />
      ) : null}
      {plazaEditada && edicion?.tipo === "reglaPlaza" ? (
        <EditorRegla
          key={plazaEditada.id}
          titulo={`Regla por omisión de ${plazaEditada.nombre}`}
          descripcion="La heredan los locales sin regla propia; los que tienen la suya no cambian."
          regla={plazaEditada.reglaDefault}
          abierto
          onAbiertoChange={cerrar}
          pendiente={reglaPlaza.pendiente}
          onGuardar={async (regla) =>
            (await reglaPlaza.ejecutar({ id: plazaEditada.id, regla })).ok
          }
        />
      ) : null}
      {plazaEditada && edicion?.tipo === "meta" ? (
        <DialogoMeta
          key={plazaEditada.id}
          plaza={plazaEditada}
          abierto
          onAbiertoChange={cerrar}
        />
      ) : null}
      {localEditado && edicion?.tipo === "heredar" ? (
        <DialogoConfirmar
          key={localEditado.id}
          abierto
          onAbiertoChange={cerrar}
          titulo="Volver a heredar la regla de la plaza"
          descripcion={`El local ${localEditado.codigo} deja su regla propia y toma la de su plaza, con su mismo calendario.`}
          textoConfirmar="Heredar"
          onConfirmar={async () => {
            if ((await heredar.ejecutar(localEditado.id)).ok) setEdicion(null);
          }}
        />
      ) : null}
    </>
  );
}
