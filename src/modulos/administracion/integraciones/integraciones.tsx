"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";

import {
  CampoFormulario,
  DataTable,
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  ListaDesplegable,
  MotivoDeshabilitado,
  PageHeader,
  PanelDetalle,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { repoPolizas } from "@/modulos/contabilidad";
import { descargarArchivo } from "@/nucleo/csv";
import { USUARIO_SISTEMA } from "@/nucleo/datos/contexto";
import { RAIZ_CONSULTAS, useConsulta, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy, menorFecha, mesDe, mesesDelPeriodo, sumarMeses } from "@/nucleo/fechas";
import { formatCantidad, formatMesAnio, formatMomento } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { repoLotesDeSincronizacion } from "./datos/repositorios";
import {
  MOTIVO_SIN_CONTABILIDAD,
  MOTIVO_SIN_SUCURSAL,
  configuracionDeIntegracion,
  guardarConfiguracion,
  sincronizar,
  type ResultadoDeSincronizacion,
} from "./datos/servicios";
import {
  DESTINOS_ERP,
  ENTIDADES_SINCRONIZABLES,
  ETIQUETA_DESTINO,
  ETIQUETA_ENTIDAD,
  ETIQUETA_ESTADO_LOTE,
  TONO_ESTADO_LOTE,
} from "./dominio/exportacion";
import type {
  ConfiguracionDeIntegracion,
  EntidadSincronizable,
  LoteDeSincronizacion,
} from "./dominio/tipos";
import { esquemaConfiguracion, esquemaSincronizar } from "./esquemas";

const AUTOMATICO = "Automático";
const TODA_LA_EMPRESA = "Toda la empresa";
const MOTIVO_SIN_PERMISO_DE_CONFIGURAR =
  "Solo quien puede configurar la sincronización cambia estos valores.";

const OPCIONES_DESTINO = DESTINOS_ERP.map((destino) => ({
  valor: destino,
  etiqueta: ETIQUETA_DESTINO[destino],
}));

const OPCIONES_ENTIDAD = ENTIDADES_SINCRONIZABLES.map((entidad) => ({
  valor: entidad,
  etiqueta: ETIQUETA_ENTIDAD[entidad],
}));

/** Lo que dice el aviso al terminar: no se descarga nada si no hubo registros enviados. */
function avisoDeSincronizacion({ lote }: ResultadoDeSincronizacion): string {
  if (lote.estado === "SIN_DATOS") return "No había registros que sincronizar.";
  const rechazados = formatCantidad(lote.rechazados, "rechazado", "rechazados");
  if (lote.enviados === 0) {
    return `Se rechazaron ${rechazados}: no hay nada que descargar. Sus motivos están en la bitácora.`;
  }
  const enviados = formatCantidad(lote.enviados, "registro", "registros");
  return lote.rechazados > 0
    ? `Descargado: ${enviados}, ${rechazados}. Sus motivos están en la bitácora.`
    : `Descargado: ${enviados}.`;
}

interface BorradorDeConfiguracion {
  destino: ConfiguracionDeIntegracion["destino"];
  entidadesActivas: EntidadSincronizable[];
  automatica: boolean;
}

/** Pantalla Sincronización con ERP externo: configuración, envío a mano y bitácora de lotes. */
export function PantallaIntegraciones() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const puedeConfigurar = usePermiso("administracion.integraciones.configurar");
  const hayContabilidad = useSolucionActiva("contabilidad");

  const configuracion = useConsulta(
    ["administracion", "integraciones", "configuracion"],
    configuracionDeIntegracion,
  );
  const lotes = useLista(repoLotesDeSincronizacion);
  const usuarios = useLista(repoUsuarios);
  const sucursales = useLista(repoSucursales);
  const fechasDePolizas = useConsulta(
    [
      "administracion",
      "integraciones",
      "fechas-de-polizas",
      hayContabilidad,
      sucursalActivaId,
    ],
    async () =>
      hayContabilidad ? (await repoPolizas.listar()).map((poliza) => poliza.fecha) : [],
  );

  const [borrador, setBorrador] = useState<BorradorDeConfiguracion | null>(null);
  const [errorDeConfiguracion, setErrorDeConfiguracion] = useState<string>();
  const [entidadElegida, setEntidadElegida] = useState<EntidadSincronizable | null>(null);
  const [mesElegido, setMesElegido] = useState<string | null>(null);
  const [abierto, setAbierto] = useState<LoteDeSincronizacion | null>(null);

  const guardar = useMutacion({
    ejecutar: guardarConfiguracion,
    exito: "Configuración guardada.",
  });
  const sincronizarAhora = useMutacion({
    ejecutar: sincronizar,
    exito: avisoDeSincronizacion,
  });

  const fechaHoy = hoy();
  const mesAnterior = mesDe(sumarMeses(fechaHoy, -1));
  const puedeExportarPolizas = hayContabilidad && sucursalActivaId !== null;
  const entidad = entidadElegida ?? (puedeExportarPolizas ? "POLIZAS" : "CLIENTES");
  const mes = mesElegido ?? mesAnterior;
  const motivoDePolizas =
    entidad !== "POLIZAS"
      ? undefined
      : !hayContabilidad
        ? MOTIVO_SIN_CONTABILIDAD
        : sucursalActivaId === null
          ? MOTIVO_SIN_SUCURSAL
          : undefined;

  const opcionesDeMes = useMemo(() => {
    const desde = (fechasDePolizas.datos ?? []).reduce(
      menorFecha,
      sumarMeses(fechaHoy, -1),
    );
    return mesesDelPeriodo(desde, fechaHoy)
      .reverse()
      .map((valor) => ({ valor, etiqueta: formatMesAnio(valor) }));
  }, [fechasDePolizas.datos, fechaHoy]);

  const nombreDeUsuario = useMemo(
    () => new Map(usuarios.datos.map((usuario) => [usuario.id, usuario.nombre])),
    [usuarios.datos],
  );
  const nombreDeSucursal = useMemo(
    () => new Map(sucursales.datos.map((sucursal) => [sucursal.id, sucursal.nombre])),
    [sucursales.datos],
  );
  const filas = useMemo(
    () => [...lotes.datos].sort((a, b) => b.creadoEn.localeCompare(a.creadoEn)),
    [lotes.datos],
  );

  const valores: BorradorDeConfiguracion | undefined = borrador ?? configuracion.datos;
  const sucursalDe = (lote: LoteDeSincronizacion) =>
    lote.sucursalId
      ? (nombreDeSucursal.get(lote.sucursalId) ?? lote.sucursalId)
      : TODA_LA_EMPRESA;
  const quienLoCorrio = (lote: LoteDeSincronizacion) =>
    lote.usuarioId === USUARIO_SISTEMA
      ? AUTOMATICO
      : (nombreDeUsuario.get(lote.usuarioId) ?? lote.usuarioId);

  const cambiar = (cambios: Partial<BorradorDeConfiguracion>) => {
    if (!valores) return;
    setErrorDeConfiguracion(undefined);
    setBorrador({ ...valores, ...cambios });
  };

  const alternarEntidad = (cual: EntidadSincronizable, marcada: boolean) => {
    if (!valores) return;
    cambiar({
      entidadesActivas: marcada
        ? [...valores.entidadesActivas, cual]
        : valores.entidadesActivas.filter((otra) => otra !== cual),
    });
  };

  const guardarCambios = async () => {
    const resultado = esquemaConfiguracion.safeParse(valores);
    if (!resultado.success) {
      setErrorDeConfiguracion(resultado.error.issues[0]?.message);
      return;
    }
    const guardada = await guardar.ejecutar(resultado.data);
    if (guardada.ok) setBorrador(null);
  };

  const sincronizarYDescargar = async () => {
    const resultado = esquemaSincronizar.safeParse({
      entidad,
      periodo: entidad === "POLIZAS" ? mes : undefined,
    });
    if (!resultado.success) {
      toast.error(resultado.error.issues[0]?.message ?? "Revisa los datos.");
      return;
    }
    const enviada = await sincronizarAhora.ejecutar({
      ...resultado.data,
      automatica: false,
    });
    if (enviada.ok && enviada.salida.lote.enviados > 0) {
      descargarArchivo(enviada.salida.nombreArchivo, enviada.salida.csv);
    }
  };

  const columnas: ColumnDef<LoteDeSincronizacion>[] = [
    {
      id: "momento",
      header: "Momento",
      accessorFn: (lote) => lote.creadoEn,
      cell: ({ row }) => formatMomento(row.original.creadoEn),
    },
    {
      id: "destino",
      header: "Destino",
      accessorFn: (lote) => ETIQUETA_DESTINO[lote.destino],
    },
    {
      id: "entidad",
      header: "Entidad",
      accessorFn: (lote) => ETIQUETA_ENTIDAD[lote.entidad],
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (lote) => ETIQUETA_ESTADO_LOTE[lote.estado],
      cell: ({ row }) => (
        <span className="flex flex-wrap items-center gap-2">
          <StatusChip
            tono={TONO_ESTADO_LOTE[row.original.estado]}
            etiqueta={ETIQUETA_ESTADO_LOTE[row.original.estado]}
          />
          {row.original.automatico ? (
            <span className="text-xs text-texto-secundario">{AUTOMATICO}</span>
          ) : null}
        </span>
      ),
    },
    {
      id: "periodo",
      header: "Periodo",
      accessorFn: (lote) => (lote.periodo ? formatMesAnio(lote.periodo) : "—"),
    },
    {
      id: "sucursal",
      header: "Sucursal",
      accessorFn: sucursalDe,
    },
    {
      id: "enviados",
      header: "Enviados",
      accessorFn: (lote) => lote.enviados,
      meta: { alinear: "derecha" },
    },
    {
      id: "rechazados",
      header: "Rechazados",
      accessorFn: (lote) => lote.rechazados,
      meta: { alinear: "derecha" },
    },
  ];

  const error =
    configuracion.error ??
    lotes.error ??
    usuarios.error ??
    sucursales.error ??
    fechasDePolizas.error;
  const cargando = [configuracion, lotes, usuarios, sucursales, fechasDePolizas].some(
    (consulta) => consulta.cargando,
  );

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

  return (
    <>
      <PageHeader
        titulo="Sincronización con ERP externo"
        descripcion="Manda pólizas, clientes y proveedores a Dynamics, SAP u Odoo en un archivo CSV, sin recapturar."
        acciones={<InsigniaDemostracion />}
      />

      <SectionCard titulo="Configuración">
        {valores ? (
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <ListaDesplegable
                id="destino-erp"
                etiqueta="Se manda a"
                opciones={OPCIONES_DESTINO}
                valor={valores.destino}
                onChange={(destino) => cambiar({ destino })}
                disabled={!puedeConfigurar}
              />
              <label className="flex items-center gap-2 text-sm text-texto sm:self-end sm:pb-2">
                <Switch
                  checked={valores.automatica}
                  disabled={!puedeConfigurar}
                  onCheckedChange={(automatica) => cambiar({ automatica })}
                />
                Sincronizar sola cada día
              </label>
            </div>
            <CampoFormulario
              etiqueta="Qué se manda cada día"
              htmlFor="entidades-activas"
              error={errorDeConfiguracion}
              ayuda="Solo rige el envío automático: «Sincronizar ahora» ofrece las tres."
            >
              <div id="entidades-activas" className="flex flex-wrap gap-x-6 gap-y-2">
                {OPCIONES_ENTIDAD.map((opcion) => (
                  <div key={opcion.valor} className="flex items-center gap-2">
                    <Checkbox
                      id={`entidad-${opcion.valor}`}
                      checked={valores.entidadesActivas.includes(opcion.valor)}
                      disabled={!puedeConfigurar}
                      onCheckedChange={(marcada) =>
                        alternarEntidad(opcion.valor, marcada)
                      }
                    />
                    <Label htmlFor={`entidad-${opcion.valor}`}>{opcion.etiqueta}</Label>
                  </div>
                ))}
              </div>
            </CampoFormulario>
            {puedeConfigurar ? (
              <div>
                <Button
                  onClick={() => void guardarCambios()}
                  disabled={guardar.pendiente || borrador === null}
                >
                  {guardar.pendiente ? "Guardando…" : "Guardar"}
                </Button>
              </div>
            ) : (
              <MotivoDeshabilitado
                id="motivo-configurar"
                motivo={MOTIVO_SIN_PERMISO_DE_CONFIGURAR}
              />
            )}
          </div>
        ) : null}
      </SectionCard>

      <SectionCard titulo="Sincronizar ahora">
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <ListaDesplegable
              id="entidad-sincronizar"
              etiqueta="Qué se manda"
              opciones={OPCIONES_ENTIDAD}
              valor={entidad}
              onChange={setEntidadElegida}
            />
            {entidad === "POLIZAS" ? (
              <ListaDesplegable
                id="mes-sincronizar"
                etiqueta="Mes de las pólizas"
                opciones={opcionesDeMes}
                valor={mes}
                onChange={setMesElegido}
                motivo={motivoDePolizas}
              />
            ) : null}
          </div>
          <SoloConPermiso permiso="administracion.integraciones.sincronizar">
            <div>
              <Button
                onClick={() => void sincronizarYDescargar()}
                disabled={sincronizarAhora.pendiente || motivoDePolizas !== undefined}
                aria-describedby={motivoDePolizas ? "mes-sincronizar-motivo" : undefined}
              >
                <RefreshCw aria-hidden />
                {sincronizarAhora.pendiente
                  ? "Sincronizando…"
                  : "Sincronizar y descargar"}
              </Button>
            </div>
          </SoloConPermiso>
        </div>
      </SectionCard>

      <SectionCard titulo="Bitácora" sinPadding>
        <DataTable
          columnas={columnas}
          datos={filas}
          cargando={cargando}
          idDeFila={(lote) => lote.id}
          filaActivaId={abierto?.id}
          onFilaClick={setAbierto}
          ocultarEnMovil={["periodo", "sucursal", "enviados", "rechazados"]}
          vacio={
            <EmptyState
              icono={RefreshCw}
              titulo="Aún no hay sincronizaciones"
              descripcion="Cada envío, manual o automático, queda aquí con lo que se mandó y lo que se rechazó."
            />
          }
        />
      </SectionCard>

      <PanelDetalle
        abierto={abierto !== null}
        onCerrar={() => setAbierto(null)}
        titulo={
          abierto
            ? `${ETIQUETA_ENTIDAD[abierto.entidad]} a ${ETIQUETA_DESTINO[abierto.destino]}`
            : ""
        }
        estado={
          abierto ? (
            <StatusChip
              tono={TONO_ESTADO_LOTE[abierto.estado]}
              etiqueta={ETIQUETA_ESTADO_LOTE[abierto.estado]}
            />
          ) : undefined
        }
        secciones={
          abierto
            ? seccionesDelLote(abierto, sucursalDe(abierto), quienLoCorrio(abierto))
            : []
        }
      />
    </>
  );
}

/** Lo que enseña el detalle de un lote: su resumen, quién lo corrió y los motivos de rechazo. */
function seccionesDelLote(lote: LoteDeSincronizacion, sucursal: string, quien: string) {
  const sinMostrar = lote.rechazados - lote.motivosDeRechazo.length;
  return [
    {
      titulo: "Resumen",
      contenido: (
        <ul className="space-y-1">
          <li>Momento: {formatMomento(lote.creadoEn)}</li>
          {lote.periodo ? <li>Periodo: {formatMesAnio(lote.periodo)}</li> : null}
          <li>Sucursal: {sucursal}</li>
          <li>Enviados: {formatCantidad(lote.enviados, "registro", "registros")}</li>
          <li>Rechazados: {formatCantidad(lote.rechazados, "registro", "registros")}</li>
        </ul>
      ),
    },
    { titulo: "Quién lo corrió", contenido: quien },
    {
      titulo: "Motivos de rechazo",
      contenido:
        lote.motivosDeRechazo.length === 0 ? (
          "Sin rechazos."
        ) : (
          <>
            <ul className="space-y-1">
              {lote.motivosDeRechazo.map((rechazo) => (
                <li key={`${rechazo.referencia}-${rechazo.motivo}`}>
                  {rechazo.referencia}: {rechazo.motivo}
                </li>
              ))}
            </ul>
            {sinMostrar > 0 ? (
              <p className="mt-2 text-xs text-texto-secundario">
                Se muestran los primeros{" "}
                {formatCantidad(lote.motivosDeRechazo.length, "motivo", "motivos")};
                faltan {formatCantidad(sinMostrar, "registro", "registros")}.
              </p>
            ) : null}
          </>
        ),
    },
  ];
}
