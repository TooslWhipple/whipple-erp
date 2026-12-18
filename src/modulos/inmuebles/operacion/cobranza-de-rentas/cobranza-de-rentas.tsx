"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { CalendarClock, Play, ReceiptText, Send } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  KpiCard,
  KpiRow,
  MoneyAmount,
  MotivoDeshabilitado,
  PageHeader,
  PillsFiltro,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import {
  ETIQUETA_ESTADO_CUENTA,
  ETIQUETA_ETAPA_GESTION,
  ETIQUETA_RANGO_ANTIGUEDAD,
  TONO_ESTADO_CUENTA,
  TONO_ETAPA_GESTION,
  antiguedadSaldos,
  ejecutarCobranza,
  enviarLigaDePago,
  estadoDeCuenta,
  evaluarReglas,
  kpisCartera,
  repoCuentasPorCobrar,
  repoEnviosCobranza,
  repoPagos,
  repoReglasCobranza,
  repoSeguimientos,
  tableroDeCartera,
  urlDeLiga,
} from "@/modulos/finanzas";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatFecha,
  formatMoneda,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { ejecutarTarea } from "@/nucleo/programador";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repoContratos, repoLocales, repoPlazas } from "../../datos/repositorios";
import { ligaDeCobro } from "../datos/servicios-rentas";
import { cuentasDeRentaDeLocales } from "../dominio/rentas";
import { tareaEmisionDeRentas } from "../tareas";
import {
  META_COBRADO_AL_DIA,
  PESTANAS_RENTAS,
  avisosDeHoy,
  avisosDeRentasPorEnviar,
  cobradoAlDia,
  conteoPorPestana,
  contratosYPlazasQueFacturan,
  enviosDeHoy,
  facturadoDelMes,
  filasDeRentas,
  filtrarPorPestana,
  locatariosConAtraso,
  proximasFacturas,
  textoDeAvisos,
  type FilaDeRenta,
  type PestanaRentas,
  type ResultadoDeAvisos,
} from "./agregados";
import { DialogoCobro } from "./dialogo-cobro";
import { PanelSincronizacion } from "./panel-sincronizacion";

const MOTIVO_SIN_SUCURSAL = "Elige una sucursal";

function BotonEmitir({
  pendiente,
  onEmitir,
}: {
  pendiente: boolean;
  onEmitir: () => void;
}) {
  return (
    <SoloConPermiso permiso="inmuebles.rentas.operar">
      <Button disabled={pendiente} onClick={onEmitir}>
        <Play aria-hidden />
        {pendiente ? "Emitiendo…" : "Emitir rentas ahora"}
      </Button>
    </SoloConPermiso>
  );
}

/** Las acciones de una fila: cobrar, liga de pago y seguimiento en Finanzas. */
function AccionesDeRenta({
  fila,
  sucursalActivaId,
  conLigas,
  ligaEnCurso,
  onCobrar,
  onLiga,
}: {
  fila: FilaDeRenta;
  sucursalActivaId: string | null;
  conLigas: boolean;
  ligaEnCurso: string | undefined;
  onCobrar: () => void;
  onLiga: () => void;
}) {
  const { cuenta } = fila.tarjeta;
  const conSaldo = cuenta.saldo > 0;
  const motivoCobro =
    sucursalActivaId === null
      ? MOTIVO_SIN_SUCURSAL
      : cuenta.sucursalId !== sucursalActivaId
        ? "Es de otra sucursal"
        : undefined;
  const idMotivo = `motivo-cobro-${cuenta.id}`;
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {conSaldo ? (
        <SoloConPermiso permiso="inmuebles.rentas.operar">
          <div className="flex flex-col items-end gap-1">
            <Button
              size="sm"
              disabled={motivoCobro !== undefined}
              aria-describedby={motivoCobro ? idMotivo : undefined}
              onClick={onCobrar}
            >
              Cobrar
            </Button>
            {motivoCobro ? (
              <MotivoDeshabilitado id={idMotivo} motivo={motivoCobro} />
            ) : null}
          </div>
        </SoloConPermiso>
      ) : null}
      {conSaldo && conLigas ? (
        <SoloConPermiso permiso="finanzas.ligas.crear">
          <SoloConPermiso permiso="finanzas.ligas.enviar">
            <Button
              size="sm"
              variant="outline"
              disabled={ligaEnCurso === cuenta.id}
              onClick={onLiga}
            >
              <Send aria-hidden />
              {ligaEnCurso === cuenta.id ? "Enviando…" : "Liga de pago"}
            </Button>
          </SoloConPermiso>
        </SoloConPermiso>
      ) : null}
      <SoloConPermiso permiso="finanzas.cuentas-por-cobrar.ver">
        <Link
          href={`/finanzas/cuentas-por-cobrar?id=${cuenta.id}`}
          className={buttonVariants({ size: "sm", variant: "ghost" })}
        >
          Seguimiento
        </Link>
      </SoloConPermiso>
    </div>
  );
}

/**
 * Cobranza de rentas (sub-plan 12, captura p27-1): la vista del arrendador de
 * las rentas de locales que factura la tarea diaria por aniversario, con sus
 * recargos, la etapa de gestión de la cobranza automática y el cobro de renta
 * y recargos juntos. Los avisos y las ligas son simulados.
 */
export function PantallaCobranzaDeRentas() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const conAvisos = useSolucionActiva("cobranza-automatica");
  const conLigas = useSolucionActiva("pagos-y-conciliacion");
  const fechaHoy = hoy();

  const cuentas = useLista(repoCuentasPorCobrar);
  const contratos = useLista(repoContratos);
  const locales = useLista(repoLocales);
  const plazas = useLista(repoPlazas);
  const clientes = useLista(repoClientes);
  const seguimientos = useLista(repoSeguimientos);
  const envios = useLista(repoEnviosCobranza);
  const pagos = useLista(repoPagos);
  const reglas = useLista(repoReglasCobranza);
  const consultas = [
    cuentas,
    contratos,
    locales,
    plazas,
    clientes,
    seguimientos,
    envios,
    pagos,
    reglas,
  ];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const [pestana, setPestana] = useState<PestanaRentas>("TODAS");
  const [porCobrar, setPorCobrar] = useState<FilaDeRenta | undefined>(undefined);
  const [ligaEnCurso, setLigaEnCurso] = useState<string | undefined>(undefined);
  const [ultimaLiga, setUltimaLiga] = useState<
    { folio: string; url: string } | undefined
  >(undefined);

  const nombres = useMemo(
    () => new Map(clientes.datos.map((cliente) => [cliente.id, cliente.nombre])),
    [clientes.datos],
  );
  const rentas = useMemo(
    () => cuentasDeRentaDeLocales(cuentas.datos, contratos.datos),
    [cuentas.datos, contratos.datos],
  );
  const filas = useMemo(
    () =>
      filasDeRentas(
        tableroDeCartera(
          rentas,
          seguimientos.datos,
          envios.datos,
          pagos.datos,
          nombres,
          fechaHoy,
        ),
        contratos.datos,
        locales.datos,
        plazas.datos,
        seguimientos.datos,
      ),
    [
      rentas,
      seguimientos.datos,
      envios.datos,
      pagos.datos,
      nombres,
      fechaHoy,
      contratos.datos,
      locales.datos,
      plazas.datos,
    ],
  );
  const conteo = conteoPorPestana(filas);
  const visibles = filtrarPorPestana(filas, pestana);
  const cobrado = cobradoAlDia(rentas, fechaHoy);
  const atraso = locatariosConAtraso(rentas, fechaHoy);
  const facturan = contratosYPlazasQueFacturan(contratos.datos, locales.datos, fechaHoy);
  const proximas = proximasFacturas(
    contratos.datos,
    rentas,
    locales.datos,
    plazas.datos,
    fechaHoy,
  );
  const antiguedad = antiguedadSaldos(rentas, fechaHoy);
  // Lo que «Enviar avisos» mandaría ahora sobre estas rentas (la corrida es de toda la sucursal).
  const porEnviar = avisosDeRentasPorEnviar(
    evaluarReglas(reglas.datos, cuentas.datos, envios.datos, fechaHoy),
    rentas,
  );

  const emitir = useMutacion({
    ejecutar: () => ejecutarTarea(tareaEmisionDeRentas, false),
    exito: (ejecucion) => `Emisión de rentas: ${ejecucion.resumen}.`,
  });
  const avisar = useMutacion({
    ejecutar: async (): Promise<ResultadoDeAvisos> => {
      const antes = enviosDeHoy(await repoEnviosCobranza.listar(), rentas, fechaHoy);
      const cobranza = await ejecutarCobranza();
      const despues = enviosDeHoy(await repoEnviosCobranza.listar(), rentas, fechaHoy);
      return {
        deRentas: despues.ENVIADO - antes.ENVIADO,
        fallidosDeRentas: despues.FALLIDO - antes.FALLIDO,
        yaEnviadosHoy: antes.ENVIADO,
        yaFallidosHoy: antes.FALLIDO,
        cobranza,
      };
    },
    exito: textoDeAvisos,
  });
  const liga = useMutacion({
    ejecutar: async (cuentaId: string) => {
      const generada = await ligaDeCobro(cuentaId);
      await enviarLigaDePago(generada.id);
      return generada;
    },
    exito: (generada) => `Liga enviada: ${urlDeLiga(generada)}`,
  });

  async function enviarLiga(fila: FilaDeRenta) {
    setLigaEnCurso(fila.tarjeta.cuenta.id);
    const resultado = await liga.ejecutar(fila.tarjeta.cuenta.id);
    setLigaEnCurso(undefined);
    if (resultado.ok) {
      setUltimaLiga({
        folio: fila.tarjeta.cuenta.folio,
        url: urlDeLiga(resultado.salida),
      });
    }
  }

  const columnas: ColumnDef<FilaDeRenta>[] = [
    {
      id: "locatario",
      header: "Locatario",
      accessorFn: (f) => f.tarjeta.cliente,
    },
    {
      id: "folio",
      header: "Folio",
      accessorFn: (f) => f.tarjeta.cuenta.folio,
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.tarjeta.cuenta.folio}</span>
      ),
    },
    {
      id: "monto",
      header: "Monto",
      accessorFn: (f) => f.tarjeta.cuenta.total,
      cell: ({ row }) => <MoneyAmount valor={row.original.tarjeta.cuenta.total} />,
    },
    {
      id: "vence",
      header: "Vence",
      accessorFn: (f) => f.tarjeta.cuenta.fechaVencimiento ?? "",
      cell: ({ row }) => {
        const vence = row.original.tarjeta.cuenta.fechaVencimiento;
        return <span className="tabular-nums">{vence ? formatFecha(vence) : "—"}</span>;
      },
    },
    {
      id: "estatus",
      header: "Estatus",
      accessorFn: (f) =>
        ETIQUETA_ESTADO_CUENTA[estadoDeCuenta(f.tarjeta.cuenta, fechaHoy)],
      cell: ({ row }) => {
        const estado = estadoDeCuenta(row.original.tarjeta.cuenta, fechaHoy);
        return (
          <StatusChip
            tono={TONO_ESTADO_CUENTA[estado]}
            etiqueta={ETIQUETA_ESTADO_CUENTA[estado]}
          />
        );
      },
    },
    {
      id: "inmueble",
      header: "Inmueble",
      accessorFn: (f) => f.inmueble,
    },
    {
      id: "aniversario",
      header: "Aniversario",
      accessorFn: (f) => f.aniversario,
      cell: ({ row }) => (
        <span className="tabular-nums">Día {row.original.aniversario}</span>
      ),
    },
    {
      id: "etapa",
      header: "Etapa de gestión",
      accessorFn: (f) => ETIQUETA_ETAPA_GESTION[f.tarjeta.etapa],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ETAPA_GESTION[row.original.tarjeta.etapa]}
          etiqueta={ETIQUETA_ETAPA_GESTION[row.original.tarjeta.etapa]}
        />
      ),
    },
    {
      id: "seguimiento",
      header: "Último seguimiento",
      accessorFn: (f) => f.ultimoSeguimiento?.creadoEn ?? "",
      cell: ({ row }) => {
        const ultimo = row.original.ultimoSeguimiento;
        return ultimo ? (
          <span className="flex flex-col">
            <span className="tabular-nums">
              {formatFecha(ultimo.creadoEn.slice(0, 10))}
            </span>
            <span className="line-clamp-1 text-xs text-texto-secundario">
              {ultimo.descripcion}
            </span>
          </span>
        ) : (
          <span className="text-texto-secundario">Sin seguimiento</span>
        );
      },
    },
    {
      id: "acciones",
      header: () => <span className="sr-only">Acciones</span>,
      enableSorting: false,
      cell: ({ row }) => (
        <AccionesDeRenta
          fila={row.original}
          sucursalActivaId={sucursalActivaId}
          conLigas={conLigas}
          ligaEnCurso={ligaEnCurso}
          onCobrar={() => setPorCobrar(row.original)}
          onLiga={() => void enviarLiga(row.original)}
        />
      ),
    },
  ];

  const sinRentas = !cargando && rentas.length === 0;

  return (
    <>
      <PageHeader
        titulo="Cobranza de rentas"
        descripcion={
          <span className="inline-flex flex-wrap items-center gap-2">
            Rentas por aniversario, recargos y cobranza de los locales
            <InsigniaDemostracion />
          </span>
        }
        acciones={
          <>
            {conAvisos ? (
              <SoloConPermiso permiso="finanzas.cobranza-automatica.ejecutar">
                <div className="flex flex-col items-end gap-1">
                  <Button
                    variant="outline"
                    disabled={sucursalActivaId === null || avisar.pendiente}
                    aria-describedby={
                      sucursalActivaId === null ? "motivo-enviar-avisos" : undefined
                    }
                    onClick={() => void avisar.ejecutar(undefined)}
                  >
                    <Send aria-hidden />
                    {avisar.pendiente
                      ? "Enviando…"
                      : cargando
                        ? "Enviar avisos"
                        : `Enviar avisos (${formatNumero(porEnviar)})`}
                  </Button>
                  {sucursalActivaId === null ? (
                    <MotivoDeshabilitado
                      id="motivo-enviar-avisos"
                      motivo={MOTIVO_SIN_SUCURSAL}
                    />
                  ) : null}
                </div>
              </SoloConPermiso>
            ) : null}
            <BotonEmitir
              pendiente={emitir.pendiente}
              onEmitir={() => void emitir.ejecutar(undefined)}
            />
          </>
        }
      />
      <p className="text-sm text-texto-secundario">
        {cargando
          ? "Contando los contratos que facturan…"
          : `${formatCantidad(facturan.contratos, "contrato factura", "contratos facturan")} renta, de ${formatCantidad(facturan.plazas, "plaza", "plazas")}. En la demostración solo factura una lista de contratos; los que se firman durante la demostración no facturan. Avisos y ligas de pago son simulados${conAvisos ? "; «Enviar avisos» corre la cobranza automática de toda la sucursal" : ""}.`}
      </p>

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : sinRentas ? (
        <EmptyState
          icono={ReceiptText}
          titulo="Sin rentas todavía"
          descripcion="La tarea diaria emite la renta de cada contrato en su aniversario. Emítelas ahora para no esperar."
          accion={
            <BotonEmitir
              pendiente={emitir.pendiente}
              onEmitir={() => void emitir.ejecutar(undefined)}
            />
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Facturado del mes"
              valor={formatMoneda(facturadoDelMes(rentas, fechaHoy))}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Cobrado al día"
              valor={cobrado === null ? "Sin dato" : formatPorcentaje(cobrado)}
              subtexto={`Meta ${formatPorcentaje(META_COBRADO_AL_DIA, 0)}`}
              tono={
                cobrado === null
                  ? "neutro"
                  : cobrado >= META_COBRADO_AL_DIA
                    ? "positivo"
                    : "alerta"
              }
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Cartera vencida"
              valor={formatMoneda(kpisCartera(rentas, fechaHoy).vencido)}
              tono={atraso.total > 0 ? "peligro" : "neutro"}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Locatarios con atraso"
              valor={formatNumero(atraso.total)}
              subtexto={`${formatNumero(atraso.graves)} con más de 60 días`}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Avisos de hoy"
              valor={formatNumero(avisosDeHoy(envios.datos, rentas, fechaHoy))}
              cargando={cargando}
            />
          </KpiRow>

          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <SectionCard titulo="Antigüedad de saldos">
              {cargando ? (
                <p className="text-sm text-texto-secundario">Cargando…</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {antiguedad.map((franja) => (
                    <li
                      key={franja.rango}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="text-texto-secundario">
                        {ETIQUETA_RANGO_ANTIGUEDAD[franja.rango]}
                      </span>
                      <span className="flex items-baseline gap-3">
                        <span className="text-xs text-texto-secundario">
                          {formatCantidad(franja.cuentas, "cuenta", "cuentas")}
                        </span>
                        <MoneyAmount valor={franja.monto} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
            <SectionCard titulo="Próximas facturas por aniversario">
              {cargando ? (
                <p className="text-sm text-texto-secundario">Cargando…</p>
              ) : proximas.length === 0 ? (
                <EmptyState
                  icono={CalendarClock}
                  titulo="Sin aniversarios en los próximos 7 días"
                />
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {proximas.map((proxima) => (
                    <li
                      key={`${proxima.contratoId}-${proxima.fecha}`}
                      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
                    >
                      <span className="min-w-0">
                        <span className="block truncate">
                          {nombres.get(proxima.clienteId) ?? proxima.clienteId}
                        </span>
                        <span className="block truncate text-xs text-texto-secundario">
                          {proxima.inmueble}
                        </span>
                      </span>
                      <span className="flex items-baseline gap-3">
                        <span className="text-texto-secundario tabular-nums">
                          {formatFecha(proxima.fecha)}
                        </span>
                        <MoneyAmount valor={proxima.subtotal} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
            <PanelSincronizacion
              rentas={rentas}
              pagos={pagos.datos}
              cargando={cargando}
              hoy={fechaHoy}
            />
          </div>

          {ultimaLiga ? (
            <p className="text-sm text-texto-secundario" aria-live="polite">
              Liga de {ultimaLiga.folio}:{" "}
              <span className="font-mono break-all text-texto">{ultimaLiga.url}</span>
            </p>
          ) : null}

          <SectionCard
            titulo={
              <PillsFiltro<PestanaRentas>
                etiqueta="Rentas por estado"
                opciones={PESTANAS_RENTAS.map((opcion) => ({
                  ...opcion,
                  conteo: cargando ? undefined : conteo[opcion.valor],
                }))}
                valor={pestana}
                onChange={setPestana}
              />
            }
            sinPadding
          >
            <DataTable
              columnas={columnas}
              datos={visibles}
              cargando={cargando}
              tamanoPagina={15}
              busqueda={{ marcador: "Buscar locatario, folio o inmueble" }}
              exportar={{ nombreArchivo: `rentas-${fechaHoy}` }}
              idDeFila={(f) => f.tarjeta.cuenta.id}
              ocultarEnMovil={[
                "estatus",
                "inmueble",
                "aniversario",
                "etapa",
                "seguimiento",
              ]}
              vacio={
                <EmptyState
                  icono={ReceiptText}
                  titulo="Sin rentas en esta pestaña"
                  descripcion="Cambia de pestaña para ver las demás rentas."
                />
              }
            />
          </SectionCard>
        </div>
      )}

      <DialogoCobro
        cuenta={porCobrar?.tarjeta.cuenta}
        cuentas={rentas}
        locatario={porCobrar?.tarjeta.cliente ?? ""}
        onCerrar={() => setPorCobrar(undefined)}
      />
    </>
  );
}
