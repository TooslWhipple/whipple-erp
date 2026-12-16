"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowDownToLine, Landmark, LoaderCircle, Play } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SegmentedControl,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import {
  formatMomento,
  formatMonedaCompacta,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { ejecutarTarea } from "@/nucleo/programador";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";

import { nombreDeBanco } from "../comun/dialogo-pago";
import { SelectFiltro } from "../comun/piezas";
import {
  ETIQUETA_ESTADO_DEPOSITO,
  TONO_ESTADO_DEPOSITO,
  type DepositoBancario,
} from "../dominio/conciliacion";
import { indicadoresDeConciliacion } from "../dominio/indicadores-pagos";
import { repoCuentasBancarias, repoCuentasPorCobrar } from "../datos/repositorios";
import { repoDepositos } from "../datos/repositorios-pagos";
import { recibirDepositoDeDemostracion } from "../datos/servicios-pagos";
import { tareaConciliacionAutomatica } from "../tareas-pagos";
import {
  ETIQUETA_PESTANA_CONCILIACION,
  PESTANAS_CONCILIACION,
  conteoPorPestana,
  filtrarDepositos,
  textoDeIdentificacionDe,
  type PestanaConciliacion,
} from "./agregados";
import { PanelDeposito } from "./panel-deposito";

/**
 * Conciliación bancaria (pagos STP y liga de pago, captura p23-1): los
 * depósitos que llegan al banco se identifican por liga, CLABE única,
 * referencia o monto y se aplican solos a la factura más antigua; los que no
 * se identifican esperan a que alguien elija el cliente. `idInicial` abre el
 * panel de `/finanzas/conciliacion?id=<depositoId>` (lo usan las alertas).
 */
export function PantallaConciliacion({ idInicial }: { idInicial?: string }) {
  const depositos = useLista(repoDepositos);
  const bancos = useLista(repoCuentasBancarias);
  const cuentas = useLista(repoCuentasPorCobrar);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();

  const [pestana, setPestana] = useState<PestanaConciliacion>("TODOS");
  const [bancoId, setBancoId] = useState<string | undefined>(undefined);
  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    idInicial ? { id: idInicial, abierto: true } : null,
  );

  const consultas = [depositos, bancos, cuentas, clientes, usuarios];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const nombreBanco = useMemo(
    () => new Map(bancos.datos.map((banco) => [banco.id, nombreDeBanco(banco)])),
    [bancos.datos],
  );
  const nombreCliente = useMemo(
    () => new Map(clientes.datos.map((cliente) => [cliente.id, cliente.nombre])),
    [clientes.datos],
  );
  const folioDeCuenta = useMemo(
    () => new Map(cuentas.datos.map((cuenta) => [cuenta.id, cuenta.folio])),
    [cuentas.datos],
  );
  const filas = useMemo(
    () => filtrarDepositos(depositos.datos, pestana, bancoId),
    [depositos.datos, pestana, bancoId],
  );
  const conteo = conteoPorPestana(depositos.datos, bancoId);
  const indicadores = indicadoresDeConciliacion(depositos.datos, fechaHoy);
  const seleccionado = inspector
    ? depositos.datos.find((deposito) => deposito.id === inspector.id)
    : undefined;
  const bancosConDepositos = bancos.datos
    .filter((banco) => depositos.datos.some((d) => d.cuentaBancariaId === banco.id))
    .map((banco) => ({ valor: banco.id, etiqueta: nombreDeBanco(banco) }));

  const ejecutar = useMutacion({
    ejecutar: () => ejecutarTarea(tareaConciliacionAutomatica, false),
    exito: (ejecucion) => `Conciliación: ${ejecucion.resumen}.`,
  });
  const recibir = useMutacion({
    ejecutar: () => recibirDepositoDeDemostracion(),
    exito: (deposito) =>
      `Llegó un depósito de ${deposito.ordenante}. Pulsa «Ejecutar ahora» para conciliarlo.`,
  });

  const columnas: ColumnDef<DepositoBancario>[] = [
    {
      id: "recibido",
      header: "Recibido",
      accessorFn: (deposito) => deposito.recibidoEn,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatMomento(row.original.recibidoEn)}</span>
      ),
      meta: {
        etiquetaCsv: "Recibido",
        valorCsv: (deposito) => formatMomento(deposito.recibidoEn),
      },
    },
    {
      id: "ordenante",
      header: "Ordenante",
      accessorFn: (deposito) =>
        `${deposito.ordenante} ${deposito.clienteId ? (nombreCliente.get(deposito.clienteId) ?? "") : ""}`,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{row.original.ordenante}</span>
          {row.original.clienteId ? (
            <span className="truncate text-xs text-texto-secundario">
              {nombreCliente.get(row.original.clienteId) ?? row.original.clienteId}
            </span>
          ) : null}
        </span>
      ),
      meta: { etiquetaCsv: "Ordenante", valorCsv: (deposito) => deposito.ordenante },
    },
    {
      id: "rastreo",
      header: "Clave de rastreo",
      accessorFn: (deposito) => deposito.claveRastreo,
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.claveRastreo}</span>
      ),
    },
    {
      id: "banco",
      header: "Banco",
      accessorFn: (deposito) => nombreBanco.get(deposito.cuentaBancariaId) ?? "",
      cell: ({ row }) => (
        <span className="text-texto-secundario">
          {nombreBanco.get(row.original.cuentaBancariaId) ?? ""}
        </span>
      ),
    },
    {
      id: "monto",
      header: "Monto",
      accessorFn: (deposito) => deposito.monto,
      cell: ({ row }) => (
        <MoneyAmount valor={row.original.monto} className="font-medium" />
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "identificacion",
      header: "Identificación",
      accessorFn: (deposito) => textoDeIdentificacionDe(deposito),
      cell: ({ row }) => (
        <span className="text-texto-secundario">
          {textoDeIdentificacionDe(row.original)}
        </span>
      ),
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (deposito) => ETIQUETA_ESTADO_DEPOSITO[deposito.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_DEPOSITO[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_DEPOSITO[row.original.estado]}
        />
      ),
    },
  ];

  const botonEjecutar = (
    <SoloConPermiso permiso="finanzas.conciliacion.ejecutar">
      <Button
        onClick={() => void ejecutar.ejecutar(undefined)}
        disabled={ejecutar.pendiente}
        aria-live="polite"
      >
        {ejecutar.pendiente ? (
          <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" />
        ) : (
          <Play aria-hidden />
        )}
        Ejecutar ahora
      </Button>
    </SoloConPermiso>
  );

  return (
    <>
      <PageHeader
        titulo="Conciliación bancaria"
        conteo={depositos.datos.length}
        descripcion="Los depósitos por SPEI y por liga de pago se identifican por CLABE única y se aplican solos a la factura más antigua."
        acciones={botonEjecutar}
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
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-borde bg-superficie px-4 py-3">
            <div className="flex flex-col gap-1 text-sm">
              <span>
                <Badge variant="outline">Conexión de demostración</Badge>
              </span>
              <span className="text-texto-secundario">
                STP simulado: cada cliente tiene una CLABE virtual por cuenta bancaria y
                los depósitos llegan aquí sin validar transferencias a mano.
              </span>
            </div>
            <SoloConPermiso permiso="finanzas.conciliacion.ejecutar">
              <Button
                variant="outline"
                onClick={() => void recibir.ejecutar(undefined)}
                disabled={recibir.pendiente}
              >
                <ArrowDownToLine aria-hidden />
                Recibir depósito de demostración
              </Button>
            </SoloConPermiso>
          </div>

          <KpiRow>
            <KpiCard
              etiqueta="Depósitos recibidos"
              valor={formatNumero(indicadores.recibidos)}
              subtexto="Últimos 30 días"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Conciliado automático"
              valor={formatPorcentaje(indicadores.porcentajeAutomatico)}
              subtexto="Por liga, CLABE, referencia o monto"
              tono={indicadores.porcentajeAutomatico >= 0.8 ? "positivo" : "neutro"}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Sin identificar"
              valor={formatNumero(indicadores.sinIdentificar)}
              subtexto={formatMonedaCompacta(indicadores.montoSinIdentificar)}
              tono={indicadores.sinIdentificar > 0 ? "alerta" : "neutro"}
              cargando={cargando}
              onClick={() =>
                setPestana(pestana === "SIN_IDENTIFICAR" ? "TODOS" : "SIN_IDENTIFICAR")
              }
              activo={pestana === "SIN_IDENTIFICAR"}
            />
            <KpiCard
              etiqueta="Tiempo medio de aplicación"
              valor={`${formatNumero(indicadores.minutosMediosDeAplicacion)} min`}
              subtexto="De la recepción a la factura"
              cargando={cargando}
            />
          </KpiRow>

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SegmentedControl<PestanaConciliacion>
                etiqueta="Depósitos"
                valor={pestana}
                onChange={setPestana}
                opciones={PESTANAS_CONCILIACION.map((valor) => ({
                  valor,
                  etiqueta: `${ETIQUETA_PESTANA_CONCILIACION[valor]} (${conteo[valor]})`,
                }))}
              />
              <SelectFiltro
                etiqueta="Banco"
                todos="Todos los bancos"
                opciones={bancosConDepositos}
                valor={bancoId}
                onChange={setBancoId}
                ancho="w-72"
              />
            </div>
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={cargando}
              idDeFila={(deposito) => deposito.id}
              onFilaClick={(deposito) => setInspector({ id: deposito.id, abierto: true })}
              filaActivaId={inspector?.abierto ? inspector.id : undefined}
              busqueda={{ marcador: "Buscar por ordenante, cliente o clave de rastreo" }}
              exportar={{ nombreArchivo: "depositos" }}
              filtrosActivos={pestana !== "TODOS" || bancoId !== undefined}
              onLimpiarFiltros={() => {
                setPestana("TODOS");
                setBancoId(undefined);
              }}
              ocultarEnMovil={["rastreo", "banco", "identificacion"]}
              vacio={
                <EmptyState
                  icono={Landmark}
                  titulo="Aún no llegan depósitos"
                  descripcion="Recibe un depósito de demostración para ver cómo se concilia solo."
                />
              }
            />
          </div>
        </>
      )}

      <PanelDeposito
        abierto={inspector?.abierto ?? false}
        onCerrar={() => setInspector((actual) => actual && { ...actual, abierto: false })}
        deposito={seleccionado}
        banco={seleccionado ? (nombreBanco.get(seleccionado.cuentaBancariaId) ?? "") : ""}
        cliente={
          seleccionado?.clienteId ? nombreCliente.get(seleccionado.clienteId) : undefined
        }
        identificadoPor={
          seleccionado?.identificadoPor
            ? (usuarios.datos.find((u) => u.id === seleccionado.identificadoPor)
                ?.nombre ?? seleccionado.identificadoPor)
            : undefined
        }
        folioDeCuenta={folioDeCuenta}
        clientes={clientes.datos}
      />
    </>
  );
}
