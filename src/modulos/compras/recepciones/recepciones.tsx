"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { PackageCheck, Plus, Search } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { repoProveedores } from "@/modulos/catalogos";
import { repoAlmacenes } from "@/modulos/inventario";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { repoOrdenesCompra, repoRecepciones } from "../datos/repositorios";
import { repoExpedientesDeRecepcion } from "../datos/repositorios-abasto";
import { pedidosAbiertos } from "../dominio/pedidos";
import {
  ETIQUETA_ESTATUS_RECEPCION,
  ETIQUETA_PESTANA_RECEPCION,
  PESTANAS_RECEPCION,
  TONO_ESTATUS_RECEPCION,
  contarPorPestana,
  filasDeRecepciones,
  filtrarRecepciones,
  type FilaRecepcion,
  type PestanaRecepcion,
} from "../dominio/recepciones";
import { DetalleRecepcion } from "./detalle-recepcion";
import { DialogoPrecaptura } from "./dialogo-precaptura";

/**
 * Recepción de mercancía (captura `p10-2`): pestañas por estatus con su
 * contador, buscador y la tabla de recepciones y precapturas. Con `?id=` abre
 * esa recepción (o precaptura) si existe en la sucursal activa; cerrarla no
 * la vuelve a abrir.
 */
export function PantallaRecepciones({ idInicial }: { idInicial?: string }) {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const puedeCapturar = usePermiso("compras.recepciones.capturar");
  const ordenes = useLista(repoOrdenesCompra);
  const recepciones = useLista(repoRecepciones);
  const expedientes = useLista(repoExpedientesDeRecepcion);
  const proveedores = useLista(repoProveedores);
  const almacenes = useLista(repoAlmacenes);

  const [pestana, setPestana] = useState<PestanaRecepcion>("TODOS");
  const [busqueda, setBusqueda] = useState("");
  const [seleccionId, setSeleccionId] = useState<string | undefined>(undefined);
  const [inicialCerrado, setInicialCerrado] = useState(false);
  const [registrando, setRegistrando] = useState(false);

  const nombresProveedor = useMemo(
    () => new Map(proveedores.datos.map((p) => [p.id, p.nombre])),
    [proveedores.datos],
  );
  const filas = useMemo(
    () =>
      filasDeRecepciones(ordenes.datos, recepciones.datos, expedientes.datos, {
        proveedores: nombresProveedor,
        almacenes: new Map(
          almacenes.datos.map((a) => [a.id, `${a.clave} · ${a.nombre}`]),
        ),
      }),
    [
      ordenes.datos,
      recepciones.datos,
      expedientes.datos,
      nombresProveedor,
      almacenes.datos,
    ],
  );
  const visibles = filtrarRecepciones(filas, pestana, busqueda);
  const conteo = contarPorPestana(filas);

  const inicialValido =
    idInicial !== undefined && !inicialCerrado && filas.some((f) => f.id === idInicial)
      ? idInicial
      : undefined;
  const abiertoId = seleccionId ?? inicialValido;
  const seleccionada = filas.find((f) => f.id === abiertoId);
  const cerrar = () => {
    setSeleccionId(undefined);
    setInicialCerrado(true);
  };

  const error =
    ordenes.error ??
    recepciones.error ??
    expedientes.error ??
    proveedores.error ??
    almacenes.error;
  const cargando = ordenes.cargando || recepciones.cargando || expedientes.cargando;

  const columnas: ColumnDef<FilaRecepcion>[] = [
    { id: "almacen", header: "Almacén", accessorFn: (f) => f.almacen },
    {
      id: "orden",
      header: "Orden",
      accessorFn: (f) => f.orden.folio,
      cell: ({ row }) => (
        <span className="flex flex-col">
          <span className="font-mono text-texto">{row.original.orden.folio}</span>
          <span className="text-xs text-texto-secundario">
            {row.original.folio ?? "Precaptura"}
          </span>
        </span>
      ),
    },
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (f) => f.fecha,
      cell: ({ row }) => formatFecha(row.original.fecha),
    },
    { id: "proveedor", header: "Proveedor", accessorFn: (f) => f.proveedor },
    {
      id: "piezas",
      header: "Piezas",
      accessorFn: (f) => f.piezas,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatNumero(row.original.piezas)}</span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "importe",
      header: "Importe",
      accessorFn: (f) => f.importe,
      cell: ({ row }) => <MoneyAmount valor={row.original.importe} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "estatus",
      header: "Estatus",
      accessorFn: (f) => ETIQUETA_ESTATUS_RECEPCION[f.estatus],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTATUS_RECEPCION[row.original.estatus]}
          etiqueta={ETIQUETA_ESTATUS_RECEPCION[row.original.estatus]}
        />
      ),
    },
  ];

  const botonRegistrar = (
    <Button onClick={() => setRegistrando(true)}>
      <Plus /> Registrar recepción
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Recepción de mercancía"
        conteo={filas.length}
        descripcion="Precaptura lo que llegó, captúralo para que entre al inventario y costéalo con sus gastos."
        acciones={
          sucursalActivaId !== null ? (
            <SoloConPermiso permiso="compras.recepciones.capturar">
              {botonRegistrar}
            </SoloConPermiso>
          ) : null
        }
      />

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <BarraFiltros>
            <PillsFiltro<PestanaRecepcion>
              etiqueta="Estatus de la recepción"
              valor={pestana}
              onChange={setPestana}
              opciones={PESTANAS_RECEPCION.map((p) => ({
                valor: p,
                etiqueta: ETIQUETA_PESTANA_RECEPCION[p],
                conteo: conteo[p],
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
                aria-label="Buscar por orden, proveedor o almacén"
                placeholder="Buscar por orden, proveedor o almacén"
                value={busqueda}
                onChange={(evento) => setBusqueda(evento.target.value)}
              />
            </InputGroup>
          </div>
          <DataTable
            columnas={columnas}
            datos={visibles}
            cargando={cargando}
            idDeFila={(f) => f.id}
            filaActivaId={abiertoId}
            onFilaClick={(f) => setSeleccionId(f.id)}
            exportar={{ nombreArchivo: "recepcion-de-mercancia" }}
            filtrosActivos={busqueda.trim() !== "" || pestana !== "TODOS"}
            onLimpiarFiltros={() => {
              setBusqueda("");
              setPestana("TODOS");
            }}
            ocultarEnMovil={["almacen", "proveedor", "importe"]}
            vacio={
              <EmptyState
                icono={PackageCheck}
                titulo="Sin recepciones"
                descripcion="Las recepciones de las órdenes de compra aparecen aquí con su estatus."
                accion={
                  puedeCapturar && sucursalActivaId !== null ? botonRegistrar : undefined
                }
              />
            }
          />
        </div>
      )}

      {seleccionada ? <DetalleRecepcion fila={seleccionada} onCerrar={cerrar} /> : null}
      <DialogoPrecaptura
        abierto={registrando}
        onAbiertoChange={setRegistrando}
        ordenes={pedidosAbiertos(ordenes.datos)}
        proveedores={nombresProveedor}
        onPrecapturada={(expediente) => setSeleccionId(expediente.id)}
      />
    </>
  );
}
