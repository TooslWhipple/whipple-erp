"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { CheckCheck, FileCheck2, Inbox, Sparkles } from "lucide-react";

import {
  DataTable,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { repoClientes, repoProveedores } from "@/modulos/catalogos";
import {
  repoCuentasPorCobrar,
  repoCuentasPorPagar,
  repoFacturasSat,
} from "@/modulos/finanzas";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatFecha,
  formatMonedaCompacta,
  formatNumero,
} from "@/nucleo/formato";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { repoCuentasContables, repoPolizas } from "../datos/repositorios";
import {
  confirmarPolizasSugeridas,
  sugerirPolizasDeCfdi,
} from "../datos/servicios-automaticas";
import { DialogoPoliza } from "../polizas/dialogo-poliza";
import {
  ETIQUETA_TIPO_SUGERIDA,
  filasPorConfirmar,
  kpisPorConfirmar,
  type FilaPorConfirmar,
} from "./agregados";
import { PanelSugerida } from "./panel-sugerida";

const AVISO_SUCURSAL =
  "Elige una sucursal: las pólizas se confirman en la sucursal activa.";

/** UUID abreviado: los primeros ocho caracteres. */
function uuidCorto(uuid: string): string {
  return uuid.length > 8 ? `${uuid.slice(0, 8)}…` : uuid;
}

/**
 * Pólizas por confirmar (decisión 29; diseño propio, por validar con Allan):
 * los borradores que la contabilidad automática sugirió desde los CFDI del
 * Buzón SAT, la más antigua primero. Se confirman con un clic, se ajustan con
 * el diálogo de póliza o se descartan. `idInicial` abre el panel de
 * `/contabilidad/polizas-por-confirmar?id=<polizaId>`.
 */
export function PantallaPolizasPorConfirmar({ idInicial }: { idInicial?: string }) {
  const polizas = useLista(repoPolizas);
  const cuentas = useLista(repoCuentasContables);
  const cuentasPorCobrar = useLista(repoCuentasPorCobrar);
  const cuentasPorPagar = useLista(repoCuentasPorPagar);
  const facturas = useLista(repoFacturasSat);
  const clientes = useLista(repoClientes);
  const proveedores = useLista(repoProveedores);
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const puedeAplicar = usePermiso("contabilidad.polizas.aplicar");
  const sinSucursal = sucursalActivaId === null;
  const fechaHoy = hoy();

  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    idInicial ? { id: idInicial, abierto: true } : null,
  );
  const [ajustando, setAjustando] = useState<FilaPorConfirmar | null>(null);
  const [confirmandoTodas, setConfirmandoTodas] = useState(false);

  const consultas = [
    polizas,
    cuentas,
    cuentasPorCobrar,
    cuentasPorPagar,
    facturas,
    clientes,
    proveedores,
  ];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const filas = useMemo(
    () =>
      filasPorConfirmar(
        polizas.datos,
        cuentasPorCobrar.datos,
        cuentasPorPagar.datos,
        facturas.datos,
        new Map([
          ...clientes.datos.map((cliente) => [cliente.id, cliente.nombre] as const),
          ...proveedores.datos.map(
            (proveedor) => [proveedor.id, proveedor.nombre] as const,
          ),
        ]),
        fechaHoy,
      ),
    [
      polizas.datos,
      cuentasPorCobrar.datos,
      cuentasPorPagar.datos,
      facturas.datos,
      clientes.datos,
      proveedores.datos,
      fechaHoy,
    ],
  );
  const kpis = kpisPorConfirmar(filas, polizas.datos, fechaHoy);
  const confirmables = filas.filter((fila) => fila.motivo === undefined);
  const seleccionada = inspector
    ? filas.find((fila) => fila.poliza.id === inspector.id)
    : undefined;

  const sugerir = useMutacion({
    ejecutar: () => sugerirPolizasDeCfdi(),
    exito: (creadas) =>
      creadas.length === 0
        ? "No hay CFDI nuevos sin póliza."
        : `${formatCantidad(creadas.length, "póliza sugerida", "pólizas sugeridas")}: quedaron por confirmar.`,
  });
  const confirmarTodas = useMutacion({
    ejecutar: (ids: readonly string[]) => confirmarPolizasSugeridas(ids),
    exito: ({ confirmadas, fallidas }) =>
      fallidas.length === 0
        ? `${formatCantidad(confirmadas.length, "póliza confirmada", "pólizas confirmadas")}.`
        : `${formatCantidad(confirmadas.length, "póliza confirmada", "pólizas confirmadas")}; no pasaron ${fallidas
            .map((fallida) => `${fallida.folio} (${fallida.motivo})`)
            .join(", ")}.`,
  });

  const columnas: ColumnDef<FilaPorConfirmar>[] = [
    {
      id: "poliza",
      header: "Póliza",
      accessorFn: (fila) => fila.poliza.folio,
      cell: ({ row }) => (
        <span className="font-mono text-xs font-medium">{row.original.poliza.folio}</span>
      ),
    },
    {
      id: "cfdi",
      header: "CFDI",
      accessorFn: (fila) => fila.factura?.folio ?? fila.cuenta?.folio ?? "",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-mono text-xs">
            {row.original.factura?.folio ?? row.original.cuenta?.folio ?? "—"}
          </span>
          {row.original.factura ? (
            <span className="font-mono text-xs text-texto-secundario">
              {uuidCorto(row.original.factura.uuid)}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      id: "tercero",
      header: "Tercero",
      accessorFn: (fila) => fila.tercero,
      cell: ({ row }) => (
        <span className="block max-w-56 truncate">{row.original.tercero}</span>
      ),
    },
    {
      id: "tipo",
      header: "Tipo",
      accessorFn: (fila) => ETIQUETA_TIPO_SUGERIDA[fila.tipo],
    },
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (fila) => fila.poliza.fecha,
      cell: ({ row }) => formatFecha(row.original.poliza.fecha),
    },
    {
      id: "importe",
      header: "Importe",
      accessorFn: (fila) => fila.importe,
      cell: ({ row }) => <MoneyAmount valor={row.original.importe} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "antiguedad",
      header: "Antigüedad",
      accessorFn: (fila) => fila.antiguedad,
      cell: ({ row }) =>
        row.original.motivo ? (
          <StatusChip tono="rojo" etiqueta="Cuenta cancelada" />
        ) : (
          <StatusChip
            tono={row.original.antiguedad >= 5 ? "rojo" : "ambar"}
            etiqueta={
              row.original.antiguedad === 0
                ? "Hoy"
                : formatCantidad(row.original.antiguedad, "día", "días")
            }
          />
        ),
    },
  ];

  const botonSugerir = (
    <SoloConPermiso permiso="contabilidad.polizas.crear">
      <Button
        variant="outline"
        disabled={cargando || sinSucursal || sugerir.pendiente}
        title={sinSucursal ? "Elige una sucursal" : undefined}
        onClick={() => void sugerir.ejecutar(undefined)}
      >
        <Sparkles aria-hidden />
        {sugerir.pendiente ? "Sugiriendo…" : "Sugerir pólizas ahora"}
      </Button>
    </SoloConPermiso>
  );

  return (
    <>
      <PageHeader
        titulo="Pólizas por confirmar"
        conteo={filas.length}
        descripcion="Las pólizas que la contabilidad automática sugirió desde los CFDI del Buzón SAT: revisa, ajusta o confirma con un clic. Diseño propio, por validar con Allan."
        acciones={
          <>
            {botonSugerir}
            {puedeAplicar ? (
              <Button
                disabled={cargando || sinSucursal || confirmables.length === 0}
                title={sinSucursal ? "Elige una sucursal" : undefined}
                onClick={() => setConfirmandoTodas(true)}
              >
                <CheckCheck aria-hidden />
                Confirmar todas
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-3 text-sm text-texto-secundario">
        <Badge variant="outline">Conexión de demostración</Badge>
        <span>Los CFDI del Buzón SAT son simulados.</span>
      </div>

      {sinSucursal ? (
        <p role="alert" className="text-sm text-atencion">
          {AVISO_SUCURSAL}
        </p>
      ) : null}

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <KpiRow>
            <KpiCard
              etiqueta="Por confirmar"
              valor={formatNumero(kpis.porConfirmar)}
              subtexto={kpis.porConfirmar > 0 ? "Borradores de CFDI" : "Sin pendientes"}
              tono={kpis.porConfirmar > 0 ? "alerta" : "neutro"}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Importe"
              valor={formatMonedaCompacta(kpis.importe)}
              subtexto="Suma de los cargos"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="La más antigua"
              valor={
                kpis.masAntigua === null
                  ? "—"
                  : formatCantidad(kpis.masAntigua, "día", "días")
              }
              subtexto={
                kpis.masAntigua !== null && kpis.masAntigua >= 5
                  ? "Urgente: 5 días o más"
                  : "Desde que se sugirió"
              }
              tono={
                kpis.masAntigua !== null && kpis.masAntigua >= 5 ? "peligro" : "neutro"
              }
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Confirmadas hoy"
              valor={formatNumero(kpis.confirmadasHoy)}
              tono={kpis.confirmadasHoy > 0 ? "positivo" : "neutro"}
              cargando={cargando}
            />
          </KpiRow>

          <DataTable
            columnas={columnas}
            datos={filas}
            cargando={cargando}
            idDeFila={(fila) => fila.poliza.id}
            exportar={{ nombreArchivo: "polizas-por-confirmar" }}
            onFilaClick={(fila) => setInspector({ id: fila.poliza.id, abierto: true })}
            filaActivaId={inspector?.abierto ? inspector.id : undefined}
            ocultarEnMovil={["tipo", "fecha", "cfdi"]}
            vacio={
              <EmptyState
                icono={FileCheck2}
                titulo="No hay pólizas por confirmar"
                descripcion="Cuando registres un CFDI en el Buzón SAT, su póliza aparecerá aquí para que la confirmes."
                accion={
                  <Link
                    href="/finanzas/buzon-sat"
                    className={buttonVariants({ variant: "outline" })}
                  >
                    <Inbox aria-hidden />
                    Ir al Buzón SAT
                  </Link>
                }
              />
            }
          />
        </>
      )}

      <PanelSugerida
        abierto={inspector?.abierto ?? false}
        onCerrar={() => setInspector((actual) => actual && { ...actual, abierto: false })}
        fila={seleccionada}
        cuentas={cuentas.datos}
        sinSucursal={sinSucursal}
        onAjustar={(fila) => {
          setInspector((actual) => actual && { ...actual, abierto: false });
          setAjustando(fila);
        }}
      />

      <DialogoPoliza
        abierto={ajustando !== null}
        onAbiertoChange={(abrir) => !abrir && setAjustando(null)}
        poliza={ajustando?.poliza}
        cuentas={cuentas.datos}
      />

      <DialogoConfirmar
        abierto={confirmandoTodas}
        onAbiertoChange={setConfirmandoTodas}
        titulo={`¿Confirmar ${formatCantidad(confirmables.length, "póliza", "pólizas")}?`}
        descripcion="Se aplican y cuentan en la balanza y en los estados financieros. Las de cuentas canceladas no pasan."
        textoConfirmar="Confirmar todas"
        onConfirmar={async () => {
          const resultado = await confirmarTodas.ejecutar(
            filas.map((fila) => fila.poliza.id),
          );
          if (resultado.ok) setConfirmandoTodas(false);
        }}
      />
    </>
  );
}
