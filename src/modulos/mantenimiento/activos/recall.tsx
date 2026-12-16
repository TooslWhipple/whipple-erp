"use client";

import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { BellRing, ShieldAlert } from "lucide-react";

import {
  CampoFormulario,
  DataTable,
  DialogoConfirmar,
  EmptyState,
  SectionCard,
  SelectorBuscable,
  SoloConPermiso,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { repoProveedores } from "@/modulos/catalogos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMomento, formatNumero } from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repoActivos, repoRecalls, repoSedes } from "../datos/repositorios";
import { crearRecall } from "../datos/servicios-activos";
import { describirUbicacion } from "../dominio/activos";
import type { Activo, Recall } from "../dominio/tipos";
import { Aviso } from "../ordenes/dialogo-orden";
import { previoDelRecall } from "./agregados";
import {
  RECALL_VACIO,
  esquemaRecall,
  filtroDeRecall,
  type RecallFormulario,
} from "./esquemas";

/**
 * Recall de proveedor (decisión 13): filtra por proveedor, rango de fecha de
 * compra y prefijo de serie; «Avisar a talleres (N)» crea el recall y manda un
 * WhatsApp simulado al contacto de cada sede con afectados. Es de la sucursal
 * activa: con «Todas» se deshabilita.
 */
export function BloqueRecall() {
  const { sucursalActivaId } = useSesion();
  const activos = useLista(repoActivos);
  const sedes = useLista(repoSedes);
  const proveedores = useLista(repoProveedores);
  const recalls = useLista(repoRecalls);
  const [valores, setValores] = useState<RecallFormulario>(RECALL_VACIO);
  const [confirmando, setConfirmando] = useState(false);

  const validos = esquemaRecall.safeParse(valores);
  const filtro = validos.success ? filtroDeRecall(validos.data) : {};
  const cargando = activos.cargando || sedes.cargando;
  const { afectados, reparto } = previoDelRecall(
    cargando ? [] : activos.datos,
    sedes.datos,
    filtro,
  );
  const avisos = reparto.porSede.length;
  const sinSucursal = sucursalActivaId === null;

  const emitir = useMutacion({
    ejecutar: () => crearRecall(valores.titulo, filtro),
    exito: (r) =>
      `Recall «${r.titulo}» emitido: ${r.avisos.length} ${r.avisos.length === 1 ? "aviso enviado" : "avisos enviados"}.`,
  });

  const cambiar = (cambio: Partial<RecallFormulario>) =>
    setValores((v) => ({ ...v, ...cambio }));

  const columnas: ColumnDef<Activo>[] = [
    { id: "serie", header: "Serie", accessorFn: (a) => a.serie },
    { id: "equipo", header: "Equipo", accessorFn: (a) => a.descripcion },
    {
      id: "ubicacion",
      header: "Ubicación",
      accessorFn: (a) => describirUbicacion(a.ubicacion),
    },
    {
      id: "compra",
      header: "Compra",
      accessorFn: (a) => a.fechaCompra,
      cell: ({ row }) => formatFecha(row.original.fechaCompra),
    },
  ];
  const columnasRecalls: ColumnDef<Recall>[] = [
    {
      id: "fecha",
      header: "Emitido",
      accessorFn: (r) => r.creadoEn,
      cell: ({ row }) => formatMomento(row.original.creadoEn),
    },
    {
      id: "titulo",
      header: "Recall",
      accessorFn: (r) => r.titulo,
      meta: { textoLargo: true },
    },
    {
      id: "afectados",
      header: "Afectados",
      accessorFn: (r) => r.activoIds.length,
      cell: ({ getValue }) => formatNumero(getValue<number>()),
      meta: { alinear: "derecha" },
    },
    {
      id: "avisos",
      header: "Avisos",
      accessorFn: (r) => r.avisos.length,
      cell: ({ getValue }) => formatNumero(getValue<number>()),
      meta: { alinear: "derecha" },
    },
  ];

  const boton = (
    <Button
      disabled={sinSucursal || avisos === 0 || !valores.titulo.trim() || emitir.pendiente}
      title={sinSucursal ? "Elige una sucursal" : undefined}
      onClick={() => setConfirmando(true)}
    >
      <BellRing /> Avisar a talleres ({formatNumero(avisos)})
    </Button>
  );

  return (
    <SectionCard
      titulo="Recall de proveedor"
      extra={<Badge variant="outline">Conexión de demostración</Badge>}
    >
      <div className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <CampoFormulario etiqueta="Proveedor" htmlFor="recall-proveedor">
            <SelectorBuscable
              id="recall-proveedor"
              opciones={proveedores.datos.map((p) => ({
                valor: p.id,
                etiqueta: p.nombre,
              }))}
              valor={valores.proveedorId || undefined}
              marcador="Cualquier proveedor"
              onChange={(proveedorId) => cambiar({ proveedorId })}
            />
          </CampoFormulario>
          <CampoFormulario etiqueta="Compra desde" htmlFor="recall-desde">
            <Input
              id="recall-desde"
              type="date"
              value={valores.compraDesde}
              onChange={(e) => cambiar({ compraDesde: e.target.value })}
            />
          </CampoFormulario>
          <CampoFormulario etiqueta="Compra hasta" htmlFor="recall-hasta">
            <Input
              id="recall-hasta"
              type="date"
              value={valores.compraHasta}
              onChange={(e) => cambiar({ compraHasta: e.target.value })}
            />
          </CampoFormulario>
          <CampoFormulario etiqueta="Prefijo de serie" htmlFor="recall-prefijo">
            <Input
              id="recall-prefijo"
              autoComplete="off"
              placeholder="REG-2023"
              value={valores.prefijoSerie}
              onChange={(e) => cambiar({ prefijoSerie: e.target.value })}
            />
          </CampoFormulario>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-64 flex-1">
            <CampoFormulario
              etiqueta="Título del recall"
              htmlFor="recall-titulo"
              requerido
            >
              <Input
                id="recall-titulo"
                autoComplete="off"
                placeholder="Válvula de alivio defectuosa"
                value={valores.titulo}
                onChange={(e) => cambiar({ titulo: e.target.value })}
              />
            </CampoFormulario>
          </div>
          <SoloConPermiso permiso="mantenimiento.activos.avisar">{boton}</SoloConPermiso>
        </div>
        {sinSucursal ? (
          <Aviso>Elige una sucursal: el recall se emite para la sucursal activa.</Aviso>
        ) : null}
        {afectados.length > 0 ? (
          <p className="text-sm text-texto-secundario">
            {formatNumero(afectados.length)} afectados ·{" "}
            {reparto.porSede
              .map((g) => `${g.sede.nombre} (${g.activos.length})`)
              .join(", ") || "ninguno en taller o almacén"}
            {reparto.sinAviso.length > 0
              ? ` · ${formatNumero(reparto.sinAviso.length)} con cliente u obra, sin aviso`
              : null}
          </p>
        ) : null}
        <DataTable
          columnas={columnas}
          datos={afectados}
          cargando={cargando}
          idDeFila={(a) => a.id}
          exportar={{ nombreArchivo: "recall-afectados" }}
          vacio={
            <EmptyState
              icono={ShieldAlert}
              titulo="Sin afectados"
              descripcion="Elige proveedor, rango de compra o prefijo de serie para ver los equipos del recall."
            />
          }
        />
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-texto">Recalls emitidos</h3>
          <DataTable
            columnas={columnasRecalls}
            datos={recalls.datos}
            cargando={recalls.cargando}
            idDeFila={(r) => r.id}
            vacio={
              <EmptyState icono={BellRing} titulo="Todavía no se emite ningún recall" />
            }
          />
        </div>
      </div>
      <DialogoConfirmar
        abierto={confirmando}
        onAbiertoChange={setConfirmando}
        titulo={`Avisar a ${formatNumero(avisos)} ${avisos === 1 ? "sede" : "sedes"}`}
        descripcion={`Se emite el recall «${valores.titulo.trim()}» con ${formatNumero(afectados.length)} afectados y se manda un WhatsApp de demostración al contacto de cada taller o almacén.`}
        textoConfirmar="Avisar"
        onConfirmar={async () => {
          const resultado = await emitir.ejecutar(undefined);
          if (resultado.ok) {
            setConfirmando(false);
            setValores(RECALL_VACIO);
          }
        }}
      />
    </SectionCard>
  );
}
