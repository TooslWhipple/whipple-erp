"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { History, ReceiptText, Wallet } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { ETIQUETA_FORMA_DE_COBRO, FORMAS_DE_COBRO } from "@/modulos/finanzas";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { sumar } from "@/nucleo/dinero";
import { hoy } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatFecha,
  formatMoneda,
  formatMomento,
} from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";
import { cn } from "@/lib/utils";

import { AvisoSinSucursal } from "../comun/aviso-sin-caja";
import {
  ETIQUETA_MOVIMIENTO_DE_CAJA,
  efectivoDisponible,
  esperadoPorForma,
  excedeElLimite,
} from "../dominio/caja";
import type {
  Caja,
  MovimientoDeCaja,
  SesionDeCaja,
  VentaDeMostrador,
} from "../dominio/tipos";
import {
  repoCajas,
  repoMovimientosDeCaja,
  repoSesiones,
  repoVentasDeMostrador,
} from "../datos/repositorios";
import { AperturaDeCaja } from "./dialogo-apertura";
import { DialogoCaja } from "./dialogo-caja";
import { DialogoCorte, claseDeDiferencia } from "./dialogo-corte";
import { DialogoCorteParcial, DialogoRetiro } from "./dialogo-movimiento";

type Dialogo = "retiro" | "parcial" | "corte";

/**
 * Caja (decisión 7 del sub-plan 14; de la captura de apertura, con el diseño
 * propio del ERP): apertura con fondo y paridad, indicadores y movimientos del
 * turno, retiros, cortes parciales y corte final por denominación, el
 * historial de turnos y el alta de cajas.
 */
export function PantallaCaja() {
  const { usuario, sucursalActivaId, cargando: cargandoSesion } = useSesion();
  const cajas = useLista(repoCajas);
  const sesiones = useLista(repoSesiones);
  const movimientos = useLista(repoMovimientosDeCaja);
  const ventas = useLista(repoVentasDeMostrador);
  const usuarios = useLista(repoUsuarios);
  const clientes = useLista(repoClientes);
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();
  const [dialogo, setDialogo] = useState<{ tipo: Dialogo; sesion: SesionDeCaja }>();
  const [cajaEditada, setCajaEditada] = useState<{ caja?: Caja }>();

  const consultas = [cajas, sesiones, movimientos, ventas, usuarios, clientes];
  const cargando = cargandoSesion || consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const nombreDeUsuario = useMemo(
    () => new Map(usuarios.datos.map((u) => [u.id, u.nombre])),
    [usuarios.datos],
  );
  const nombreDe = (usuarioId: string) => nombreDeUsuario.get(usuarioId) ?? usuarioId;
  const nombreDeCliente = useMemo(
    () => new Map(clientes.datos.map((c) => [c.id, c.nombre])),
    [clientes.datos],
  );
  const nombreDeCaja = useMemo(
    () => new Map(cajas.datos.map((c) => [c.id, c.nombre])),
    [cajas.datos],
  );

  const miSesion = usuario
    ? sesiones.datos.find((s) => s.estado === "ABIERTA" && s.cajeroId === usuario.id)
    : undefined;
  const miCaja = usuario
    ? cajas.datos.find((c) => c.usuarioId === usuario.id)
    : undefined;
  const cajasVisibles = miCaja ? [miCaja] : cajas.datos;
  const cerradas = sesiones.datos
    .filter((s) => s.estado === "CERRADA")
    .sort((a, b) => b.abiertaEn.localeCompare(a.abiertaEn));

  const reintentar = () =>
    void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] });

  const columnasHistorial: ColumnDef<SesionDeCaja>[] = [
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (s) => s.fecha,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.fecha)}</span>
      ),
    },
    {
      id: "caja",
      header: "Caja",
      accessorFn: (s) => nombreDeCaja.get(s.cajaId) ?? s.cajaId,
    },
    { id: "cajero", header: "Cajero", accessorFn: (s) => nombreDe(s.cajeroId) },
    {
      id: "diferencia",
      header: "Diferencia",
      accessorFn: (s) => s.corte?.diferencia ?? 0,
      cell: ({ row }) => {
        const diferencia = row.original.corte?.diferencia ?? 0;
        return (
          <span className={cn("font-medium tabular-nums", claseDeDiferencia(diferencia))}>
            {formatMoneda(diferencia)}
          </span>
        );
      },
      meta: { alinear: "derecha" },
    },
    {
      id: "fondo",
      header: "Fondo",
      accessorFn: (s) => s.fondoInicial,
      cell: ({ row }) => <MoneyAmount valor={row.original.fondoInicial} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "esperado",
      header: "Esperado",
      accessorFn: (s) => s.corte?.esperado ?? 0,
      cell: ({ row }) => <MoneyAmount valor={row.original.corte?.esperado ?? 0} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "contado",
      header: "Contado",
      accessorFn: (s) => s.corte?.contado ?? 0,
      cell: ({ row }) => <MoneyAmount valor={row.original.corte?.contado ?? 0} />,
      meta: { alinear: "derecha" },
    },
  ];

  const columnasCajas: ColumnDef<Caja>[] = [
    { id: "nombre", header: "Caja", accessorFn: (c) => c.nombre },
    {
      id: "asignada",
      header: "Asignada a",
      accessorFn: (c) => (c.usuarioId ? nombreDe(c.usuarioId) : "Sin asignar"),
    },
    {
      id: "limite",
      header: "Límite de efectivo",
      accessorFn: (c) => c.limiteDeEfectivo,
      cell: ({ row }) => <MoneyAmount valor={row.original.limiteDeEfectivo} />,
      meta: { alinear: "derecha" },
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Caja"
        descripcion="Apertura con fondo y paridad, retiros, cortes parciales y corte final por denominación. Diseño propio, por validar con Allan."
        acciones={<InsigniaDemostracion />}
      />

      {error ? (
        <EstadoError error={error} onReintentar={reintentar} />
      ) : sucursalActivaId === null ? (
        <AvisoSinSucursal />
      ) : cargando || !usuario ? (
        <KpiRow>
          {[
            "Fondo inicial",
            "Efectivo disponible",
            "Ventas del turno",
            "Límite de efectivo",
          ].map((etiqueta) => (
            <KpiCard key={etiqueta} etiqueta={etiqueta} valor="" cargando />
          ))}
        </KpiRow>
      ) : (
        <>
          {miSesion ? (
            <TurnoAbierto
              sesion={miSesion}
              caja={cajas.datos.find((c) => c.id === miSesion.cajaId)}
              movimientos={movimientos.datos.filter((m) => m.sesionId === miSesion.id)}
              porCobrar={ventas.datos.filter(
                (v) => v.sesionId === miSesion.id && v.estado === "POR_COBRAR",
              )}
              nombreDeCliente={(id) => nombreDeCliente.get(id) ?? id}
              onDialogo={(tipo) => setDialogo({ tipo, sesion: miSesion })}
            />
          ) : cajasVisibles.length === 0 ? (
            <EmptyState
              icono={Wallet}
              titulo="La sucursal no tiene cajas"
              descripcion="Da de alta una caja para empezar a vender."
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {cajasVisibles.map((caja) => (
                <AperturaDeCaja
                  key={caja.id}
                  caja={caja}
                  sesiones={sesiones.datos}
                  usuarioId={usuario.id}
                  nombreDe={nombreDe}
                  hoy={fechaHoy}
                />
              ))}
            </div>
          )}

          <div className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold">Turnos cerrados</h2>
            <DataTable
              columnas={columnasHistorial}
              datos={cerradas}
              idDeFila={(s) => s.id}
              ocultarEnMovil={["fondo", "esperado", "contado"]}
              vacio={
                <EmptyState
                  icono={History}
                  titulo="Aún no hay turnos cerrados"
                  descripcion="Cada corte final deja aquí su diferencia."
                />
              }
            />
          </div>

          <SoloConPermiso permiso="punto-de-venta.caja.administrar">
            <SectionCard
              titulo="Cajas"
              extra={
                <Button variant="outline" size="sm" onClick={() => setCajaEditada({})}>
                  Nueva caja
                </Button>
              }
            >
              <DataTable
                columnas={columnasCajas}
                datos={cajas.datos}
                idDeFila={(c) => c.id}
                onFilaClick={(caja) => setCajaEditada({ caja })}
                vacio={
                  <EmptyState
                    icono={Wallet}
                    titulo="Sin cajas"
                    descripcion="Da de alta la primera caja de la sucursal."
                  />
                }
              />
            </SectionCard>
          </SoloConPermiso>
        </>
      )}

      {dialogo ? (
        <>
          <DialogoRetiro
            abierto={dialogo.tipo === "retiro"}
            onAbiertoChange={(abierto) => !abierto && setDialogo(undefined)}
            sesion={dialogo.sesion}
            movimientos={movimientos.datos.filter(
              (m) => m.sesionId === dialogo.sesion.id,
            )}
          />
          <DialogoCorteParcial
            abierto={dialogo.tipo === "parcial"}
            onAbiertoChange={(abierto) => !abierto && setDialogo(undefined)}
            sesion={dialogo.sesion}
            movimientos={movimientos.datos.filter(
              (m) => m.sesionId === dialogo.sesion.id,
            )}
          />
          <DialogoCorte
            abierto={dialogo.tipo === "corte"}
            onAbiertoChange={(abierto) => !abierto && setDialogo(undefined)}
            sesion={dialogo.sesion}
            movimientos={movimientos.datos.filter(
              (m) => m.sesionId === dialogo.sesion.id,
            )}
          />
        </>
      ) : null}
      <DialogoCaja
        abierto={cajaEditada !== undefined}
        onAbiertoChange={(abierto) => !abierto && setCajaEditada(undefined)}
        caja={cajaEditada?.caja}
        usuarios={usuarios.datos.filter(
          (u) => u.activo && u.sucursalId === sucursalActivaId,
        )}
      />
    </>
  );
}

/** El turno abierto del usuario: indicadores, acciones, movimientos y ventas por cobrar. */
function TurnoAbierto({
  sesion,
  caja,
  movimientos,
  porCobrar,
  nombreDeCliente,
  onDialogo,
}: {
  sesion: SesionDeCaja;
  caja: Caja | undefined;
  movimientos: readonly MovimientoDeCaja[];
  porCobrar: VentaDeMostrador[];
  nombreDeCliente: (id: string) => string;
  onDialogo: (tipo: Dialogo) => void;
}) {
  const disponible = efectivoDisponible(sesion, movimientos);
  const ventasCobradas = movimientos.filter((m) => m.tipo === "VENTA").length;
  const porForma = esperadoPorForma(movimientos);
  const vendido = sumar(FORMAS_DE_COBRO.map((forma) => porForma[forma]));
  const desglose = FORMAS_DE_COBRO.filter((forma) => porForma[forma] > 0).map(
    (forma) => `${ETIQUETA_FORMA_DE_COBRO[forma]} ${formatMoneda(porForma[forma])}`,
  );
  const excede = caja ? excedeElLimite(caja, disponible) : false;
  const ordenados = [...movimientos].sort((a, b) =>
    b.registradoEn.localeCompare(a.registradoEn),
  );

  const columnasMovimientos: ColumnDef<MovimientoDeCaja>[] = [
    {
      id: "tipo",
      header: "Movimiento",
      accessorFn: (m) => ETIQUETA_MOVIMIENTO_DE_CAJA[m.tipo],
      cell: ({ row }) => (
        <StatusChip
          tono={row.original.tipo === "VENTA" ? "verde" : "ambar"}
          etiqueta={ETIQUETA_MOVIMIENTO_DE_CAJA[row.original.tipo]}
        />
      ),
    },
    {
      id: "hora",
      header: "Hora",
      accessorFn: (m) => m.registradoEn,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatMomento(row.original.registradoEn)}</span>
      ),
    },
    {
      id: "forma",
      header: "Forma",
      accessorFn: (m) => (m.forma ? ETIQUETA_FORMA_DE_COBRO[m.forma] : "Efectivo"),
    },
    {
      id: "monto",
      header: "Monto",
      accessorFn: (m) => m.monto,
      cell: ({ row }) => (
        <MoneyAmount
          valor={row.original.tipo === "VENTA" ? row.original.monto : -row.original.monto}
          conSigno
          className="font-medium"
        />
      ),
      meta: { alinear: "derecha" },
    },
    { id: "referencia", header: "Referencia", accessorFn: (m) => m.referencia },
  ];

  const columnasPorCobrar: ColumnDef<VentaDeMostrador>[] = [
    {
      id: "folio",
      header: "Venta",
      accessorFn: (v) => v.folio,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
    },
    { id: "cliente", header: "Cliente", accessorFn: (v) => nombreDeCliente(v.clienteId) },
    {
      id: "total",
      header: "Total",
      accessorFn: (v) => v.total,
      cell: ({ row }) => (
        <MoneyAmount valor={row.original.total} className="font-medium" />
      ),
      meta: { alinear: "derecha" },
    },
  ];

  return (
    <>
      <KpiRow>
        <KpiCard
          etiqueta="Fondo inicial"
          valor={formatMoneda(sesion.fondoInicial)}
          subtexto={`${caja?.nombre ?? sesion.cajaId} · paridad ${formatMoneda(sesion.tipoCambio)}`}
        />
        <KpiCard
          etiqueta="Efectivo disponible"
          valor={formatMoneda(disponible)}
          subtexto="Fondo y ventas en efectivo menos retiros"
          tono={excede ? "alerta" : undefined}
        />
        <KpiCard
          etiqueta="Ventas del turno"
          valor={formatMoneda(vendido)}
          subtexto={[
            formatCantidad(ventasCobradas, "venta cobrada", "ventas cobradas"),
            ...desglose,
            `${formatCantidad(porCobrar.length, "venta", "ventas")} por cobrar`,
          ].join(" · ")}
        />
        <KpiCard
          etiqueta="Límite de efectivo"
          valor={caja ? formatMoneda(caja.limiteDeEfectivo) : "Sin caja"}
          subtexto={excede ? "Hace falta un retiro" : "Dentro del límite"}
          tono={excede ? "alerta" : "positivo"}
        />
      </KpiRow>

      <SoloConPermiso permiso="punto-de-venta.caja.operar">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => onDialogo("retiro")}>
            Registrar retiro
          </Button>
          <Button variant="outline" onClick={() => onDialogo("parcial")}>
            Corte parcial
          </Button>
          <Button onClick={() => onDialogo("corte")}>Corte final</Button>
        </div>
      </SoloConPermiso>

      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Movimientos del turno</h2>
        <DataTable
          columnas={columnasMovimientos}
          datos={ordenados}
          idDeFila={(m) => m.id}
          ocultarEnMovil={["referencia"]}
          vacio={
            <EmptyState
              icono={ReceiptText}
              titulo="Aún no hay movimientos"
              descripcion="Las ventas cobradas, los retiros y los cortes parciales aparecen aquí."
            />
          }
        />
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Ventas por cobrar del turno</h2>
        <DataTable
          columnas={columnasPorCobrar}
          datos={porCobrar}
          idDeFila={(v) => v.id}
          vacio={
            <EmptyState
              icono={ReceiptText}
              titulo="Sin ventas por cobrar"
              descripcion="Las ventas que se dejan por cobrar no entran a la caja."
            />
          }
        />
      </div>
    </>
  );
}
