"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { PackageX, Plus, Search } from "lucide-react";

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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { repoProductos, repoProveedores } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { ahora as ahoraReal } from "@/nucleo/fechas";
import { formatMoneda, formatMomento, formatNumero } from "@/nucleo/formato";
import { repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  repoAlmacenes,
  repoDanos,
  repoMovimientosInventario,
} from "../datos/repositorios";
import {
  ETIQUETA_ESTADO_CARGO,
  ETIQUETA_ESTATUS_DANO,
  ETIQUETA_PESTANA_DANO,
  ETIQUETA_TIPO_DANO,
  PESTANAS_DANO,
  TONO_ESTADO_CARGO,
  TONO_ESTATUS_DANO,
  filtrarDanos,
  formatTiempo,
  type PestanaDano,
} from "../dominio/danos";
import {
  buscarDanos,
  conteoPorPestana,
  filasDeDanos,
  indicadoresDanos,
  type FilaDano,
} from "./agregados";
import { DetalleDano } from "./detalle-dano";
import { DialogoRegistroDano } from "./dialogo-dano";

/**
 * Mercancía dañada (captura `p10-3`, regla de foly): tres tarjetas, cinco
 * pestañas por estatus, buscador y la tabla con los dos ejes del daño. Con
 * `?id=` (desde una alerta) abre ese daño, solo si existe en la sucursal
 * activa; cerrarlo no lo vuelve a abrir.
 */
export function PantallaDanados({ idInicial }: { idInicial?: string }) {
  const clienteConsultas = useQueryClient();
  const puedeRegistrar = usePermiso("inventario.danados.crear");
  const danos = useLista(repoDanos);
  const productos = useLista(repoProductos);
  const proveedores = useLista(repoProveedores);
  const usuarios = useLista(repoUsuarios);
  const sucursales = useLista(repoSucursales);
  const almacenes = useLista(repoAlmacenes);
  const movimientos = useLista(repoMovimientosInventario);

  const [pestana, setPestana] = useState<PestanaDano>("TODOS");
  const [busqueda, setBusqueda] = useState("");
  const [seleccionId, setSeleccionId] = useState<string | undefined>(undefined);
  const [inicialCerrado, setInicialCerrado] = useState(false);
  const [registrando, setRegistrando] = useState(false);

  const nombres = useMemo(
    () => ({
      productos: new Map(productos.datos.map((p) => [p.id, p])),
      proveedores: new Map(proveedores.datos.map((p) => [p.id, p.nombre])),
      usuarios: new Map(usuarios.datos.map((u) => [u.id, u.nombre])),
      sucursales: new Map(sucursales.datos.map((s) => [s.id, s.nombre])),
    }),
    [productos.datos, proveedores.datos, usuarios.datos, sucursales.datos],
  );
  const filas = useMemo(
    () => filasDeDanos(danos.datos, nombres, ahoraReal()),
    [danos.datos, nombres],
  );
  const deLaPestana = new Set(filtrarDanos(danos.datos, pestana).map((d) => d.id));
  const visibles = buscarDanos(
    filas.filter((f) => deLaPestana.has(f.dano.id)),
    busqueda,
  );
  const conteo = conteoPorPestana(danos.datos);
  const indicadores = indicadoresDanos(danos.datos, nombres.productos);

  const inicialValido =
    idInicial !== undefined &&
    !inicialCerrado &&
    filas.some((f) => f.dano.id === idInicial)
      ? idInicial
      : undefined;
  const abiertoId = seleccionId ?? inicialValido;
  const seleccionada = filas.find((f) => f.dano.id === abiertoId);
  const almacen = almacenes.datos.find((a) => a.id === seleccionada?.dano.almacenId);
  const cerrar = () => {
    setSeleccionId(undefined);
    setInicialCerrado(true);
  };

  const error =
    danos.error ??
    productos.error ??
    proveedores.error ??
    almacenes.error ??
    movimientos.error;
  const cargando = danos.cargando || productos.cargando;

  const columnas: ColumnDef<FilaDano>[] = [
    {
      id: "codigo",
      header: "Código",
      accessorFn: (f) => f.dano.folio,
      cell: ({ row }) => (
        <span className="font-medium text-texto tabular-nums">
          {row.original.dano.folio}
        </span>
      ),
    },
    { id: "sucursal", header: "Sucursal", accessorFn: (f) => f.sucursal },
    {
      id: "registro",
      header: "Registro",
      accessorFn: (f) => f.dano.creadoEn,
      cell: ({ row }) => formatMomento(row.original.dano.creadoEn),
      meta: { etiquetaCsv: "Registro", valorCsv: (f) => f.dano.creadoEn },
    },
    {
      id: "producto",
      header: "Producto",
      accessorFn: (f) => f.producto,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-texto">{row.original.producto}</span>
          <span className="text-xs text-texto-secundario">
            {formatNumero(row.original.dano.cantidad)} piezas
          </span>
        </span>
      ),
    },
    { id: "registradoPor", header: "Registrado por", accessorFn: (f) => f.registradoPor },
    {
      id: "tipo",
      header: "Tipo de daño",
      accessorFn: (f) => ETIQUETA_TIPO_DANO[f.dano.tipoDano],
    },
    { id: "proveedor", header: "Proveedor", accessorFn: (f) => f.proveedor ?? "—" },
    {
      id: "estatus",
      header: "Estatus",
      accessorFn: (f) => ETIQUETA_ESTATUS_DANO[f.dano.estatus],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTATUS_DANO[row.original.dano.estatus]}
          etiqueta={ETIQUETA_ESTATUS_DANO[row.original.dano.estatus]}
        />
      ),
    },
    {
      id: "cargo",
      header: "Cargo",
      accessorFn: (f) => ETIQUETA_ESTADO_CARGO[f.estadoCargo],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_CARGO[row.original.estadoCargo]}
          etiqueta={ETIQUETA_ESTADO_CARGO[row.original.estadoCargo]}
        />
      ),
    },
    {
      id: "tiempo",
      header: "Tiempo transcurrido",
      accessorFn: (f) => f.tiempo.totalMinutos,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatTiempo(row.original.tiempo)}</span>
      ),
      meta: {
        alinear: "derecha",
        etiquetaCsv: "Tiempo transcurrido",
        valorCsv: (f) => formatTiempo(f.tiempo),
      },
    },
  ];

  const botonRegistrar = (
    <Button onClick={() => setRegistrando(true)}>
      <Plus /> Registrar daño
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Mercancía dañada"
        conteo={danos.datos.length}
        descripcion="Cada daño se sigue en dos ejes: qué pasa con la pieza (por realizar, realizando, finalizada o cancelada) y el cargo al proveedor (pendiente o descontado)."
        acciones={
          <SoloConPermiso permiso="inventario.danados.crear">
            {botonRegistrar}
          </SoloConPermiso>
        }
      />

      <KpiRow>
        <KpiCard
          etiqueta="Artículos dañados"
          valor={formatNumero(indicadores.articulos)}
          subtexto="piezas, sin los cancelados"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Costo de la mercancía dañada"
          valor={<MoneyAmount valor={indicadores.costo} />}
          subtexto="piezas por su costo"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Valor de la mercancía dañada"
          valor={formatMoneda(indicadores.valor)}
          subtexto="piezas por su precio de venta"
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
          <BarraFiltros>
            <PillsFiltro<PestanaDano>
              etiqueta="Estatus del daño"
              valor={pestana}
              onChange={setPestana}
              opciones={PESTANAS_DANO.map((p) => ({
                valor: p,
                etiqueta: ETIQUETA_PESTANA_DANO[p],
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
                aria-label="Buscar por código, producto o proveedor"
                placeholder="Buscar por código, producto o proveedor"
                value={busqueda}
                onChange={(evento) => setBusqueda(evento.target.value)}
              />
            </InputGroup>
          </div>
          <DataTable
            columnas={columnas}
            datos={visibles}
            cargando={cargando}
            idDeFila={(f) => f.dano.id}
            filaActivaId={abiertoId}
            onFilaClick={(f) => setSeleccionId(f.dano.id)}
            exportar={{ nombreArchivo: "mercancia-danada" }}
            filtrosActivos={busqueda.trim() !== "" || pestana !== "TODOS"}
            onLimpiarFiltros={() => {
              setBusqueda("");
              setPestana("TODOS");
            }}
            ocultarEnMovil={["sucursal", "registradoPor", "tipo", "proveedor"]}
            vacio={
              <EmptyState
                icono={PackageX}
                titulo="Sin mercancía dañada"
                descripcion="Registra las piezas que llegan o se dañan en el almacén para darles seguimiento con el proveedor."
                accion={puedeRegistrar ? botonRegistrar : undefined}
              />
            }
          />
        </div>
      )}

      {seleccionada ? (
        <DetalleDano
          fila={seleccionada}
          almacen={
            almacen ? `${almacen.clave} · ${almacen.nombre}` : seleccionada.dano.almacenId
          }
          proveedores={proveedores.datos}
          onCerrar={cerrar}
        />
      ) : null}
      <DialogoRegistroDano
        abierto={registrando}
        onAbiertoChange={setRegistrando}
        almacenes={almacenes.datos}
        movimientos={movimientos.datos}
        productos={productos.datos}
        proveedores={proveedores.datos}
        onRegistrado={(dano) => setSeleccionId(dano.id)}
      />
    </>
  );
}
