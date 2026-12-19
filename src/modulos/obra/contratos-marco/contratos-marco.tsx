"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileSignature, Plus } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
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
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useConsulta, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatMoneda, formatNumero } from "@/nucleo/formato";

import {
  contratosConConsumo,
  type ContratoConConsumo,
} from "../datos/servicios-contratos-marco";
import {
  ETIQUETA_AVISO_CONTRATO,
  ETIQUETA_ESTADO_CONTRATO_MARCO,
} from "../dominio/contratos-marco";
import {
  FILTROS_DE_CONTRATOS,
  conteoPorFiltro,
  resumenDeContratos,
  type FiltroDeContratos,
} from "./agregados";
import { DialogoContrato } from "./dialogo-contrato";
import { PanelContratoMarco } from "./panel-contrato-marco";

function BotonNuevoContrato({ onClick }: { onClick: () => void }) {
  return (
    <SoloConPermiso permiso="obra.contratos-marco.crear">
      <Button onClick={onClick}>
        <Plus aria-hidden />
        Nuevo contrato
      </Button>
    </SoloConPermiso>
  );
}

/**
 * Contratos marco con clientes (sub-plan 13b del catálogo 88, diseño propio
 * por validar con Allan): monto máximo y precios pactados, consumidos por
 * los pedidos que se le ligan de cualquier sucursal.
 */
export function PantallaContratosMarco({
  contratoInicial,
}: {
  contratoInicial?: string;
}) {
  const clienteConsultas = useQueryClient();
  const hoy = hoyReal();
  const contratos = useConsulta(["obra", "contratos-marco", hoy], () =>
    contratosConConsumo(hoy),
  );
  const clientes = useLista(repoClientes);
  const cargando = contratos.cargando || clientes.cargando;
  const error = contratos.error ?? clientes.error;

  const [filtro, setFiltro] = useState<FiltroDeContratos>("TODOS");
  const [seleccionadoId, setSeleccionadoId] = useState<string | undefined>(
    contratoInicial,
  );
  const [nuevo, setNuevo] = useState(false);
  const [editando, setEditando] = useState(false);

  const filas = contratos.datos ?? [];
  const conteo = conteoPorFiltro(filas);
  const resumen = resumenDeContratos(filas);
  const visibles = filas
    .filter((f) => filtro === "TODOS" || f.estado === filtro)
    .sort((a, b) => b.contrato.folio.localeCompare(a.contrato.folio));
  const nombreDeCliente = new Map(clientes.datos.map((c) => [c.id, c.nombre]));
  const clienteDe = (fila: ContratoConConsumo) =>
    nombreDeCliente.get(fila.contrato.clienteId) ?? fila.contrato.clienteId;
  const seleccionado = cargando
    ? undefined
    : filas.find((f) => f.contrato.id === seleccionadoId);

  const columnas: ColumnDef<ContratoConConsumo>[] = [
    {
      id: "folio",
      header: "Folio",
      accessorFn: (f) => f.contrato.folio,
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.contrato.folio}</span>
      ),
    },
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: clienteDe,
      cell: ({ row }) => (
        <span className="block max-w-56 truncate">{clienteDe(row.original)}</span>
      ),
    },
    {
      id: "titulo",
      header: "Título",
      accessorFn: (f) => f.contrato.titulo,
      cell: ({ row }) => (
        <span className="break-words">{row.original.contrato.titulo}</span>
      ),
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (f) => ETIQUETA_ESTADO_CONTRATO_MARCO[f.estado].etiqueta,
      cell: ({ row }) => {
        const estado = ETIQUETA_ESTADO_CONTRATO_MARCO[row.original.estado];
        return (
          <div className="flex flex-wrap gap-1">
            <StatusChip tono={estado.tono} etiqueta={estado.etiqueta} />
            {row.original.avisos.map((aviso) => (
              <StatusChip
                key={aviso}
                tono="ambar"
                etiqueta={ETIQUETA_AVISO_CONTRATO[aviso]}
              />
            ))}
          </div>
        );
      },
    },
    {
      id: "vigencia",
      header: "Vigencia",
      accessorFn: (f) => f.contrato.vigenciaFin,
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          {formatFecha(row.original.contrato.vigenciaInicio)} al{" "}
          {formatFecha(row.original.contrato.vigenciaFin)}
        </span>
      ),
    },
    {
      id: "monto",
      header: "Monto máximo",
      accessorFn: (f) => f.contrato.montoMaximo,
      cell: ({ row }) => <MoneyAmount valor={row.original.contrato.montoMaximo} />,
    },
    {
      id: "consumido",
      header: "Consumido",
      accessorFn: (f) => f.consumo.consumido,
      cell: ({ row }) => <MoneyAmount valor={row.original.consumo.consumido} />,
    },
    {
      id: "saldo",
      header: "Saldo",
      accessorFn: (f) => f.consumo.saldo,
      cell: ({ row }) => <MoneyAmount valor={row.original.consumo.saldo} />,
    },
  ];

  const sinContratos = !cargando && filas.length === 0;

  return (
    <>
      <PageHeader
        titulo="Contratos marco"
        conteo={cargando ? undefined : filas.length}
        descripcion="Acuerdos con clientes por un monto máximo y precios pactados; los pedidos ligados consumen su saldo."
        acciones={<BotonNuevoContrato onClick={() => setNuevo(true)} />}
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : sinContratos ? (
        <EmptyState
          icono={FileSignature}
          titulo="Sin contratos marco"
          descripcion="Registra el primer contrato marco con un cliente para seguir su consumo."
          accion={<BotonNuevoContrato onClick={() => setNuevo(true)} />}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Vigentes"
              valor={formatNumero(resumen.vigentes)}
              cargando={cargando}
              onClick={() => setFiltro("VIGENTE")}
              activo={filtro === "VIGENTE"}
            />
            <KpiCard
              etiqueta="Por vencer"
              valor={formatNumero(resumen.porVencer)}
              tono={resumen.porVencer > 0 ? "alerta" : "neutro"}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Por agotarse"
              valor={formatNumero(resumen.porAgotarse)}
              tono={resumen.porAgotarse > 0 ? "alerta" : "neutro"}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Saldo de los vigentes"
              valor={formatMoneda(resumen.saldoVigente)}
              cargando={cargando}
            />
          </KpiRow>
          <SectionCard
            titulo={
              <BarraFiltros>
                <PillsFiltro<FiltroDeContratos>
                  etiqueta="Estado"
                  valor={filtro}
                  onChange={setFiltro}
                  opciones={FILTROS_DE_CONTRATOS.map((f) => ({
                    valor: f.id,
                    etiqueta: f.etiqueta,
                    conteo: cargando ? undefined : conteo[f.id],
                  }))}
                />
              </BarraFiltros>
            }
            sinPadding
          >
            <DataTable
              columnas={columnas}
              datos={visibles}
              cargando={cargando}
              busqueda={{ marcador: "Buscar folio, cliente o título" }}
              exportar={{ nombreArchivo: "contratos-marco" }}
              idDeFila={(f) => f.contrato.id}
              filaActivaId={seleccionadoId}
              onFilaClick={(f) => setSeleccionadoId(f.contrato.id)}
              ocultarEnMovil={["vigencia", "monto", "consumido", "saldo"]}
              vacio={
                <EmptyState
                  icono={FileSignature}
                  titulo="Sin contratos con este estado"
                  descripcion="Elige otro filtro para ver los demás."
                />
              }
            />
          </SectionCard>
        </div>
      )}
      <PanelContratoMarco
        fila={seleccionado}
        cliente={seleccionado ? clienteDe(seleccionado) : ""}
        hoy={hoy}
        onCerrar={() => setSeleccionadoId(undefined)}
        onEditar={() => setEditando(true)}
      />
      <DialogoContrato
        abierto={nuevo}
        onAbiertoChange={setNuevo}
        onGuardado={(contrato) => setSeleccionadoId(contrato.id)}
      />
      {seleccionado ? (
        <DialogoContrato
          abierto={editando}
          onAbiertoChange={setEditando}
          contrato={seleccionado.contrato}
        />
      ) : null}
    </>
  );
}
