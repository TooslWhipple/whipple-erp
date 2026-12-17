"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, Plus, Tag, Trash2 } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  ListaDesplegable,
  MotivoDeshabilitado,
  PageHeader,
  PanelDetalle,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoProductos } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { repoSucursales } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repoPromociones } from "../datos/repositorios-promociones-y-puntos";
import { eliminarPromocion } from "../datos/servicios-promociones";
import {
  ETIQUETA_ORIGEN_DE_PROMOCION,
  ETIQUETA_TIPO_DE_PROMOCION,
  estadoDePromocion,
  etiquetaDeAlcance,
  type Promocion,
} from "../dominio/promociones";
import {
  DEPARTAMENTOS,
  SIN_FILTROS,
  TODAS,
  chipDeEstado,
  filtrarPromociones,
  hayFiltros,
  type FiltrosDePromociones,
} from "./agregados";
import { DialogoPromocion } from "./dialogo-promocion";
import { ProbarPromocion } from "./probar-promocion";

const ID_MOTIVO_ELIMINAR = "promocion-eliminar-motivo";

function BotonNuevaPromocion({ onClick }: { onClick: () => void }) {
  return (
    <SoloConPermiso permiso="ventas.promociones.editar">
      <Button onClick={onClick}>
        <Plus aria-hidden />
        Nueva promoción
      </Button>
    </SoloConPermiso>
  );
}

/**
 * Promociones (sub-plan 13 del catálogo 88, decisiones 12 a 14): campañas,
 * baja rotación y liquidaciones con su vigencia y alcance, y «Probar
 * promoción» para ver cuál gana. Las cobra el punto de venta.
 */
export function PantallaPromociones() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId, usuario } = useSesion();
  const promociones = useLista(repoPromociones);
  const sucursales = useLista(repoSucursales);
  const productos = useLista(repoProductos);
  const consultas = [promociones, sucursales, productos];
  const cargando = consultas.some((c) => c.cargando);
  const error = consultas.find((c) => c.error !== null)?.error ?? null;
  const hoy = hoyReal();

  const [filtros, setFiltros] = useState<FiltrosDePromociones>(SIN_FILTROS);
  const [seleccionadaId, setSeleccionadaId] = useState<string | undefined>(undefined);
  const [dialogo, setDialogo] = useState<{ promocion?: Promocion } | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const eliminar = useMutacion({
    ejecutar: eliminarPromocion,
    exito: "Promoción eliminada.",
  });

  const activas = sucursales.datos.filter((s) => s.activa);
  const nombreDeSucursal = new Map(activas.map((s) => [s.id, s.nombre]));
  const visibles = filtrarPromociones(promociones.datos, filtros).sort(
    (a, b) => b.inicio.localeCompare(a.inicio) || a.id.localeCompare(b.id),
  );
  const seleccionada = promociones.datos.find((p) => p.id === seleccionadaId);
  const alcanceDeSucursales = (p: Promocion) =>
    etiquetaDeAlcance(
      p.sucursales.map((id) => nombreDeSucursal.get(id) ?? id),
      activas.length,
      "sucursal",
      "sucursales",
    );
  const alcanceDeDepartamentos = (p: Promocion) =>
    etiquetaDeAlcance(
      p.departamentos,
      DEPARTAMENTOS.length,
      "departamento",
      "departamentos",
    );

  const columnas: ColumnDef<Promocion>[] = [
    {
      id: "id",
      header: "ID",
      accessorFn: (p) => p.id,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.id}</span>,
    },
    {
      id: "nombre",
      header: "Nombre",
      accessorFn: (p) => p.nombre,
      cell: ({ row }) => (
        <span className="block max-w-64 truncate">{row.original.nombre}</span>
      ),
    },
    {
      id: "descuento",
      header: "Descuento",
      accessorFn: (p) => p.descuento,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatNumero(row.original.descuento)}%</span>
      ),
    },
    {
      id: "tipo",
      header: "Tipo",
      accessorFn: (p) => ETIQUETA_TIPO_DE_PROMOCION[p.tipo],
    },
    {
      id: "inicio",
      header: "Inicio",
      accessorFn: (p) => p.inicio,
      cell: ({ row }) => (
        <span className="whitespace-nowrap">{formatFecha(row.original.inicio)}</span>
      ),
    },
    {
      id: "fin",
      header: "Fin",
      accessorFn: (p) => p.fin ?? "",
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          {row.original.fin ? formatFecha(row.original.fin) : "Sin fecha fin"}
        </span>
      ),
    },
    {
      id: "departamentos",
      header: "Departamentos",
      accessorFn: alcanceDeDepartamentos,
    },
    {
      id: "sucursales",
      header: "Sucursales",
      accessorFn: alcanceDeSucursales,
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (p) => chipDeEstado(p, hoy).etiqueta,
      cell: ({ row }) => <StatusChip {...chipDeEstado(row.original, hoy)} />,
    },
  ];

  const sinPromociones = !cargando && promociones.datos.length === 0;
  const motivoEliminar =
    seleccionada && estadoDePromocion(seleccionada, hoy) === "VIGENTE"
      ? "Está vigente: solo se elimina una programada o vencida."
      : undefined;

  return (
    <>
      <PageHeader
        titulo="Promociones"
        conteo={cargando ? undefined : promociones.datos.length}
        descripcion="Descuentos de campaña, baja rotación y liquidación con su vigencia, tipo de venta, departamentos y sucursales. Los cobra el punto de venta."
        acciones={<BotonNuevaPromocion onClick={() => setDialogo({})} />}
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : sinPromociones ? (
        <EmptyState
          icono={Tag}
          titulo="Sin promociones"
          descripcion="Da de alta la primera campaña o liquidación."
          accion={<BotonNuevaPromocion onClick={() => setDialogo({})} />}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <SectionCard
            titulo={
              <BarraFiltros
                onLimpiar={
                  hayFiltros(filtros) ? () => setFiltros(SIN_FILTROS) : undefined
                }
              >
                <div className="w-56 py-1.5">
                  <ListaDesplegable
                    id="promociones-sucursal"
                    etiqueta="Sucursal"
                    opciones={[
                      { valor: TODAS, etiqueta: "Todas las sucursales" },
                      ...activas.map((s) => ({ valor: s.id, etiqueta: s.nombre })),
                    ]}
                    valor={filtros.sucursalId}
                    onChange={(sucursalId) => setFiltros((f) => ({ ...f, sucursalId }))}
                  />
                </div>
                <div className="w-64 py-1.5">
                  <ListaDesplegable
                    id="promociones-departamento"
                    etiqueta="Departamento"
                    opciones={[
                      { valor: TODAS, etiqueta: "Todos los departamentos" },
                      ...DEPARTAMENTOS.map((d) => ({ valor: d, etiqueta: d })),
                    ]}
                    valor={filtros.departamento}
                    onChange={(departamento) =>
                      setFiltros((f) => ({ ...f, departamento }))
                    }
                  />
                </div>
              </BarraFiltros>
            }
            sinPadding
          >
            <DataTable
              columnas={columnas}
              datos={visibles}
              cargando={cargando}
              tamanoPagina={20}
              busqueda={{ marcador: "Buscar promoción" }}
              idDeFila={(p) => p.id}
              filaActivaId={seleccionadaId}
              onFilaClick={(p) => setSeleccionadaId(p.id)}
              filtrosActivos={hayFiltros(filtros)}
              onLimpiarFiltros={() => setFiltros(SIN_FILTROS)}
              ocultarEnMovil={["inicio", "fin", "departamentos", "sucursales"]}
              vacio={
                <EmptyState
                  icono={Tag}
                  titulo="Sin promociones con estos filtros"
                  descripcion="Limpia los filtros para ver todas."
                />
              }
            />
          </SectionCard>
          {!cargando && usuario ? (
            <ProbarPromocion
              productos={productos.datos.filter((p) => p.activo)}
              sucursales={activas}
              sucursalInicial={sucursalActivaId ?? usuario.sucursalId}
            />
          ) : null}
        </div>
      )}
      <PanelDetalle
        abierto={seleccionada !== undefined}
        onCerrar={() => setSeleccionadaId(undefined)}
        titulo={seleccionada?.nombre ?? ""}
        subtitulo={
          seleccionada
            ? `${seleccionada.id} · ${ETIQUETA_ORIGEN_DE_PROMOCION[seleccionada.origen]}`
            : undefined
        }
        estado={
          seleccionada ? <StatusChip {...chipDeEstado(seleccionada, hoy)} /> : undefined
        }
        secciones={
          seleccionada
            ? [
                {
                  titulo: "Promoción",
                  contenido: (
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                      <dt className="text-texto-secundario">Descuento</dt>
                      <dd>{formatNumero(seleccionada.descuento)}%</dd>
                      <dt className="text-texto-secundario">Tipo de venta</dt>
                      <dd>{ETIQUETA_TIPO_DE_PROMOCION[seleccionada.tipo]}</dd>
                      <dt className="text-texto-secundario">Vigencia</dt>
                      <dd>
                        {formatFecha(seleccionada.inicio)} a{" "}
                        {seleccionada.fin
                          ? formatFecha(seleccionada.fin)
                          : "sin fecha fin"}
                      </dd>
                    </dl>
                  ),
                },
                {
                  titulo: "Alcance",
                  contenido: (
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                      <dt className="text-texto-secundario">Departamentos</dt>
                      <dd>
                        {seleccionada.departamentos.length === 0
                          ? "Todos"
                          : seleccionada.departamentos.join(", ")}
                      </dd>
                      <dt className="text-texto-secundario">Sucursales</dt>
                      <dd>
                        {seleccionada.sucursales.length === 0
                          ? "Todas"
                          : seleccionada.sucursales
                              .map((id) => nombreDeSucursal.get(id) ?? id)
                              .join(", ")}
                      </dd>
                    </dl>
                  ),
                },
              ]
            : []
        }
        acciones={
          seleccionada ? (
            <SoloConPermiso permiso="ventas.promociones.editar">
              <div className="flex flex-wrap items-start gap-2">
                <Button
                  variant="outline"
                  onClick={() => setDialogo({ promocion: seleccionada })}
                >
                  <Pencil aria-hidden />
                  Editar
                </Button>
                <div className="flex flex-col gap-1">
                  <Button
                    variant="outline"
                    disabled={motivoEliminar !== undefined || eliminar.pendiente}
                    aria-describedby={motivoEliminar ? ID_MOTIVO_ELIMINAR : undefined}
                    onClick={() => setEliminando(true)}
                  >
                    <Trash2 aria-hidden />
                    Eliminar
                  </Button>
                  {motivoEliminar ? (
                    <MotivoDeshabilitado
                      id={ID_MOTIVO_ELIMINAR}
                      motivo={motivoEliminar}
                    />
                  ) : null}
                </div>
              </div>
            </SoloConPermiso>
          ) : undefined
        }
      />
      {seleccionada ? (
        <DialogoConfirmar
          abierto={eliminando}
          onAbiertoChange={setEliminando}
          titulo={`¿Eliminar «${seleccionada.nombre}»?`}
          descripcion="La promoción deja de existir y no se puede recuperar."
          textoConfirmar="Eliminar"
          destructivo
          onConfirmar={async () => {
            const resultado = await eliminar.ejecutar(seleccionada.id);
            if (resultado.ok) setSeleccionadaId(undefined);
          }}
        />
      ) : null}
      <DialogoPromocion
        abierto={dialogo !== null}
        onAbiertoChange={(abierto) => {
          if (!abierto) setDialogo(null);
        }}
        promocion={dialogo?.promocion}
        sucursales={activas}
      />
    </>
  );
}
