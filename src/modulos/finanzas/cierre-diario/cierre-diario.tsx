"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { CalendarCheck, Lock } from "lucide-react";

import {
  DataTable,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatFecha, formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";
import { cn } from "@/lib/utils";

import { SelectFiltro } from "../comun/piezas";
import { ETIQUETA_METODO_PAGO, METODOS_PAGO } from "../dominio/cuentas";
import {
  ETIQUETA_ESTADO_CIERRE,
  TONO_ESTADO_CIERRE,
  cierresPendientes,
  puedeIntegrar,
  puedeReabrir,
  totalEsperado,
  type CierreDiario,
  type EstadoCierre,
} from "../dominio/cierres";
import { repoCuentasBancarias, repoPagos } from "../datos/repositorios";
import { repoCierresDiarios } from "../datos/repositorios-cierres";
import { reabrirCierre } from "../datos/servicios-cierres";
import {
  COLOR_DIFERENCIA,
  ETIQUETA_ESTADO_TARJETA,
  TONO_ESTADO_TARJETA,
  filtrarCierres,
  tarjetasDelDia,
  tonoDeDiferencia,
  type FiltrosCierres,
  type TarjetaDeAsesor,
} from "./agregados";
import { DialogoCierre } from "./dialogo-cierre";
import { DialogoIntegrar } from "./dialogo-integrar";

const ESTADOS: readonly EstadoCierre[] = ["CERRADO", "DEPOSITADO"];

function Diferencia({ valor }: { valor: number | undefined }) {
  if (valor === undefined) return <span className="text-texto-secundario">—</span>;
  return (
    <MoneyAmount
      valor={valor}
      conSigno
      className={cn("font-medium", COLOR_DIFERENCIA[tonoDeDiferencia(valor)])}
    />
  );
}

/**
 * Cierre diario del asesor (diseño propio, por validar con Allan): para el día
 * elegido, una tarjeta por asesor con sus cobros por método, lo esperado, el
 * efectivo entregado y la diferencia. Cada asesor cierra su propio día; quien
 * integra ve a todos, deposita el efectivo en un banco o reabre un cierre.
 */
export function PantallaCierreDiario({ fechaInicial }: { fechaInicial?: FechaISO }) {
  const pagos = useLista(repoPagos);
  const cierres = useLista(repoCierresDiarios);
  const usuarios = useLista(repoUsuarios);
  const bancos = useLista(repoCuentasBancarias);
  const { usuario } = useSesion();
  const conPermisoDeIntegrar = usePermiso("finanzas.cierres.integrar");
  const puedeCerrar = usePermiso("finanzas.cierres.cerrar");
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();

  const [fecha, setFecha] = useState<FechaISO>(
    fechaInicial && fechaInicial <= fechaHoy ? fechaInicial : fechaHoy,
  );
  const [filtros, setFiltros] = useState<FiltrosCierres>({});
  const [cerrando, setCerrando] = useState<TarjetaDeAsesor | null>(null);
  const [integrando, setIntegrando] = useState<CierreDiario | null>(null);
  const [reabriendo, setReabriendo] = useState<CierreDiario | null>(null);

  const consultas = [pagos, cierres, usuarios, bancos];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const nombreUsuario = useMemo(
    () => new Map(usuarios.datos.map((u) => [u.id, u.nombre])),
    [usuarios.datos],
  );
  // Sin integrar, cada quien ve solo lo suyo (decisión 16).
  const visible = (asesorId: string) => conPermisoDeIntegrar || asesorId === usuario?.id;
  const tarjetas = tarjetasDelDia(
    pagos.datos,
    cierres.datos,
    fecha,
    nombreUsuario,
  ).filter((tarjeta) => visible(tarjeta.asesorId));
  const anteriores = filtrarCierres(
    cierres.datos.filter((cierre) => visible(cierre.asesorId)),
    filtros,
  );
  const pendientes = cierresPendientes(pagos.datos, cierres.datos, fechaHoy).filter((p) =>
    visible(p.asesorId),
  );
  const cobrado = tarjetas.reduce((total, tarjeta) => total + tarjeta.total, 0);
  const efectivo = tarjetas.reduce(
    (total, tarjeta) => total + tarjeta.esperado.EFECTIVO,
    0,
  );
  const diferencias = tarjetas.filter(
    (tarjeta) => tarjeta.diferencia !== undefined && tarjeta.diferencia !== 0,
  ).length;
  const opcionesAsesor = [...new Set(cierres.datos.map((cierre) => cierre.asesorId))]
    .filter(visible)
    .map((id) => ({ valor: id, etiqueta: nombreUsuario.get(id) ?? id }));

  const reabrir = useMutacion({
    ejecutar: (id: string) => reabrirCierre(id),
    exito: "Cierre reabierto: el día vuelve a admitir cobros.",
  });

  const columnas: ColumnDef<CierreDiario>[] = [
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (cierre) => cierre.fecha,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.fecha)}</span>
      ),
    },
    {
      id: "asesor",
      header: "Asesor",
      accessorFn: (cierre) => nombreUsuario.get(cierre.asesorId) ?? cierre.asesorId,
    },
    {
      id: "esperado",
      header: "Cobrado",
      accessorFn: (cierre) => totalEsperado(cierre.esperado),
      cell: ({ row }) => <MoneyAmount valor={totalEsperado(row.original.esperado)} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "entregado",
      header: "Efectivo entregado",
      accessorFn: (cierre) => cierre.efectivoEntregado,
      cell: ({ row }) => <MoneyAmount valor={row.original.efectivoEntregado} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "diferencia",
      header: "Diferencia",
      accessorFn: (cierre) => cierre.diferencia,
      cell: ({ row }) => <Diferencia valor={row.original.diferencia} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (cierre) => ETIQUETA_ESTADO_CIERRE[cierre.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_CIERRE[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_CIERRE[row.original.estado]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Cierre diario"
        descripcion="Corte del día por asesor: lo cobrado por forma de pago, el efectivo que entrega y su depósito al banco. Diseño propio, por validar con Allan."
      />

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cierre-fecha">Día</Label>
              <Input
                id="cierre-fecha"
                type="date"
                className="w-44"
                max={fechaHoy}
                value={fecha}
                onChange={(evento) =>
                  evento.target.value && setFecha(evento.target.value)
                }
              />
            </div>
          </div>

          <KpiRow>
            <KpiCard
              etiqueta="Cobrado del día"
              valor={formatMonedaCompacta(cobrado)}
              subtexto={`${formatNumero(tarjetas.length)} asesores con cobros`}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Efectivo esperado"
              valor={formatMonedaCompacta(efectivo)}
              subtexto="Lo que debe entregarse"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Días sin cerrar"
              valor={formatNumero(pendientes.length)}
              subtexto="De la última semana"
              tono={pendientes.length > 0 ? "alerta" : "neutro"}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Con diferencia"
              valor={formatNumero(diferencias)}
              subtexto="Cierres del día que no cuadran"
              tono={diferencias > 0 ? "peligro" : "neutro"}
              cargando={cargando}
            />
          </KpiRow>

          {tarjetas.length === 0 && !cargando ? (
            <EmptyState
              icono={CalendarCheck}
              titulo="Sin cobros ese día"
              descripcion="Elige otro día o registra un cobro en Cobranza multiforma."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {tarjetas.map((tarjeta) => (
                <SectionCard
                  key={tarjeta.asesorId}
                  titulo={tarjeta.nombre}
                  extra={
                    <StatusChip
                      tono={TONO_ESTADO_TARJETA[tarjeta.estado]}
                      etiqueta={ETIQUETA_ESTADO_TARJETA[tarjeta.estado]}
                    />
                  }
                >
                  <dl className="flex flex-col gap-1.5 text-sm">
                    {METODOS_PAGO.filter((metodo) => tarjeta.esperado[metodo] > 0).map(
                      (metodo) => (
                        <div key={metodo} className="flex justify-between gap-4">
                          <dt className="text-texto-secundario">
                            {ETIQUETA_METODO_PAGO[metodo]}
                          </dt>
                          <dd>
                            <MoneyAmount valor={tarjeta.esperado[metodo]} />
                          </dd>
                        </div>
                      ),
                    )}
                    <div className="flex justify-between gap-4 border-t border-borde pt-1.5">
                      <dt className="font-medium">Esperado</dt>
                      <dd>
                        <MoneyAmount valor={tarjeta.total} className="font-medium" />
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-texto-secundario">Efectivo entregado</dt>
                      <dd>
                        {tarjeta.efectivoEntregado === undefined ? (
                          "—"
                        ) : (
                          <MoneyAmount valor={tarjeta.efectivoEntregado} />
                        )}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-texto-secundario">Diferencia</dt>
                      <dd>
                        <Diferencia valor={tarjeta.diferencia} />
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex flex-wrap justify-end gap-2">
                    {!tarjeta.cierre &&
                    tarjeta.asesorId === usuario?.id &&
                    puedeCerrar ? (
                      <Button size="sm" onClick={() => setCerrando(tarjeta)}>
                        <Lock aria-hidden />
                        Cerrar mi día
                      </Button>
                    ) : null}
                    {tarjeta.cierre ? (
                      <SoloConPermiso permiso="finanzas.cierres.integrar">
                        {usuario && puedeReabrir(tarjeta.cierre, usuario.id).puede ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setReabriendo(tarjeta.cierre ?? null)}
                          >
                            Reabrir
                          </Button>
                        ) : null}
                        {puedeIntegrar(tarjeta.cierre).puede ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setIntegrando(tarjeta.cierre ?? null)}
                          >
                            Integrar al banco
                          </Button>
                        ) : null}
                      </SoloConPermiso>
                    ) : null}
                  </div>
                </SectionCard>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">Cierres anteriores</h2>
              <div className="flex flex-wrap gap-2">
                {conPermisoDeIntegrar ? (
                  <SelectFiltro
                    etiqueta="Asesor"
                    todos="Todos los asesores"
                    opciones={opcionesAsesor}
                    valor={filtros.asesorId}
                    onChange={(asesorId) =>
                      setFiltros((actual) => ({ ...actual, asesorId }))
                    }
                  />
                ) : null}
                <SelectFiltro
                  etiqueta="Estado"
                  todos="Todos los estados"
                  opciones={ESTADOS.map((estado) => ({
                    valor: estado,
                    etiqueta: ETIQUETA_ESTADO_CIERRE[estado],
                  }))}
                  valor={filtros.estado}
                  onChange={(estado) =>
                    setFiltros((actual) => ({
                      ...actual,
                      estado: ESTADOS.find((candidato) => candidato === estado),
                    }))
                  }
                />
              </div>
            </div>
            <DataTable
              columnas={columnas}
              datos={anteriores}
              cargando={cargando}
              idDeFila={(cierre) => cierre.id}
              onFilaClick={(cierre) => setFecha(cierre.fecha)}
              exportar={{ nombreArchivo: "cierres-diarios" }}
              filtrosActivos={
                filtros.asesorId !== undefined || filtros.estado !== undefined
              }
              onLimpiarFiltros={() => setFiltros({})}
              ocultarEnMovil={["entregado"]}
              vacio={
                <EmptyState
                  icono={CalendarCheck}
                  titulo="Aún no hay cierres"
                  descripcion="Cada asesor cierra su día al terminar su ruta."
                />
              }
            />
          </div>
        </>
      )}

      {cerrando ? (
        <DialogoCierre
          abierto
          onAbiertoChange={(abrir) => !abrir && setCerrando(null)}
          fecha={fecha}
          esperado={cerrando.esperado}
        />
      ) : null}

      {integrando ? (
        <DialogoIntegrar
          abierto
          onAbiertoChange={(abrir) => !abrir && setIntegrando(null)}
          cierre={integrando}
          asesor={nombreUsuario.get(integrando.asesorId) ?? integrando.asesorId}
          bancos={bancos.datos}
        />
      ) : null}

      <DialogoConfirmar
        abierto={reabriendo !== null}
        onAbiertoChange={(abrir) => !abrir && setReabriendo(null)}
        titulo="¿Reabrir el cierre?"
        descripcion="El día vuelve a admitir cobros y anulaciones de ese asesor; tendrá que cerrarlo otra vez."
        textoConfirmar="Reabrir cierre"
        onConfirmar={async () => {
          if (reabriendo) {
            const resultado = await reabrir.ejecutar(reabriendo.id);
            if (resultado.ok) {
              setReabriendo(null);
            }
          }
        }}
      />
    </>
  );
}
