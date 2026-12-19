"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeft, Building2, CalendarClock, Download, MapPinned } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SegmentedControl,
  StatusChip,
} from "@/components/shared";
import { useEsAccesible } from "@/components/layout/use-es-accesible";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { repoClientes } from "@/modulos/catalogos";
import { aCsv, descargarArchivo } from "@/nucleo/csv";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import {
  formatFecha,
  formatMoneda,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  repoCambiosDePrecio,
  repoContratos,
  repoLocales,
  repoPlazas,
} from "../datos/repositorios";
import {
  DIAS_URGENTE,
  ETIQUETA_CATEGORIA,
  ETIQUETA_ESTATUS_PLAZA,
  ETIQUETA_GIRO,
  ETIQUETA_RANGO_OCUPACION,
  TONO_CATEGORIA,
  TONO_ESTATUS_PLAZA,
  proximosVencimientos,
} from "../dominio/ocupacion";
import type { Planta } from "../dominio/tipos";
import { filasPlazas, plantasConLocales, type LocalEnPlano } from "./agregados";
import { FichaLocal } from "./ficha-local";
import { LeyendaPlano, PlanoLocales } from "./plano-locales";

type FilaLocal = LocalEnPlano & { planta: Planta };

const RUTA_MAPA = "/inmuebles/mapa";

/**
 * Descarga la lista de precios de la plaza: cada local con su planta,
 * estatus, área y precio de lista; el mínimo autorizado solo si quien la
 * exporta puede ver precios.
 */
function exportarListaDePrecios(
  nombreArchivo: string,
  filas: readonly FilaLocal[],
  conMinimo: boolean,
): void {
  const encabezados = [
    "Local",
    "Planta",
    "Estatus",
    "Área (m²)",
    "Precio de lista",
    ...(conMinimo ? ["Mínimo autorizado"] : []),
  ];
  const renglones = filas.map((fila) => [
    fila.local.codigo,
    fila.planta.nombre,
    ETIQUETA_CATEGORIA[fila.categoria],
    fila.local.areaM2,
    fila.local.precioVigente,
    ...(conMinimo ? [fila.local.precioMinimo] : []),
  ]);
  descargarArchivo(`${nombreArchivo}.csv`, aCsv(encabezados, renglones));
}

function VolverALista() {
  return (
    <Link href="/inmuebles/plazas" className={buttonVariants({ variant: "outline" })}>
      <ArrowLeft aria-hidden />
      Volver a plazas
    </Link>
  );
}

/**
 * Detalle de una plaza: resumen, plano por planta, lista de locales y próximos
 * vencimientos. Elegir un local fija `?local=` en la dirección (sin saltar al
 * inicio) y abre su ficha en el panel lateral.
 */
export function DetallePlaza({
  plazaId,
  localId,
}: {
  plazaId: string;
  localId?: string;
}) {
  const router = useRouter();
  const clienteConsultas = useQueryClient();
  const plazas = useLista(repoPlazas);
  const locales = useLista(repoLocales);
  const contratos = useLista(repoContratos);
  const cambios = useLista(repoCambiosDePrecio);
  const clientes = useLista(repoClientes);
  const esAccesible = useEsAccesible();
  const puedeVerPrecios = usePermiso("inmuebles.precios.ver");
  const [plantaElegida, setPlantaElegida] = useState<string | null>(null);

  const listas = [plazas, locales, contratos, cambios, clientes];
  const error = listas.find((l) => l.error)?.error ?? null;
  const cargando = listas.some((l) => l.cargando);

  const fechaHoy = hoy();
  const plaza = plazas.datos.find((p) => p.id === plazaId);
  const modelo = useMemo(() => {
    if (!plaza) return null;
    const [fila] = filasPlazas([plaza], locales.datos, contratos.datos, fechaHoy);
    const ids = new Set(fila.locales.map((l) => l.id));
    const suyos = contratos.datos.filter((c) => ids.has(c.localId));
    return {
      fila,
      contratos: suyos,
      plantas: plantasConLocales(plaza, fila.locales, suyos, fechaHoy),
      vencimientos: proximosVencimientos(fila.locales, suyos, fechaHoy),
    };
  }, [plaza, locales.datos, contratos.datos, fechaHoy]);

  if (error) {
    return (
      <EstadoError
        error={error}
        onReintentar={() =>
          void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
        }
      />
    );
  }
  if (cargando) {
    return (
      <div aria-busy className="flex flex-col gap-6">
        <Skeleton className="h-6 w-80" />
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="h-96 w-full rounded-lg" />
      </div>
    );
  }
  if (!plaza || !modelo) {
    return (
      <div className="rounded-lg border border-borde bg-superficie">
        <EmptyState
          icono={Building2}
          titulo="No encontramos esta plaza"
          descripcion="Puede que no exista o que sea de otra sucursal. Revisa la sucursal elegida en la barra superior."
          accion={<VolverALista />}
        />
      </div>
    );
  }

  const { resumen } = modelo.fila;
  const enPlano: FilaLocal[] = modelo.plantas.flatMap((p) =>
    p.locales.map((l) => ({ ...l, planta: p.planta })),
  );
  const elegido = enPlano.find((l) => l.local.id === localId);
  const plantaVisible =
    modelo.plantas.find((p) => p.planta.id === plantaElegida) ??
    modelo.plantas.find((p) => p.planta.id === elegido?.local.plantaId) ??
    modelo.plantas[0];

  function seleccionar(id: string) {
    const local = enPlano.find((l) => l.local.id === id);
    if (local) setPlantaElegida(local.local.plantaId);
    router.replace(`/inmuebles/plazas/${plazaId}?local=${id}`, { scroll: false });
  }

  function cerrarFicha() {
    router.replace(`/inmuebles/plazas/${plazaId}`, { scroll: false });
  }

  const columnas: ColumnDef<FilaLocal>[] = [
    {
      id: "codigo",
      header: "Local",
      accessorFn: (f) => f.local.codigo,
      cell: ({ row }) => (
        <span className="font-mono font-medium">{row.original.local.codigo}</span>
      ),
    },
    {
      id: "planta",
      header: "Planta",
      accessorFn: (f) => f.planta.nombre,
    },
    {
      id: "categoria",
      header: "Estatus",
      accessorFn: (f) => ETIQUETA_CATEGORIA[f.categoria],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_CATEGORIA[row.original.categoria]}
          etiqueta={ETIQUETA_CATEGORIA[row.original.categoria]}
        />
      ),
    },
    {
      id: "negocio",
      header: "Negocio",
      accessorFn: (f) =>
        [f.local.nombreComercial, f.local.giro ? ETIQUETA_GIRO[f.local.giro] : undefined]
          .filter(Boolean)
          .join(" · "),
    },
    {
      id: "area",
      header: "Área (m²)",
      accessorFn: (f) => f.local.areaM2,
      cell: ({ getValue }) => (
        <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "lista",
      header: "Precio de lista",
      accessorFn: (f) => f.local.precioVigente,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
  ];

  return (
    <>
      <PageHeader
        titulo={plaza.nombre}
        descripcion={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {plaza.ciudad}, {plaza.estado}
            </span>
            {plaza.direccion ? (
              <>
                <span aria-hidden>·</span>
                <span>{plaza.direccion}</span>
              </>
            ) : null}
            <StatusChip
              tono={TONO_ESTATUS_PLAZA[plaza.estatus]}
              etiqueta={ETIQUETA_ESTATUS_PLAZA[plaza.estatus]}
            />
          </span>
        }
        acciones={
          <>
            <VolverALista />
            {esAccesible(RUTA_MAPA) ? (
              <Link href={RUTA_MAPA} className={buttonVariants({ variant: "outline" })}>
                <MapPinned aria-hidden />
                Ver en mapa
              </Link>
            ) : null}
            <Button
              variant="outline"
              disabled={enPlano.length === 0}
              onClick={() =>
                exportarListaDePrecios(
                  `lista-de-precios-${plaza.id}`,
                  enPlano,
                  puedeVerPrecios,
                )
              }
            >
              <Download aria-hidden />
              Exportar lista de precios
            </Button>
          </>
        }
      />

      <KpiRow>
        <KpiCard etiqueta="Locales" valor={formatNumero(resumen.total)} />
        <KpiCard
          etiqueta="Ocupación"
          valor={resumen.rango ? formatPorcentaje(resumen.ocupacion, 0) : "—"}
          subtexto={
            resumen.rango
              ? `${ETIQUETA_RANGO_OCUPACION[resumen.rango]} ocupación`
              : "En preventa"
          }
        />
        <KpiCard
          etiqueta="Por colocar"
          valor={formatNumero(resumen.porColocar)}
          subtexto={`${formatNumero(resumen.enCotizacion)} en cotización`}
        />
        <KpiCard
          etiqueta="Por vencer"
          valor={formatNumero(resumen.porVencer)}
          subtexto="contratos a 90 días o vencidos"
        />
        <KpiCard
          etiqueta="Renta por m²"
          valor={
            resumen.rentaPromedioM2 > 0 ? formatMoneda(resumen.rentaPromedioM2) : "—"
          }
          subtexto="de los locales rentados"
        />
      </KpiRow>

      <SectionCard
        titulo="Plano de locales"
        extra={
          modelo.plantas.length > 1 ? (
            <SegmentedControl<string>
              etiqueta="Planta"
              opciones={modelo.plantas.map((p) => ({
                valor: p.planta.id,
                etiqueta: p.planta.nombre,
              }))}
              valor={plantaVisible.planta.id}
              onChange={setPlantaElegida}
            />
          ) : null
        }
      >
        <div className="space-y-3">
          <LeyendaPlano />
          {plantaVisible.locales.length > 0 ? (
            <PlanoLocales
              planta={plantaVisible}
              seleccionadoId={elegido?.local.id ?? null}
              onSeleccionar={seleccionar}
            />
          ) : (
            <EmptyState
              icono={Building2}
              titulo="Esta planta no tiene locales"
              descripcion="Los locales de la plaza aparecen aquí con su estatus."
            />
          )}
        </div>
      </SectionCard>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <SectionCard titulo="Locales" sinPadding>
          <DataTable
            columnas={columnas}
            datos={enPlano}
            idDeFila={(f) => f.local.id}
            filaActivaId={elegido?.local.id}
            onFilaClick={(f) => seleccionar(f.local.id)}
            busqueda={{ marcador: "Buscar local o negocio" }}
            exportar={{ nombreArchivo: `locales-${plaza.id}` }}
            ocultarEnMovil={["planta", "area"]}
          />
        </SectionCard>
        <SectionCard titulo="Próximos vencimientos">
          {modelo.vencimientos.length === 0 ? (
            <EmptyState
              icono={CalendarClock}
              titulo="Sin contratos por vencer"
              descripcion="Aquí salen los contratos que terminan en 90 días o menos."
            />
          ) : (
            <ul className="divide-y divide-borde">
              {modelo.vencimientos.map(({ contrato, local, dias }) => (
                <li key={contrato.id}>
                  <button
                    type="button"
                    onClick={() => seleccionar(local.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 py-2 text-left text-sm hover:text-marca"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {local.codigo}
                        {local.nombreComercial ? ` · ${local.nombreComercial}` : ""}
                      </span>
                      <span className="block text-xs text-texto-secundario">
                        {contrato.folio} · termina el {formatFecha(contrato.fin)}
                      </span>
                    </span>
                    <StatusChip
                      tono={dias <= DIAS_URGENTE ? "rojo" : "ambar"}
                      etiqueta={dias < 0 ? `Vencido hace ${-dias} d` : `${dias} d`}
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      {elegido ? (
        <FichaLocal
          key={elegido.local.id}
          local={elegido.local}
          categoria={elegido.categoria}
          plaza={plaza}
          contratos={modelo.contratos.filter((c) => c.localId === elegido.local.id)}
          cambios={cambios.datos.filter((c) => c.localId === elegido.local.id)}
          clientes={clientes.datos}
          hoy={fechaHoy}
          onCerrar={cerrarFicha}
        />
      ) : null}
    </>
  );
}
