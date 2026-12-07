"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, ReceiptText } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PillsFiltro,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoCuentasPorPagar } from "@/modulos/finanzas";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatFecha, formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { nombreDe } from "./agregados";
import type { ContextoExpediente } from "./contexto";
import { DialogoEstimacion } from "./dialogo-estimacion";
import {
  ESTADO_ESTIMACION,
  OPCIONES_FILTRO_ESTIMACIONES,
  conteoEstimaciones,
  filasEstimaciones,
  filtrarEstimaciones,
  resumenEstimado,
  type FilaEstimacion,
  type FiltroEstimaciones,
} from "./estimaciones";
import { PanelEstimacion } from "./panel-estimacion";

/** Estimaciones del proyecto: registro, autorización (con su cuenta por pagar) y rechazo. */
export function PestanaEstimaciones({
  contratos,
  cortes,
  estimaciones,
  proveedores,
  usuarios,
  hoy,
}: ContextoExpediente) {
  const clienteConsultas = useQueryClient();
  const cuentas = useLista(repoCuentasPorPagar);
  const puedeRegistrar = usePermiso("obra.estimaciones.registrar");
  const [filtro, setFiltro] = useState<FiltroEstimaciones>("TODAS");
  const [registrando, setRegistrando] = useState(false);
  const [abiertaId, setAbiertaId] = useState<string | null>(null);

  const todas = useMemo(
    () => filasEstimaciones(estimaciones, contratos, usuarios),
    [estimaciones, contratos, usuarios],
  );
  const filas = useMemo(() => {
    const ids = new Set(filtrarEstimaciones(estimaciones, filtro).map((e) => e.id));
    return todas.filter((f) => ids.has(f.estimacion.id));
  }, [todas, estimaciones, filtro]);
  const conteo = conteoEstimaciones(estimaciones);
  const resumen = resumenEstimado(contratos, cortes, estimaciones, hoy);
  const totales = {
    estimado: resumen.reduce((s, r) => s + r.estimado, 0),
    autorizado: resumen.reduce((s, r) => s + r.autorizado, 0),
    porEstimar: resumen.reduce((s, r) => s + r.porEstimar, 0),
  };
  const abierta = todas.find((f) => f.estimacion.id === abiertaId);

  if (cuentas.error) {
    return (
      <EstadoError
        error={cuentas.error}
        onReintentar={() =>
          void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
        }
      />
    );
  }

  const columnas: ColumnDef<FilaEstimacion>[] = [
    {
      id: "numero",
      header: "Número",
      accessorFn: (f) => f.estimacion.numero,
      cell: ({ getValue }) => (
        <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
      ),
    },
    {
      id: "contrato",
      header: "Contrato",
      accessorFn: (f) => f.contrato.folio,
      cell: ({ getValue }) => (
        <span className="font-mono text-xs whitespace-nowrap">{getValue<string>()}</span>
      ),
    },
    {
      id: "periodo",
      header: "Periodo",
      accessorFn: (f) => f.estimacion.periodo.hasta,
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatFecha(row.original.estimacion.periodo.desde)}
          <span className="text-texto-secundario">
            {" – "}
            {formatFecha(row.original.estimacion.periodo.hasta)}
          </span>
        </span>
      ),
      meta: {
        valorCsv: (f) => `${f.estimacion.periodo.desde} a ${f.estimacion.periodo.hasta}`,
      },
    },
    {
      id: "bruto",
      header: "Bruto",
      accessorFn: (f) => f.importeBruto,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "amortizacion",
      header: "Amortización",
      accessorFn: (f) => f.amortizacionAnticipo,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha", etiquetaCsv: "Amortización de anticipo" },
    },
    {
      id: "fondo",
      header: "Fondo de garantía",
      accessorFn: (f) => f.fondoGarantia,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "neto",
      header: "Neto",
      accessorFn: (f) => f.importeNeto,
      cell: ({ getValue }) => (
        <MoneyAmount valor={getValue<number>()} className="font-medium" />
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (f) => ESTADO_ESTIMACION[f.estimacion.estado].etiqueta,
      cell: ({ row }) => (
        <StatusChip
          tono={ESTADO_ESTIMACION[row.original.estimacion.estado].tono}
          etiqueta={ESTADO_ESTIMACION[row.original.estimacion.estado].etiqueta}
        />
      ),
    },
    {
      id: "registro",
      header: "Registró",
      accessorFn: (f) => f.registro,
      cell: ({ getValue }) => <span className="truncate">{getValue<string>()}</span>,
    },
    {
      id: "autorizo",
      header: "Autorizó",
      accessorFn: (f) => f.autorizo,
      cell: ({ getValue }) => (
        <span className="truncate text-texto-secundario">{getValue<string>()}</span>
      ),
    },
  ];

  const botonRegistrar = (
    <Button onClick={() => setRegistrando(true)}>
      <Plus aria-hidden />
      Registrar estimación
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      <KpiRow>
        <KpiCard
          etiqueta="Estimado"
          valor={formatMonedaCompacta(totales.estimado)}
          subtexto="importe bruto, sin rechazadas"
        />
        <KpiCard
          etiqueta="Autorizado"
          valor={formatMonedaCompacta(totales.autorizado)}
          subtexto="costo real de la obra"
        />
        <KpiCard
          etiqueta="Por estimar"
          valor={formatMonedaCompacta(totales.porEstimar)}
          subtexto="validado en semanas cerradas"
        />
        <KpiCard
          etiqueta="Por autorizar"
          valor={formatNumero(conteo.POR_AUTORIZAR)}
          tono={conteo.POR_AUTORIZAR > 0 ? "alerta" : "neutro"}
          subtexto="estimaciones firmadas"
          onClick={() =>
            setFiltro(filtro === "POR_AUTORIZAR" ? "TODAS" : "POR_AUTORIZAR")
          }
          activo={filtro === "POR_AUTORIZAR"}
        />
      </KpiRow>

      <div className="flex flex-col gap-3">
        <BarraFiltros
          onLimpiar={filtro !== "TODAS" ? () => setFiltro("TODAS") : undefined}
        >
          <PillsFiltro<FiltroEstimaciones>
            etiqueta="Estado de la estimación"
            valor={filtro}
            onChange={setFiltro}
            opciones={OPCIONES_FILTRO_ESTIMACIONES.map((o) => ({
              ...o,
              conteo: conteo[o.valor],
            }))}
          />
        </BarraFiltros>
        <div className="flex justify-end">
          <SoloConPermiso permiso="obra.estimaciones.registrar">
            {botonRegistrar}
          </SoloConPermiso>
        </div>
        <DataTable
          columnas={columnas}
          datos={filas}
          cargando={cuentas.cargando}
          idDeFila={(f) => f.estimacion.id}
          busqueda={{ marcador: "Buscar por contrato o persona" }}
          exportar={{ nombreArchivo: "estimaciones-de-obra" }}
          onFilaClick={(f) => setAbiertaId(f.estimacion.id)}
          filaActivaId={abierta?.estimacion.id}
          filtrosActivos={filtro !== "TODAS"}
          onLimpiarFiltros={() => setFiltro("TODAS")}
          ocultarEnMovil={["periodo", "amortizacion", "fondo", "registro", "autorizo"]}
          vacio={
            <EmptyState
              icono={ReceiptText}
              titulo="Todavía no hay estimaciones"
              descripcion="Una estimación cobra el volumen validado en cortes de semanas ya cerradas."
              accion={puedeRegistrar ? botonRegistrar : undefined}
            />
          }
        />
      </div>

      <PanelEstimacion
        fila={abierta}
        contratista={abierta ? nombreDe(proveedores, abierta.contrato.proveedorId) : ""}
        cuenta={cuentas.datos.find((c) => c.id === abierta?.estimacion.cuentaPorPagarId)}
        usuarios={usuarios}
        onCerrar={() => setAbiertaId(null)}
      />
      <DialogoEstimacion
        abierto={registrando}
        onAbiertoChange={setRegistrando}
        contratos={contratos}
        cortes={cortes}
        estimaciones={estimaciones}
        hoy={hoy}
      />
    </div>
  );
}
