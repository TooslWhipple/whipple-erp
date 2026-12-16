"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { LogIn, Warehouse } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  GraficaLineas,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import {
  repoActivos,
  repoCentros,
  repoIngresos,
  repoOrdenes,
  repoSedes,
  repoTiposDeEquipo,
} from "../datos/repositorios";
import { abrirOrdenDeTaller, darSalidaDeTaller } from "../datos/servicios-activos";
import {
  ETIQUETA_ESTATUS_ACTIVO,
  TONO_ESTATUS_ACTIVO,
  etiquetaDeActivo,
} from "../dominio/activos";
import { ETIQUETA_ESTADO_ORDEN, estaAbierta, estadoVisible } from "../dominio/ordenes";
import {
  ETIQUETA_CONCEPTO_VENCIMIENTO,
  TONO_SEMAFORO,
  cilindros,
  filasDeTaller,
  filasEnMantenimiento,
  filasPorDiagnosticar,
  resumenDeTaller,
  semaforo,
  ultimoAlmacen,
  vencimientos,
  type FilaTaller,
  type Vencimiento,
} from "../dominio/talleres";
import { TODOS, type Activo, type Sede, type Todos } from "../dominio/tipos";
import { DialogoOrden } from "../ordenes/dialogo-orden";
import { SelectorFiltro } from "../ordenes/selector-filtro";
import {
  ETIQUETA_PESTANA_TALLER,
  PESTANAS_TALLER,
  activosDeZona,
  sedesDeZona,
  talleresConConteo,
  vistaDeTaller,
  zonasDeTalleres,
  type PestanaTaller,
} from "./agregados";
import { DialogoDiagnostico } from "./dialogo-diagnostico";
import { DialogoIngreso } from "./dialogo-ingreso";

function Dias({ dias }: { dias: number }) {
  return (
    <StatusChip
      tono={TONO_SEMAFORO[semaforo(dias)]}
      etiqueta={`${formatNumero(dias)} ${dias === 1 ? "día" : "días"}`}
    />
  );
}

const COLUMNA_ACTIVO: ColumnDef<FilaTaller> = {
  id: "activo",
  header: "Activo",
  accessorFn: (f) => `${f.activo.serie} ${f.activo.descripcion}`,
  cell: ({ row }) => (
    <span className="flex min-w-0 flex-col">
      <span className="truncate font-medium text-texto tabular-nums">
        {row.original.activo.serie}
      </span>
      <span className="truncate text-xs text-texto-secundario">
        {row.original.activo.descripcion}
      </span>
    </span>
  ),
  meta: { etiquetaCsv: "Serie", valorCsv: (f) => f.activo.serie },
};

const COLUMNA_ESTATUS: ColumnDef<FilaTaller> = {
  id: "estatus",
  header: "Estatus",
  accessorFn: (f) => ETIQUETA_ESTATUS_ACTIVO[f.activo.estatus],
  cell: ({ row }) => (
    <StatusChip
      tono={TONO_ESTATUS_ACTIVO[row.original.activo.estatus]}
      etiqueta={ETIQUETA_ESTATUS_ACTIVO[row.original.activo.estatus]}
    />
  ),
};

const COLUMNA_DIAS: ColumnDef<FilaTaller> = {
  id: "dias",
  header: "Antigüedad",
  accessorFn: (f) => f.dias,
  cell: ({ row }) => <Dias dias={row.original.dias} />,
  meta: { alinear: "derecha" },
};

/**
 * Talleres (captura `p04-2`): filtro por zona y cinco pestañas. «Por sede»
 * muestra un taller con sus indicadores, sus entradas de 12 semanas y su
 * resumen por tipo; las demás, lo de todos los talleres de la zona. Desde aquí
 * se ingresa, se diagnostica, se abre la orden y se da salida (decisión 11).
 */
export function PantallaTalleres() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const puedeOperar = usePermiso("mantenimiento.talleres.operar");
  const sedes = useLista(repoSedes);
  const activos = useLista(repoActivos);
  const ingresos = useLista(repoIngresos);
  const ordenes = useLista(repoOrdenes);
  const tipos = useLista(repoTiposDeEquipo);
  const centros = useLista(repoCentros);
  const hoy = hoyReal();

  const [pestana, setPestana] = useState<PestanaTaller>("sede");
  const [eleccion, setEleccion] = useState<{
    sucursalId: string | null;
    zona: string | Todos;
    tallerId?: string;
  }>({ sucursalId: sucursalActivaId, zona: TODOS });
  const [ingresando, setIngresando] = useState(false);
  const [diagnosticando, setDiagnosticando] = useState<Activo | undefined>(undefined);
  const [abriendo, setAbriendo] = useState<FilaTaller | undefined>(undefined);
  const [saliendo, setSaliendo] = useState<FilaTaller | undefined>(undefined);

  const listas = [sedes, activos, ingresos, ordenes, tipos, centros];
  const error = listas.find((l) => l.error)?.error ?? null;
  const cargando = listas.some((l) => l.cargando);

  // La zona y el taller elegidos valen solo en la sucursal en que se eligieron.
  const zonas = zonasDeTalleres(sedes.datos);
  const vigente = eleccion.sucursalId === sucursalActivaId;
  const zona = vigente && zonas.includes(eleccion.zona) ? eleccion.zona : TODOS;
  const sedesZona = sedesDeZona(sedes.datos, zona);
  const filas = useMemo(
    () =>
      cargando ? [] : filasDeTaller(activos.datos, ingresos.datos, ordenes.datos, hoy),
    [cargando, activos.datos, ingresos.datos, ordenes.datos, hoy],
  );
  const filasZona = filas.filter((f) => sedesZona.some((s) => s.id === f.ingreso.sedeId));
  const talleres = talleresConConteo(sedesZona, filasZona);
  const tallerId =
    vigente && talleres.some((t) => t.sede.id === eleccion.tallerId)
      ? eleccion.tallerId
      : talleres[0]?.sede.id;
  const vista = tallerId
    ? vistaDeTaller(tallerId, filasZona, ingresos.datos, tipos.datos, hoy)
    : undefined;
  const resumen = vista?.resumen ?? resumenDeTaller([], tipos.datos);
  const activosZona = activosDeZona(activos.datos, zona);

  const elegir = (cambio: { zona?: string | Todos; tallerId?: string }) =>
    setEleccion({ sucursalId: sucursalActivaId, zona, tallerId, ...cambio });

  const columnaOrden: ColumnDef<FilaTaller> = {
    id: "orden",
    header: "Orden",
    accessorFn: (f) => f.orden?.folio,
    cell: ({ row }) => {
      const orden = row.original.orden;
      return orden ? (
        <span className="flex flex-col">
          <span className="tabular-nums">{orden.folio}</span>
          <span className="text-xs text-texto-secundario">
            {ETIQUETA_ESTADO_ORDEN[estadoVisible(orden, hoy)]}
          </span>
        </span>
      ) : (
        <span className="text-texto-terciario">Sin orden</span>
      );
    },
  };

  const columnaAcciones: ColumnDef<FilaTaller> = {
    id: "acciones",
    header: "",
    enableSorting: false,
    cell: ({ row }) => {
      if (!puedeOperar) return null;
      const { activo, orden } = row.original;
      if (activo.estatus === "POR_DIAGNOSTICAR") {
        return (
          <Button size="sm" variant="outline" onClick={() => setDiagnosticando(activo)}>
            Diagnosticar
          </Button>
        );
      }
      if (activo.estatus === "DIAGNOSTICADO") {
        return (
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setAbriendo(row.original)}>
              Abrir orden
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSaliendo(row.original)}>
              Dar salida
            </Button>
          </div>
        );
      }
      return orden && estaAbierta(orden) ? null : (
        <Button size="sm" variant="outline" onClick={() => setSaliendo(row.original)}>
          Dar salida
        </Button>
      );
    },
  };

  const columnasTaller = [
    COLUMNA_ACTIVO,
    COLUMNA_ESTATUS,
    COLUMNA_DIAS,
    columnaOrden,
    columnaAcciones,
  ];
  const vacio = (titulo: string) => <EmptyState icono={Warehouse} titulo={titulo} />;

  const centroDeTaller = (sedeId: string) =>
    centros.datos.find((c) => c.tipo === "TALLER" && c.referencia?.id === sedeId);

  return (
    <>
      <PageHeader
        titulo="Talleres"
        conteo={filas.length}
        descripcion="Equipos detenidos por taller, su antigüedad desde la entrada y la renta que dejan de generar."
        acciones={
          <SoloConPermiso permiso="mantenimiento.talleres.operar">
            <Button onClick={() => setIngresando(true)}>
              <LogIn /> Ingresar a taller
            </Button>
          </SoloConPermiso>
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
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <SelectorFiltro
              etiqueta="Filtrar por zona"
              todos="Todas las zonas"
              opciones={zonas.map((z) => ({ valor: z, etiqueta: z }))}
              valor={zona}
              onChange={(nueva) => elegir({ zona: nueva, tallerId: undefined })}
            />
          </div>
          <PillsFiltro<PestanaTaller>
            etiqueta="Vista de talleres"
            valor={pestana}
            onChange={setPestana}
            opciones={PESTANAS_TALLER.map((p) => ({
              valor: p,
              etiqueta: ETIQUETA_PESTANA_TALLER[p],
            }))}
          />

          {pestana === "sede" ? (
            <>
              {talleres.length > 0 ? (
                <PillsFiltro<string>
                  etiqueta="Taller"
                  valor={tallerId ?? ""}
                  onChange={(id) => elegir({ tallerId: id })}
                  opciones={talleres.map((t) => ({
                    valor: t.sede.id,
                    etiqueta: t.sede.nombre,
                    conteo: t.equipos,
                  }))}
                />
              ) : null}
              <KpiRow>
                <KpiCard
                  etiqueta="Equipos en el taller"
                  valor={formatNumero(resumen.equipos)}
                  cargando={cargando}
                />
                <KpiCard
                  etiqueta="Antigüedad promedio"
                  valor={`${formatNumero(resumen.antiguedadPromedio)} días`}
                  subtexto="desde la entrada"
                  cargando={cargando}
                />
                <KpiCard
                  etiqueta="Más de 30 días"
                  valor={formatNumero(resumen.mas30)}
                  subtexto={`${formatNumero(resumen.mas60)} con más de 60 días`}
                  tono={resumen.mas60 > 0 ? "peligro" : "alerta"}
                  cargando={cargando}
                />
                <KpiCard
                  etiqueta="Riesgo diario"
                  valor={<MoneyAmount valor={resumen.riesgoDiario} />}
                  subtexto="renta que no se genera por día"
                  cargando={cargando}
                />
              </KpiRow>
              <DataTable
                columnas={columnasTaller}
                datos={filasZona.filter((f) => f.ingreso.sedeId === tallerId)}
                cargando={cargando}
                idDeFila={(f) => f.ingreso.id}
                busqueda={{ marcador: "Buscar serie o equipo" }}
                exportar={{ nombreArchivo: "equipos-en-taller" }}
                vacio={vacio("El taller no tiene equipos")}
              />
              {vista ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  <SectionCard titulo="Entradas por semana">
                    <GraficaLineas
                      datos={vista.entradas}
                      claveX="semana"
                      series={[
                        { clave: "entradas", etiqueta: "Entradas", tono: "serie1" },
                      ]}
                      formatoValor={formatNumero}
                      etiqueta="Entradas al taller en las últimas 12 semanas"
                      alto={220}
                    />
                  </SectionCard>
                  <SectionCard titulo="Por tipo de equipo">
                    {vista.porTipo.length === 0 ? (
                      <p className="text-sm text-texto-secundario">
                        Sin equipos en el taller.
                      </p>
                    ) : (
                      <dl className="divide-y divide-borde text-sm">
                        {vista.porTipo.map((fila) => (
                          <div
                            key={fila.tipo.clave}
                            className="flex items-center justify-between gap-3 py-2"
                          >
                            <dt className="text-texto">{fila.tipo.nombre}</dt>
                            <dd className="text-texto-secundario tabular-nums">
                              {formatNumero(fila.total)} ·{" "}
                              {formatNumero(fila.porDiagnosticar)} por diagnosticar
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </SectionCard>
                </div>
              ) : null}
            </>
          ) : pestana === "diagnostico" ? (
            <DataTable
              columnas={[COLUMNA_ACTIVO, COLUMNA_DIAS, columnaAcciones]}
              datos={filasPorDiagnosticar(filasZona)}
              cargando={cargando}
              idDeFila={(f) => f.ingreso.id}
              busqueda={{ marcador: "Buscar serie o equipo" }}
              exportar={{ nombreArchivo: "por-diagnosticar" }}
              vacio={vacio("No hay equipos por diagnosticar")}
            />
          ) : pestana === "mantenimiento" ? (
            <DataTable
              columnas={columnasTaller}
              datos={filasEnMantenimiento(filasZona)}
              cargando={cargando}
              idDeFila={(f) => f.ingreso.id}
              busqueda={{ marcador: "Buscar serie o equipo" }}
              exportar={{ nombreArchivo: "en-mantenimiento" }}
              vacio={vacio("No hay equipos en mantenimiento")}
            />
          ) : pestana === "cilindros" ? (
            <TablaCilindros
              activos={cilindros(activosZona, tipos.datos)}
              hoy={hoy}
              cargando={cargando}
            />
          ) : (
            <TablaVencimientos
              filas={vencimientos(activosZona, hoy)}
              cargando={cargando}
            />
          )}
        </div>
      )}

      <DialogoIngreso
        abierto={ingresando}
        onAbiertoChange={setIngresando}
        activos={activos.datos}
        talleres={sedes.datos.filter((s) => s.tipo === "TALLER")}
        tallerId={tallerId}
      />
      <DialogoDiagnostico
        activo={diagnosticando}
        onCerrar={() => setDiagnosticando(undefined)}
      />
      {abriendo ? (
        <DialogoOrden
          abierto
          onAbiertoChange={(abrir) => {
            if (!abrir) setAbriendo(undefined);
          }}
          iniciales={{
            centroId: centroDeTaller(abriendo.ingreso.sedeId)?.id,
            activoId: abriendo.activo.id,
            equipo: etiquetaDeActivo(abriendo.activo),
            sedeId: abriendo.ingreso.sedeId,
          }}
          centroFijo
          guardar={(entrada) => abrirOrdenDeTaller(abriendo.activo.id, entrada)}
        />
      ) : null}
      {saliendo ? (
        <DialogoSalida
          key={saliendo.activo.id}
          activo={saliendo.activo}
          sedes={sedes.datos}
          onCerrar={() => setSaliendo(undefined)}
        />
      ) : null}
    </>
  );
}

function TablaCilindros({
  activos,
  hoy,
  cargando,
}: {
  activos: readonly Activo[];
  hoy: FechaISO;
  cargando: boolean;
}) {
  const columnas: ColumnDef<Activo>[] = [
    { id: "serie", header: "Serie", accessorFn: (a) => a.serie },
    {
      id: "descripcion",
      header: "Equipo",
      accessorFn: (a) => a.descripcion,
      meta: { textoLargo: true },
    },
    { id: "ubicacion", header: "Ubicación", accessorFn: (a) => a.ubicacion.nombre },
    {
      id: "estatus",
      header: "Estatus",
      accessorFn: (a) => ETIQUETA_ESTATUS_ACTIVO[a.estatus],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTATUS_ACTIVO[row.original.estatus]}
          etiqueta={ETIQUETA_ESTATUS_ACTIVO[row.original.estatus]}
        />
      ),
    },
    {
      id: "certificacion",
      header: "Certificación",
      accessorFn: (a) => a.certificacionHasta,
      cell: ({ row }) => {
        const fecha = row.original.certificacionHasta;
        if (!fecha) return null;
        const vencida = fecha < hoy;
        return (
          <StatusChip
            tono={vencida ? "rojo" : "verde"}
            etiqueta={`${vencida ? "Venció" : "Vigente al"} ${formatFecha(fecha)}`}
          />
        );
      },
    },
  ];
  return (
    <DataTable
      columnas={columnas}
      datos={[...activos]}
      cargando={cargando}
      idDeFila={(a) => a.id}
      busqueda={{ marcador: "Buscar serie" }}
      exportar={{ nombreArchivo: "cilindros" }}
      vacio={<EmptyState icono={Warehouse} titulo="No hay cilindros en la zona" />}
    />
  );
}

function TablaVencimientos({
  filas,
  cargando,
}: {
  filas: readonly Vencimiento[];
  cargando: boolean;
}) {
  const columnas: ColumnDef<Vencimiento>[] = [
    { id: "serie", header: "Serie", accessorFn: (v) => v.activo.serie },
    {
      id: "equipo",
      header: "Equipo",
      accessorFn: (v) => v.activo.descripcion,
      meta: { textoLargo: true },
    },
    {
      id: "concepto",
      header: "Concepto",
      accessorFn: (v) => ETIQUETA_CONCEPTO_VENCIMIENTO[v.concepto],
    },
    {
      id: "fecha",
      header: "Vence",
      accessorFn: (v) => v.fecha,
      cell: ({ row }) => formatFecha(row.original.fecha),
    },
    {
      id: "dias",
      header: "Situación",
      accessorFn: (v) => v.dias,
      cell: ({ row }) => {
        const dias = row.original.dias;
        return (
          <StatusChip
            tono={dias < 0 ? "rojo" : "ambar"}
            etiqueta={dias < 0 ? `Vencida hace ${-dias} días` : `En ${dias} días`}
          />
        );
      },
    },
  ];
  return (
    <DataTable
      columnas={columnas}
      datos={[...filas]}
      cargando={cargando}
      idDeFila={(v) => `${v.activo.id}-${v.concepto}`}
      busqueda={{ marcador: "Buscar serie" }}
      exportar={{ nombreArchivo: "vencimientos" }}
      vacio={
        <EmptyState
          icono={Warehouse}
          titulo="Sin vencimientos próximos"
          descripcion="Aquí salen las garantías y certificaciones que vencen en 60 días o menos, o ya vencidas."
        />
      }
    />
  );
}

/** Salida del taller: el activo regresa disponible al almacén elegido (por defecto, el último en que estuvo). */
function DialogoSalida({
  activo,
  sedes,
  onCerrar,
}: {
  activo: Activo;
  sedes: readonly Sede[];
  onCerrar: () => void;
}) {
  const almacenes = sedes.filter(
    (s) => s.tipo === "ALMACEN" && s.sucursalId === activo.sucursalId,
  );
  const [almacenId, setAlmacenId] = useState(ultimoAlmacen(activo, almacenes)?.id ?? "");
  const salir = useMutacion({
    ejecutar: (destino: string) => darSalidaDeTaller(activo.id, destino),
    exito: (a) => `${a.serie} regresó disponible a ${a.ubicacion.nombre}.`,
  });
  return (
    <Dialog
      open
      onOpenChange={(abrir) => {
        if (!abrir) onCerrar();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Dar salida a {activo.serie}</DialogTitle>
          <DialogDescription>
            Regresa disponible a un almacén de la sucursal. No debe tener órdenes
            abiertas.
          </DialogDescription>
        </DialogHeader>
        <Select
          items={Object.fromEntries(almacenes.map((a) => [a.id, a.nombre]))}
          value={almacenId || null}
          onValueChange={(valor) => setAlmacenId(valor ?? "")}
        >
          <SelectTrigger aria-label="Almacén destino" className="w-full">
            <SelectValue placeholder="Elige el almacén" />
          </SelectTrigger>
          <SelectContent>
            {almacenes.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DialogFooter>
          <Button variant="outline" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button
            disabled={!almacenId || salir.pendiente}
            onClick={async () => {
              const resultado = await salir.ejecutar(almacenId);
              if (resultado.ok) onCerrar();
            }}
          >
            Dar salida
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
