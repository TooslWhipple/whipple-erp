"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Award } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useConsulta, useLista } from "@/nucleo/datos/hooks";
import { anioDe, hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repoMovimientosDePuntos } from "../datos/repositorios-promociones-y-puntos";
import { reglasDePuntos } from "../datos/servicios-puntos";
import { ETIQUETA_TIPO_DE_VENTA, TONO_TIPO_DE_VENTA } from "../dominio/descuentos";
import { fechaDeCaducidad } from "../dominio/puntos";
import { filasDeClientes, totalesDePuntos, type FilaDeCliente } from "./agregados";
import { ConfiguracionDePuntos } from "./configuracion-de-puntos";
import { PanelCliente } from "./panel-cliente";

/**
 * Programa de puntos (sub-plan 13 del catálogo 88, decisiones 15 a 17 y 23):
 * las equivalencias por tipo de venta, los puntos vigentes y los clientes con
 * su saldo, que se lee de todas las sucursales.
 */
export function PantallaPuntos() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const clientes = useLista(repoClientes);
  const movimientos = useConsulta([repoMovimientosDePuntos.coleccion, "todas"], () =>
    repoMovimientosDePuntos.listarTodas(),
  );
  const reglas = useConsulta(["ventas.reglas-de-puntos", "vigentes"], reglasDePuntos);
  const consultas = [clientes, movimientos, reglas];
  const cargando = consultas.some((c) => c.cargando);
  const error = consultas.find((c) => c.error !== null)?.error ?? null;
  const [seleccionadoId, setSeleccionadoId] = useState<string | undefined>(undefined);

  const hoy = hoyReal();
  const vence = formatFecha(fechaDeCaducidad(anioDe(hoy)));
  const filas =
    movimientos.datos && reglas.datos
      ? filasDeClientes(movimientos.datos, clientes.datos, reglas.datos, hoy).sort(
          (a, b) => b.saldo - a.saldo || a.nombre.localeCompare(b.nombre),
        )
      : [];
  const totales = totalesDePuntos(filas);
  const seleccionado = filas.find((f) => f.clienteId === seleccionadoId);

  const columnas: ColumnDef<FilaDeCliente>[] = [
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (f) => f.nombre,
      cell: ({ row }) => (
        <span className="block max-w-72 truncate">{row.original.nombre}</span>
      ),
    },
    {
      id: "tipo",
      header: "Tipo",
      accessorFn: (f) => ETIQUETA_TIPO_DE_VENTA[f.tipoDeVenta],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_TIPO_DE_VENTA[row.original.tipoDeVenta]}
          etiqueta={ETIQUETA_TIPO_DE_VENTA[row.original.tipoDeVenta]}
        />
      ),
    },
    {
      id: "saldo",
      header: `Saldo vigente (vence el ${vence})`,
      accessorFn: (f) => f.saldo,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatNumero(row.original.saldo)}</span>
      ),
    },
    {
      id: "valor",
      header: "Valor en pesos",
      accessorFn: (f) => f.valorEnPesos,
      cell: ({ row }) => <MoneyAmount valor={row.original.valorEnPesos} />,
    },
    {
      id: "ultimo",
      header: "Último movimiento",
      accessorFn: (f) => f.ultimoMovimiento,
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          {formatFecha(row.original.ultimoMovimiento)}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Programa de puntos"
        descripcion="Los clientes acumulan puntos al facturar y los canjean en mostrador; los de cada año vencen el 31 de diciembre."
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
          {reglas.datos ? <ConfiguracionDePuntos reglas={reglas.datos} /> : null}
          <KpiRow>
            <KpiCard
              etiqueta={`Puntos vigentes (vencen el ${vence})`}
              valor={formatNumero(totales.puntos)}
              subtexto={<MoneyAmount valor={totales.valorEnPesos} />}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Clientes con saldo"
              valor={formatNumero(totales.clientesConSaldo)}
              cargando={cargando}
            />
          </KpiRow>
          {!cargando && filas.length === 0 ? (
            <EmptyState
              icono={Award}
              titulo="Sin movimientos de puntos"
              descripcion="Los clientes acumulan puntos al facturar con el programa prendido."
            />
          ) : (
            <SectionCard titulo="Clientes" sinPadding>
              <DataTable
                columnas={columnas}
                datos={filas}
                cargando={cargando}
                tamanoPagina={20}
                busqueda={{ marcador: "Buscar cliente" }}
                exportar={{ nombreArchivo: "puntos-por-cliente" }}
                idDeFila={(f) => f.clienteId}
                filaActivaId={seleccionadoId}
                onFilaClick={(f) => setSeleccionadoId(f.clienteId)}
                ocultarEnMovil={["ultimo"]}
              />
            </SectionCard>
          )}
        </div>
      )}
      <PanelCliente
        fila={seleccionado}
        movimientos={movimientos.datos ?? []}
        regla={reglas.datos?.find((r) => r.tipoDeVenta === seleccionado?.tipoDeVenta)}
        vence={vence}
        sinSucursal={sucursalActivaId === null}
        onCerrar={() => setSeleccionadoId(undefined)}
      />
    </>
  );
}
