"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, Route } from "lucide-react";

import {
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
  PanelDetalle,
  SectionCard,
  SoloConPermiso,
  StatusChip,
  MotivoDeshabilitado,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useConsulta, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatFecha, formatMoneda, formatNumero } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { repoRutas, repoUnidadesDeReparto } from "../datos/repositorios";
import { cancelarRuta, cerrarRuta, iniciarRuta } from "../datos/servicios";
import { costoDeRuta, parametrosDeTraslado } from "../datos/traslados";
import {
  kmPlaneadosDe,
  llegadasPlaneadasDe,
  ubicacionDeSucursalSiExiste,
} from "../datos/ubicacion";
import { paradaResuelta } from "../dominio/monitor";
import { nombreDeParada } from "../dominio/rutas";
import {
  ETIQUETA_ESTADO_PARADA,
  ETIQUETA_ESTADO_RUTA,
  ETIQUETA_TIPO_RUTA,
  TONO_ESTADO_PARADA,
  TONO_ESTADO_RUTA,
  type RutaDeReparto,
} from "../dominio/tipos";
import {
  modeloPlaneador,
  rutaDePin,
  type FilaAsesor,
  type FilaReparto,
} from "./agregados";
import { DialogoNuevaRuta } from "./dialogo-nueva-ruta";
import { PanelParametrosDeTraslado } from "./parametros-de-traslado";

const MOTIVO_SIN_SUCURSAL = "Elige una sucursal para programar rutas.";
const MOTIVO_SIN_UBICACION =
  "La sucursal no tiene ubicación en el mapa: no se pueden programar rutas.";
const motivoCargando = (que: string) => `Cargando ${que}…`;
const motivoError = (que: string) =>
  `No se pudieron cargar ${que}: reintenta antes de programar.`;
const MOTIVO_INICIAR_OTRO_DIA =
  "Una ruta solo se inicia el día para el que está programada.";
const MOTIVO_CERRAR_SIN_RESOLVER = "Resuelve todas las paradas antes de cerrar.";

/** «hoy» o «el 17 dic 2026»: completa los textos que dependen del día que se mira. */
function textoDelDia(fecha: FechaISO, fechaHoy: FechaISO): string {
  return fecha === fechaHoy ? "hoy" : `el ${formatFecha(fecha)}`;
}

type AccionDeRuta = "iniciar" | "cerrar" | "cancelar";

const TEXTO_ACCION: Readonly<Record<AccionDeRuta, { titulo: string; boton: string }>> = {
  iniciar: { titulo: "Iniciar la ruta", boton: "Iniciar" },
  cerrar: { titulo: "Cerrar la ruta", boton: "Cerrar" },
  cancelar: { titulo: "Cancelar la ruta", boton: "Cancelar ruta" },
};

/** Panel «Asesores»: una fila por ruta de visitas con su avance y semáforo. */
function PanelAsesores({
  filas,
  dia,
  seleccionadaId,
  onElegir,
}: {
  filas: readonly FilaAsesor[];
  /** «hoy» o «el …»: el día que se mira. */
  dia: string;
  seleccionadaId: string | null;
  onElegir: (rutaId: string) => void;
}) {
  return (
    <SectionCard titulo="Asesores">
      {filas.length === 0 ? (
        <p className="text-sm text-texto-secundario">No hay rutas de visitas {dia}.</p>
      ) : (
        <ul className="grid gap-1">
          {filas.map((f) => (
            <li key={f.rutaId}>
              <button
                type="button"
                onClick={() => onElegir(f.rutaId)}
                aria-pressed={f.rutaId === seleccionadaId}
                className="grid w-full min-w-0 gap-1.5 rounded-md px-2 py-2 text-left hover:bg-superficie-hundida aria-pressed:bg-superficie-hundida"
              >
                <span className="flex min-w-0 items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-texto">
                    {f.vendedor}
                  </span>
                  <StatusChip tono={f.tono} etiqueta={f.semaforo} />
                </span>
                <BarraProgreso
                  valor={f.fraccion}
                  tono={f.tono}
                  etiqueta={`Avance de ${f.vendedor}`}
                />
                <span className="flex flex-wrap justify-between gap-x-3 text-xs text-texto-secundario tabular-nums">
                  <span>{f.avance}</span>
                  <span>
                    {f.km} · {f.costo}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

/**
 * Planeador de rutas: las rutas del día elegido (hoy, de entrada) de los
 * asesores (visitas) y del reparto en el mapa, el avance de cada asesor, la
 * tabla del reparto, el detalle de cada ruta con sus acciones, «Nueva ruta» y
 * los parámetros de traslado. Al programar una ruta, la vista pasa a su día.
 */
export function PantallaPlaneador() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const puedeOperar = usePermiso("logistica.planeador.crear");
  const rutas = useLista(repoRutas);
  const unidades = useLista(repoUnidadesDeReparto);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const parametros = useConsulta(["logistica", "parametros"], parametrosDeTraslado);

  const [seleccionadaId, setSeleccionadaId] = useState<string | null>(null);
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [dialogoAbierto, setDialogoAbierto] = useState(false);
  const [accion, setAccion] = useState<AccionDeRuta | null>(null);

  const fechaHoy = hoy();
  const [fecha, setFecha] = useState<FechaISO>(fechaHoy);
  const esHoy = fecha === fechaHoy;
  const dia = textoDelDia(fecha, fechaHoy);
  const rutasDelDia = useMemo(
    () => rutas.datos.filter((r) => r.fecha === fecha),
    [rutas.datos, fecha],
  );
  const claveRutas = rutasDelDia.map((r) => `${r.id}@${r.actualizadoEn}`).join("|");
  const costos = useConsulta(["logistica", "costos-de-rutas", claveRutas], async () =>
    Object.fromEntries(
      await Promise.all(
        rutasDelDia.map(async (r) => [r.id, await costoDeRuta(r)] as const),
      ),
    ),
  );

  const nombres = useMemo(
    () => Object.fromEntries(usuarios.datos.map((u) => [u.id, u.nombre])),
    [usuarios.datos],
  );
  const nombresDeClientes = useMemo(
    () => new Map(clientes.datos.map((c) => [c.id, c.nombre])),
    [clientes.datos],
  );
  const modelo = useMemo(
    () =>
      modeloPlaneador({
        rutas: rutasDelDia,
        unidades: unidades.datos,
        nombres,
        costos: costos.datos ?? {},
        hoy: fechaHoy,
        seleccionadaId,
      }),
    [rutasDelDia, unidades.datos, nombres, costos.datos, fechaHoy, seleccionadaId],
  );
  const vendedores = useMemo(
    () =>
      usuarios.datos
        .filter(
          (u) =>
            u.esVendedor &&
            u.activo &&
            (sucursalActivaId === null || u.sucursalId === sucursalActivaId),
        )
        .map((u) => ({ valor: u.id, etiqueta: u.nombre, descripcion: u.cargo })),
    [usuarios.datos, sucursalActivaId],
  );

  const listas = [rutas, unidades, clientes, usuarios];
  const error =
    listas.find((l) => l.error)?.error ?? parametros.error ?? costos.error ?? null;
  const cargando = listas.some((l) => l.cargando);

  const elegida: RutaDeReparto | undefined = rutasDelDia.find(
    (r) => r.id === seleccionadaId,
  );

  const mutacion = useMutacion({
    ejecutar: ({ tipo, rutaId }: { tipo: AccionDeRuta; rutaId: string }) =>
      tipo === "iniciar"
        ? iniciarRuta(rutaId)
        : tipo === "cerrar"
          ? cerrarRuta(rutaId)
          : cancelarRuta(rutaId),
    exito: (ruta) =>
      `Ruta ${ruta.folio}: ${ETIQUETA_ESTADO_RUTA[ruta.estado].toLowerCase()}.`,
  });

  function elegir(rutaId: string) {
    setSeleccionadaId(rutaId);
    setPanelAbierto(true);
  }

  function cambiarDia(nueva: FechaISO) {
    setFecha(nueva);
    setSeleccionadaId(null);
    setPanelAbierto(false);
  }

  async function confirmarAccion() {
    if (!accion || !elegida) return;
    const resultado = await mutacion.ejecutar({ tipo: accion, rutaId: elegida.id });
    if (resultado.ok) setAccion(null);
  }

  const sinSucursal = sucursalActivaId === null;
  const base = sucursalActivaId ? ubicacionDeSucursalSiExiste(sucursalActivaId) : null;
  // El diálogo decide entre reparto y visitas por las unidades, ofrece los
  // vendedores de los usuarios y nombra las paradas con los clientes: solo se
  // abre con todas esas listas cargadas, para que una lista vacía signifique
  // «no hay» y no «aún no llegan» o «falló la carga».
  const listasDelDialogo = [
    { lista: unidades, que: "las unidades de reparto" },
    { lista: usuarios, que: "los vendedores" },
    { lista: clientes, que: "los clientes" },
  ];
  const conError = listasDelDialogo.find((l) => l.lista.error);
  const enCarga = listasDelDialogo.find((l) => l.lista.cargando);
  const dialogoListo = !conError && !enCarga;
  const motivoSinNuevaRuta = sinSucursal
    ? MOTIVO_SIN_SUCURSAL
    : base === null
      ? MOTIVO_SIN_UBICACION
      : conError
        ? motivoError(conError.que)
        : enCarga
          ? motivoCargando(enCarga.que)
          : null;
  const reintentar = () =>
    void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] });

  const botonNueva = (
    <SoloConPermiso permiso="logistica.planeador.crear">
      <div className="flex flex-col items-end gap-1">
        <Button
          disabled={motivoSinNuevaRuta !== null}
          aria-describedby={
            motivoSinNuevaRuta ? "planeador-motivo-nueva-ruta" : undefined
          }
          onClick={() => setDialogoAbierto(true)}
        >
          <Plus aria-hidden />
          Nueva ruta
        </Button>
        {motivoSinNuevaRuta ? (
          <MotivoDeshabilitado
            id="planeador-motivo-nueva-ruta"
            motivo={motivoSinNuevaRuta}
          />
        ) : null}
      </div>
    </SoloConPermiso>
  );

  const columnas: ColumnDef<FilaReparto>[] = [
    {
      id: "folio",
      header: "Ruta",
      accessorFn: (f) => f.folio,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-texto">{row.original.nombre}</span>
          <span className="truncate text-xs text-texto-secundario">
            {row.original.folio}
          </span>
        </span>
      ),
    },
    { id: "unidad", header: "Unidad", accessorFn: (f) => f.unidad },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (f) => ETIQUETA_ESTADO_RUTA[f.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_RUTA[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_RUTA[row.original.estado]}
        />
      ),
    },
    { id: "paradas", header: "Entregas", accessorFn: (f) => f.paradas },
    { id: "salida", header: "Salida", accessorFn: (f) => f.salida },
    {
      id: "km",
      header: "Km",
      accessorFn: (f) => f.km,
      cell: ({ getValue }) => (
        <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "costo",
      header: "Costo",
      accessorFn: (f) => f.costo,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
    { id: "operador", header: "Operador", accessorFn: (f) => f.operador },
  ];

  const { indicadores } = modelo;
  const sinUnidades = !unidades.cargando && unidades.datos.length === 0;

  return (
    <>
      <PageHeader
        titulo="Planeador de rutas"
        conteo={indicadores.rutas}
        descripcion={`Rutas de los asesores y del reparto del ${formatFecha(fecha)}.`}
        acciones={botonNueva}
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="planeador-dia">Día</Label>
          <Input
            id="planeador-dia"
            type="date"
            className="w-44"
            value={fecha}
            onChange={(evento) => evento.target.value && cambiarDia(evento.target.value)}
          />
        </div>
        {esHoy ? null : (
          <Button variant="outline" onClick={() => cambiarDia(fechaHoy)}>
            Volver a hoy
          </Button>
        )}
      </div>

      <KpiRow>
        <KpiCard
          etiqueta="Rutas del día"
          valor={formatNumero(indicadores.rutas)}
          subtexto={`${formatNumero(modelo.asesores.length)} de visitas, ${formatNumero(modelo.reparto.length)} de reparto`}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Paradas"
          valor={formatNumero(indicadores.paradas)}
          subtexto="visitas y entregas planeadas"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Km planeados"
          valor={`${formatNumero(indicadores.km)} km`}
          subtexto="ida y vuelta, aproximados"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Costo de traslado"
          valor={formatMoneda(indicadores.costo)}
          subtexto={
            parametros.datos
              ? `a ${formatMoneda(parametros.datos.costoPorKm)} por km`
              : "km × costo por km"
          }
          cargando={cargando || costos.cargando}
        />
      </KpiRow>

      {error ? (
        <EstadoError error={error} onReintentar={reintentar} />
      ) : (
        <div className="flex flex-col gap-4">
          {!cargando && rutasDelDia.length === 0 ? (
            <EmptyState
              icono={Route}
              titulo={`No hay rutas ${dia}`}
              descripcion={
                sinUnidades
                  ? "Esta sucursal no tiene unidades de reparto: programa rutas de visitas para los asesores."
                  : "Programa la ruta de un asesor o del reparto con «Nueva ruta»."
              }
              accion={
                puedeOperar && motivoSinNuevaRuta === null ? (
                  <Button onClick={() => setDialogoAbierto(true)}>
                    <Plus aria-hidden />
                    Nueva ruta
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div className="flex min-w-0 flex-col gap-2">
                <Mapa
                  pines={modelo.pines}
                  trayectos={modelo.trayectos}
                  seleccionadoId={null}
                  onSeleccionar={(pinId) => {
                    const rutaId = rutaDePin(pinId);
                    if (rutaId) elegir(rutaId);
                  }}
                  altura={460}
                  etiqueta={`Mapa de las rutas del ${formatFecha(fecha)}`}
                />
                <p className="text-xs text-texto-secundario">
                  Línea continua: visitas, en el color de su avance (las de un día por
                  venir, en el de su estado). Línea punteada: reparto, en el color de su
                  estado. El rombo es la sucursal. Trayectos en línea recta, distancias
                  aproximadas.
                </p>
              </div>
              <PanelAsesores
                filas={modelo.asesores}
                dia={dia}
                seleccionadaId={seleccionadaId}
                onElegir={elegir}
              />
            </div>
          )}

          {modelo.reparto.length > 0 ? (
            <SectionCard titulo="Reparto" sinPadding>
              <DataTable
                columnas={columnas}
                datos={modelo.reparto}
                cargando={cargando}
                idDeFila={(f) => f.rutaId}
                filaActivaId={seleccionadaId ?? undefined}
                onFilaClick={(f) => elegir(f.rutaId)}
                ocultarEnMovil={["salida", "km", "costo", "operador"]}
              />
            </SectionCard>
          ) : null}

          <PanelParametrosDeTraslado parametros={parametros.datos} />
        </div>
      )}

      <PanelDetalle
        abierto={panelAbierto && elegida !== undefined}
        onCerrar={() => {
          setPanelAbierto(false);
          setSeleccionadaId(null);
        }}
        titulo={elegida?.nombre ?? "Ruta"}
        subtitulo={
          elegida
            ? `${elegida.folio} · ${ETIQUETA_TIPO_RUTA[elegida.tipo]} · sale ${elegida.salida}`
            : undefined
        }
        estado={
          elegida ? (
            <StatusChip
              tono={TONO_ESTADO_RUTA[elegida.estado]}
              etiqueta={ETIQUETA_ESTADO_RUTA[elegida.estado]}
            />
          ) : null
        }
        secciones={
          elegida
            ? [
                {
                  titulo: "Resumen",
                  contenido: (
                    <p className="tabular-nums">
                      {formatNumero(kmPlaneadosDe(elegida))} km ·{" "}
                      {formatMoneda(costos.datos?.[elegida.id] ?? 0)} de traslado
                      {elegida.salidaReal ? ` · salió ${elegida.salidaReal}` : ""}
                    </p>
                  ),
                },
                {
                  titulo: "Paradas",
                  contenido: (
                    <ParadasDeRuta ruta={elegida} nombresDeClientes={nombresDeClientes} />
                  ),
                },
              ]
            : []
        }
        acciones={
          elegida && puedeOperar ? (
            <AccionesDeRuta
              ruta={elegida}
              esDeHoy={elegida.fecha === fechaHoy}
              deshabilitado={sinSucursal || mutacion.pendiente}
              onAccion={setAccion}
            />
          ) : null
        }
      />

      {sucursalActivaId && base && dialogoListo ? (
        <DialogoNuevaRuta
          abierto={dialogoAbierto}
          onAbiertoChange={setDialogoAbierto}
          sucursalId={sucursalActivaId}
          base={base}
          hoy={fechaHoy}
          fechaInicial={fecha > fechaHoy ? fecha : fechaHoy}
          unidades={unidades.datos}
          vendedores={vendedores}
          nombresDeClientes={nombresDeClientes}
          parametros={parametros.datos}
          onProgramada={(ruta) => {
            setFecha(ruta.fecha);
            setPanelAbierto(false);
            setSeleccionadaId(ruta.id);
          }}
        />
      ) : null}

      <DialogoConfirmar
        abierto={accion !== null}
        onAbiertoChange={(abrir) => {
          if (!abrir) setAccion(null);
        }}
        titulo={accion ? TEXTO_ACCION[accion].titulo : ""}
        descripcion={
          elegida && accion === "cancelar"
            ? `La ruta ${elegida.folio} se cancela y sus pedidos pendientes vuelven a estar por repartir.`
            : elegida && accion === "cerrar"
              ? `La ruta ${elegida.folio} se cierra como completada si todas sus paradas se cumplieron, o incompleta si no.`
              : elegida
                ? `La ruta ${elegida.folio} sale ahora.`
                : ""
        }
        textoConfirmar={accion ? TEXTO_ACCION[accion].boton : undefined}
        destructivo={accion === "cancelar"}
        onConfirmar={confirmarAccion}
      />
    </>
  );
}

function ParadasDeRuta({
  ruta,
  nombresDeClientes,
}: {
  ruta: RutaDeReparto;
  nombresDeClientes: ReadonlyMap<string, string>;
}) {
  const llegadas = llegadasPlaneadasDe(ruta);
  return (
    <ol className="grid gap-2">
      {ruta.paradas.map((p, i) => (
        <li key={p.id} className="flex min-w-0 items-start gap-3">
          <span className="w-5 shrink-0 text-right font-medium tabular-nums">
            {p.orden}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-medium">
              {nombreDeParada(p, nombresDeClientes)}
            </span>
            <span className="truncate text-xs text-texto-secundario">{p.motivo}</span>
            {p.motivoDeCierre ? (
              <span className="text-xs text-texto-secundario">«{p.motivoDeCierre}»</span>
            ) : null}
          </span>
          <span className="flex shrink-0 flex-col items-end gap-1">
            <StatusChip
              tono={TONO_ESTADO_PARADA[p.estado]}
              etiqueta={ETIQUETA_ESTADO_PARADA[p.estado]}
            />
            <span className="text-xs text-texto-secundario tabular-nums">
              {p.llegadaReal ? `llegó ${p.llegadaReal}` : `llega ${llegadas[i] ?? "—"}`}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function AccionesDeRuta({
  ruta,
  esDeHoy,
  deshabilitado,
  onAccion,
}: {
  ruta: RutaDeReparto;
  /** Una ruta de otro día se puede cancelar, pero no iniciar. */
  esDeHoy: boolean;
  deshabilitado: boolean;
  onAccion: (accion: AccionDeRuta) => void;
}) {
  const todasResueltas = ruta.paradas.every(paradaResuelta);
  const vigente = ruta.estado === "PROGRAMADA" || ruta.estado === "EN_CURSO";
  if (!vigente) return null;
  const motivo =
    ruta.estado === "PROGRAMADA"
      ? esDeHoy
        ? null
        : MOTIVO_INICIAR_OTRO_DIA
      : todasResueltas
        ? null
        : MOTIVO_CERRAR_SIN_RESOLVER;
  const idMotivo = `ruta-${ruta.id}-motivo`;
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="outline"
          disabled={deshabilitado}
          onClick={() => onAccion("cancelar")}
        >
          Cancelar ruta
        </Button>
        {ruta.estado === "PROGRAMADA" ? (
          <Button
            disabled={deshabilitado || motivo !== null}
            aria-describedby={motivo ? idMotivo : undefined}
            onClick={() => onAccion("iniciar")}
          >
            Iniciar
          </Button>
        ) : (
          <Button
            disabled={deshabilitado || motivo !== null}
            aria-describedby={motivo ? idMotivo : undefined}
            onClick={() => onAccion("cerrar")}
          >
            Cerrar
          </Button>
        )}
      </div>
      {motivo ? <MotivoDeshabilitado id={idMotivo} motivo={motivo} /> : null}
    </div>
  );
}
