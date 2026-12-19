"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Crosshair, Info, MapPinPlus, MapPinned } from "lucide-react";

import {
  BarraFiltros,
  BarraProgreso,
  DataTable,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  Mapa,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  SectionCard,
  SegmentedControl,
  SelectorBuscable,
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
import { repoCategorias, repoClientes } from "@/modulos/catalogos";
import { repoCuentasPorCobrar, repoCuentasPorPagar } from "@/modulos/finanzas";
import {
  ESTADOS_PROYECTO,
  ETIQUETA_ESTADO_PROYECTO,
  repoProyectos,
  type EstadoProyecto,
  type Proyecto,
} from "@/modulos/proyectos";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatMonedaCompacta, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import type { Coordenadas } from "@/nucleo/geo";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { repoSucursales } from "@/nucleo/sesion/repositorios";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import {
  DESCRIPCION_SEMAFORO,
  ETIQUETA_SEMAFORO,
  SEMAFOROS_OPERATIVOS,
  TONO_SEMAFORO,
  proyectoEnMapa,
} from "../dominio/operativo";
import { repoUbicaciones } from "../datos/repositorios";
import {
  MOTIVO_SIN_SUCURSAL,
  moverUbicacion,
  quitarUbicacion,
  ubicarObra,
} from "../datos/servicios";
import {
  TODAS_LAS_ZONAS,
  VISTAS_MAPA,
  modeloMapaOperativo,
  zonaDePin,
  type Cifra,
  type FichaObra,
  type FichaUbicacion,
  type FilaZona,
  type VistaMapa,
} from "./agregados";
import { DialogoUbicar } from "./dialogo-ubicar";
import { PanelUbicacion } from "./panel-ubicacion";

const TODOS_LOS_ESTADOS = "__todos__";

/** Estados que pueden estar en el mapa: los cancelados no entran. */
const ESTADOS_EN_MAPA = ESTADOS_PROYECTO.filter((estado) => proyectoEnMapa({ estado }));

/**
 * Modo colocar: el siguiente clic sobre el mapa ubica un proyecto o mueve una
 * ubicación. Recuerda la sucursal en la que empezó, porque solo vale en ella.
 */
type Colocacion =
  | { tipo: "ubicar"; sucursalId: string | null; proyecto: Proyecto; zona: string }
  | { tipo: "mover"; sucursalId: string | null; ubicacionId: string; nombre: string };

function ImporteKpi({ valor }: { valor: Cifra }) {
  return valor === null ? "—" : formatMonedaCompacta(valor);
}

function ImporteCelda({ valor }: { valor: Cifra }) {
  return valor === null ? (
    <span className="text-texto-terciario" title="Sin permiso">
      —
    </span>
  ) : (
    <MoneyAmount valor={valor} />
  );
}

/** Leyenda del semáforo y de las formas del mapa, siempre a la vista. */
function Leyenda() {
  return (
    <ul
      aria-label="Leyenda del mapa"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-texto-secundario"
    >
      {SEMAFOROS_OPERATIVOS.map((semaforo) => (
        <li key={semaforo} className="flex items-center gap-1.5">
          <StatusChip
            tono={TONO_SEMAFORO[semaforo]}
            etiqueta={ETIQUETA_SEMAFORO[semaforo]}
          />
          <span className="max-lg:hidden">{DESCRIPCION_SEMAFORO[semaforo]}</span>
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="size-2.5 rotate-45 rounded-xs bg-neutro" />
        Base u oficina
      </li>
      <li>El número es el % ejercido; el tamaño, el presupuesto.</li>
    </ul>
  );
}

/**
 * Mapa operativo por zona: obras, bases y oficinas de la sucursal con el
 * semáforo de avance de cada obra, indicadores filtrables y dos vistas
 * (Operación por ubicación, Dirección por zona). Con `mapas.operativo.editar`
 * se ubican, mueven y quitan obras con un clic sobre el mapa.
 */
export function PantallaMapaOperativo() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const ubicaciones = useLista(repoUbicaciones);
  const proyectos = useLista(repoProyectos);
  const clientes = useLista(repoClientes);
  const categorias = useLista(repoCategorias);
  const cuentasPorCobrar = useLista(repoCuentasPorCobrar);
  const cuentasPorPagar = useLista(repoCuentasPorPagar);
  const sucursales = useLista(repoSucursales);
  const puedeEditar = usePermiso("mapas.operativo.editar");
  const verEjercido = usePermiso("finanzas.cuentas-por-pagar.ver");
  const verFacturado = usePermiso("finanzas.cuentas-por-cobrar.ver");

  const [vista, setVista] = useState<VistaMapa>("operacion");
  const [zona, setZona] = useState<string>(TODAS_LAS_ZONAS);
  const [clienteId, setClienteId] = useState<string | undefined>(undefined);
  const [estado, setEstado] = useState<EstadoProyecto | undefined>(undefined);
  const [seleccionId, setSeleccionId] = useState<string | null>(null);
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [dialogoUbicar, setDialogoUbicar] = useState(false);
  const [colocacion, setColocacion] = useState<Colocacion | null>(null);
  const [porQuitar, setPorQuitar] = useState<FichaObra | null>(null);

  const sinSucursal = sucursalActivaId === null;
  // El modo colocar solo vale en la sucursal donde empezó y nunca con «Todas»:
  // al cambiar de sucursal deja de aplicarse sin un efecto que lo limpie.
  const colocando =
    colocacion !== null && !sinSucursal && colocacion.sucursalId === sucursalActivaId
      ? colocacion
      : null;

  const listas = [
    ubicaciones,
    proyectos,
    clientes,
    categorias,
    cuentasPorCobrar,
    cuentasPorPagar,
    sucursales,
  ];
  const error = listas.find((l) => l.error)?.error ?? null;
  const cargando = listas.some((l) => l.cargando);

  const fechaHoy = hoy();
  const modelo = useMemo(
    () =>
      modeloMapaOperativo(
        {
          ubicaciones: ubicaciones.datos,
          proyectos: proyectos.datos,
          clientes: clientes.datos,
          sucursales: sucursales.datos,
          cuentasPorCobrar: cuentasPorCobrar.datos,
          cuentasPorPagar: cuentasPorPagar.datos,
          categorias: categorias.datos,
          hoy: fechaHoy,
          sucursalActivaId,
        },
        { zona, clienteId, estado },
        vista,
        { verEjercido, verFacturado },
      ),
    [
      ubicaciones.datos,
      proyectos.datos,
      clientes.datos,
      sucursales.datos,
      cuentasPorCobrar.datos,
      cuentasPorPagar.datos,
      categorias.datos,
      fechaHoy,
      sucursalActivaId,
      zona,
      clienteId,
      estado,
      vista,
      verEjercido,
      verFacturado,
    ],
  );

  const conProyectos = useSolucionActiva("proyectos-y-presupuesto");
  const veProyectos = usePermiso("proyectos.proyectos.ver");
  const verProyecto = conProyectos && veProyectos;

  const ficha: FichaUbicacion | undefined = seleccionId
    ? modelo.fichas.get(seleccionId)
    : undefined;

  const ubicar = useMutacion({
    ejecutar: ubicarObra,
    exito: (ubicacion) => `«${ubicacion.nombre}» quedó en el mapa.`,
  });
  const mover = useMutacion({
    ejecutar: (entrada: { id: string; coordenadas: Coordenadas }) =>
      moverUbicacion(entrada.id, entrada.coordenadas),
    exito: (ubicacion) => `«${ubicacion.nombre}» quedó en su nuevo punto.`,
  });
  const quitar = useMutacion({
    ejecutar: quitarUbicacion,
    exito: "La obra salió del mapa y volvió a la lista de sin ubicar.",
  });
  const guardando = ubicar.pendiente || mover.pendiente;

  const hayFiltros =
    modelo.zonaVigente !== TODAS_LAS_ZONAS ||
    clienteId !== undefined ||
    estado !== undefined;
  const limpiar = () => {
    setZona(TODAS_LAS_ZONAS);
    setClienteId(undefined);
    setEstado(undefined);
  };

  function seleccionar(pinId: string) {
    if (colocando) return;
    if (vista === "direccion") {
      // Un pin de zona lleva a esa zona en la vista Operación.
      const fila = zonaDePin(pinId, modelo.zonas);
      if (fila) verZona(fila);
      return;
    }
    setSeleccionId(pinId);
    setPanelAbierto(true);
  }

  function verZona(fila: FilaZona) {
    setZona(fila.zona);
    setVista("operacion");
  }

  async function colocar(coordenadas: Coordenadas) {
    if (!colocando || guardando) return;
    if (colocando.tipo === "ubicar") {
      const resultado = await ubicar.ejecutar({
        proyectoId: colocando.proyecto.id,
        zona: colocando.zona,
        coordenadas,
      });
      if (resultado.ok) {
        setColocacion(null);
        setSeleccionId(resultado.salida.id);
      }
      return;
    }
    const resultado = await mover.ejecutar({ id: colocando.ubicacionId, coordenadas });
    if (resultado.ok) {
      setColocacion(null);
      setSeleccionId(resultado.salida.id);
    }
  }

  function empezarAUbicar(valores: { proyecto: Proyecto; zona: string }) {
    setVista("operacion");
    setPanelAbierto(false);
    setColocacion({ tipo: "ubicar", sucursalId: sucursalActivaId, ...valores });
  }

  function empezarAMover(elegida: FichaUbicacion) {
    setPanelAbierto(false);
    setColocacion({
      tipo: "mover",
      sucursalId: sucursalActivaId,
      ubicacionId: elegida.ubicacion.id,
      nombre:
        elegida.tipo === "OBRA" ? elegida.proyecto.nombre : elegida.ubicacion.nombre,
    });
  }

  async function confirmarQuitar() {
    if (!porQuitar) return;
    const resultado = await quitar.ejecutar(porQuitar.ubicacion.id);
    if (resultado.ok) {
      setPorQuitar(null);
      setPanelAbierto(false);
      setSeleccionId(null);
    }
  }

  const botonUbicar = (
    <SoloConPermiso permiso="mapas.operativo.editar">
      <div className="flex flex-col items-end gap-1">
        <Button
          disabled={sinSucursal || colocando !== null || modelo.sinUbicar.length === 0}
          onClick={() => setDialogoUbicar(true)}
        >
          <MapPinPlus aria-hidden />
          Ubicar
        </Button>
        {sinSucursal ? (
          <span className="flex items-center gap-1 text-xs text-texto-secundario">
            <Info aria-hidden className="size-3.5" />
            {MOTIVO_SIN_SUCURSAL}
          </span>
        ) : null}
      </div>
    </SoloConPermiso>
  );

  const opcionesCliente = [
    { valor: "", etiqueta: "Todos los clientes" },
    ...modelo.opcionesCliente,
  ];
  const itemsEstado = Object.fromEntries([
    [TODOS_LOS_ESTADOS, "Todos los estados"],
    ...ESTADOS_EN_MAPA.map((e) => [e, ETIQUETA_ESTADO_PROYECTO[e]]),
  ]);

  const columnasZonas: ColumnDef<FilaZona>[] = [
    {
      id: "zona",
      header: "Zona",
      accessorFn: (f) => (f.sucursal ? `${f.zona} · ${f.sucursal}` : f.zona),
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-texto">{row.original.zona}</span>
          {row.original.sucursal ? (
            <span className="truncate text-xs text-texto-secundario">
              {row.original.sucursal}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: "obras",
      header: "Obras",
      accessorFn: (f) => f.obras,
      cell: ({ getValue }) => (
        <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "semaforo",
      header: "Semáforo",
      accessorFn: (f) => ETIQUETA_SEMAFORO[f.semaforo],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_SEMAFORO[row.original.semaforo]}
          etiqueta={ETIQUETA_SEMAFORO[row.original.semaforo]}
        />
      ),
    },
    {
      id: "ejercidoPct",
      header: "Ejercido",
      accessorFn: (f) => f.porcentajeEjercido,
      cell: ({ row }) => (
        <BarraProgreso
          valor={row.original.porcentajeEjercido}
          tono={TONO_SEMAFORO[row.original.semaforo]}
          etiqueta={`Presupuesto ejercido de ${row.original.zona}`}
        />
      ),
      meta: {
        etiquetaCsv: "% ejercido",
        valorCsv: (f) => formatPorcentaje(f.porcentajeEjercido, 0),
      },
    },
    {
      id: "presupuesto",
      header: "Presupuesto",
      accessorFn: (f) => f.presupuesto,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "ejercido",
      header: "Ejercido $",
      accessorFn: (f) => f.ejercido ?? -1,
      cell: ({ row }) => <ImporteCelda valor={row.original.ejercido} />,
      meta: {
        alinear: "derecha",
        valorCsv: (f) => (f.ejercido === null ? "" : String(f.ejercido)),
      },
    },
    {
      id: "porEjercer",
      header: "Por ejercer",
      accessorFn: (f) => f.porEjercer ?? -1,
      cell: ({ row }) => <ImporteCelda valor={row.original.porEjercer} />,
      meta: {
        alinear: "derecha",
        valorCsv: (f) => (f.porEjercer === null ? "" : String(f.porEjercer)),
      },
    },
    {
      id: "facturado",
      header: "Facturado",
      accessorFn: (f) => f.facturado ?? -1,
      cell: ({ row }) => <ImporteCelda valor={row.original.facturado} />,
      meta: {
        alinear: "derecha",
        valorCsv: (f) => (f.facturado === null ? "" : String(f.facturado)),
      },
    },
    {
      id: "porFacturar",
      header: "Por facturar",
      accessorFn: (f) => f.porFacturar ?? -1,
      cell: ({ row }) => <ImporteCelda valor={row.original.porFacturar} />,
      meta: {
        alinear: "derecha",
        valorCsv: (f) => (f.porFacturar === null ? "" : String(f.porFacturar)),
      },
    },
  ];

  const { kpis } = modelo;

  return (
    <>
      <PageHeader
        titulo="Mapa operativo"
        conteo={modelo.totalUbicaciones}
        descripcion="Obras, bases y oficinas por zona, con el semáforo de avance de cada obra."
        acciones={
          <div className="flex flex-wrap items-start gap-3">
            <SegmentedControl<VistaMapa>
              etiqueta="Vista del mapa"
              opciones={VISTAS_MAPA}
              valor={vista}
              onChange={(nueva) => {
                setVista(nueva);
                setPanelAbierto(false);
              }}
            />
            {botonUbicar}
          </div>
        }
      />

      <KpiRow>
        <KpiCard
          etiqueta="Presupuesto"
          valor={formatMonedaCompacta(kpis.presupuesto)}
          subtexto={`${formatNumero(kpis.obras)} ${kpis.obras === 1 ? "obra" : "obras"}, sin IVA`}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Ejercido"
          valor={<ImporteKpi valor={kpis.ejercido} />}
          subtexto={
            kpis.ejercido === null
              ? "Sin permiso de cuentas por pagar"
              : "pagado a proveedores"
          }
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Por ejercer"
          valor={<ImporteKpi valor={kpis.porEjercer} />}
          subtexto={
            <span className="w-full">
              <BarraProgreso
                valor={kpis.porcentajeEjercido}
                tono={kpis.porcentajeEjercido > 1 ? "morado" : "marca"}
                etiqueta="Presupuesto ejercido"
              />
            </span>
          }
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Facturado"
          valor={<ImporteKpi valor={kpis.facturado} />}
          subtexto={
            kpis.facturado === null
              ? "Sin permiso de cuentas por cobrar"
              : "a clientes, con IVA"
          }
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Por facturar"
          valor={<ImporteKpi valor={kpis.porFacturar} />}
          subtexto={
            kpis.porFacturar === null
              ? "Sin permiso de cuentas por cobrar"
              : "de la venta con IVA"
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
          <BarraFiltros onLimpiar={hayFiltros ? limpiar : undefined}>
            <PillsFiltro<string>
              etiqueta="Zona"
              valor={modelo.zonaVigente}
              onChange={setZona}
              opciones={modelo.opcionesZona}
            />
          </BarraFiltros>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-64">
              <SelectorBuscable
                id="mapa-cliente"
                opciones={opcionesCliente}
                valor={clienteId ?? ""}
                onChange={(valor) => setClienteId(valor === "" ? undefined : valor)}
                marcador="Todos los clientes"
              />
            </div>
            <Select
              items={itemsEstado}
              value={estado ?? TODOS_LOS_ESTADOS}
              onValueChange={(nuevo) =>
                setEstado(ESTADOS_EN_MAPA.find((e) => e === nuevo))
              }
            >
              <SelectTrigger
                size="sm"
                aria-label="Filtrar por estado del proyecto"
                className="w-52"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS_LOS_ESTADOS}>Todos los estados</SelectItem>
                {ESTADOS_EN_MAPA.map((e) => (
                  <SelectItem key={e} value={e}>
                    {ETIQUETA_ESTADO_PROYECTO[e]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {modelo.sinUbicar.length > 0 ? (
            <p
              role="status"
              className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-borde bg-superficie px-3 py-2 text-sm text-texto"
            >
              <Info aria-hidden className="size-4 shrink-0 text-informacion" />
              <span className="font-medium">
                {formatNumero(modelo.sinUbicar.length)}{" "}
                {modelo.sinUbicar.length === 1
                  ? "proyecto sin ubicar"
                  : "proyectos sin ubicar"}
                :
              </span>
              <span className="text-texto-secundario">
                {modelo.sinUbicar.map((p) => p.nombre).join(", ")}.
              </span>
            </p>
          ) : null}

          {colocando ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-marca bg-marca-sutil px-3 py-2 text-sm text-texto"
            >
              <span className="flex items-center gap-2">
                <Crosshair aria-hidden className="size-4 shrink-0 text-marca" />
                {colocando.tipo === "ubicar"
                  ? `Haz clic en el mapa donde está «${colocando.proyecto.nombre}» (zona ${colocando.zona}).`
                  : `Haz clic en el mapa en el nuevo punto de «${colocando.nombre}».`}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={guardando}
                onClick={() => setColocacion(null)}
              >
                Cancelar
              </Button>
            </div>
          ) : null}

          <Mapa
            pines={modelo.pines}
            seleccionadoId={vista === "operacion" ? seleccionId : null}
            onSeleccionar={seleccionar}
            onClicMapa={colocando ? (c) => void colocar(c) : undefined}
            altura={520}
            etiqueta="Mapa operativo"
          />
          <Leyenda />

          {!cargando && modelo.pines.length === 0 ? (
            <EmptyState
              icono={MapPinned}
              titulo={
                hayFiltros
                  ? "Sin ubicaciones con estos filtros"
                  : "Todavía no hay ubicaciones"
              }
              descripcion={
                hayFiltros
                  ? "Cambia la zona, el cliente o el estado para ver otras obras."
                  : "Ubica las obras de la sucursal para verlas en el mapa con su semáforo."
              }
              accion={
                hayFiltros ? (
                  <Button variant="outline" onClick={limpiar}>
                    Limpiar filtros
                  </Button>
                ) : undefined
              }
            />
          ) : null}

          {vista === "direccion" ? (
            <SectionCard titulo="Comparativo por zona" sinPadding>
              <DataTable
                columnas={columnasZonas}
                datos={modelo.zonas}
                cargando={cargando}
                idDeFila={(f) => f.clave}
                exportar={{ nombreArchivo: "mapa-operativo-zonas" }}
                onFilaClick={verZona}
                filtrosActivos={hayFiltros}
                onLimpiarFiltros={limpiar}
                ocultarEnMovil={["obras", "ejercido", "facturado", "porFacturar"]}
              />
            </SectionCard>
          ) : null}
        </div>
      )}

      <PanelUbicacion
        abierto={panelAbierto}
        ficha={ficha}
        onCerrar={() => setPanelAbierto(false)}
        puedeEditar={puedeEditar}
        sinSucursal={sinSucursal}
        onMover={empezarAMover}
        onQuitar={setPorQuitar}
        verProyecto={verProyecto}
      />

      <DialogoUbicar
        abierto={dialogoUbicar}
        onAbiertoChange={setDialogoUbicar}
        proyectos={modelo.sinUbicar}
        zonasSugeridas={modelo.zonasSugeridas}
        onAceptar={empezarAUbicar}
      />

      <DialogoConfirmar
        abierto={porQuitar !== null}
        onAbiertoChange={(abrir) => {
          if (!abrir) setPorQuitar(null);
        }}
        titulo="Quitar la obra del mapa"
        descripcion={
          porQuitar
            ? `«${porQuitar.proyecto.nombre}» deja de verse en el mapa y vuelve a la lista de proyectos sin ubicar.`
            : ""
        }
        textoConfirmar="Quitar"
        destructivo
        onConfirmar={confirmarQuitar}
      />
    </>
  );
}
