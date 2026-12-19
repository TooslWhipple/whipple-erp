"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileImage } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { repoProveedores } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero } from "@/nucleo/formato";

import { repoOrdenesCompra } from "../datos/repositorios";
import { repoLlegadas, repoSeguimientosDePedido } from "../datos/repositorios-abasto";
import { ETIQUETA_ESTADO_LLEGADA, TONO_ESTADO_LLEGADA } from "../dominio/llegadas";
import { filasDeLlegadas, tarjetasDeLlegadas, type FilaLlegada } from "./agregados";
import { AsistenteLlegada } from "./asistente-llegada";

/**
 * Recepción con documentos (captura `p25-1` adaptada a mercancía): las
 * órdenes abiertas como «pendientes de llegar», con la hora de llegada y el
 * asistente de cuatro pasos para la foto de la guía y los permisos. Con
 * `?id=<orden>` (desde la alerta «guía sin foto») abre esa orden si está en
 * la sucursal activa; cerrarla no la vuelve a abrir.
 */
export function PantallaLlegadas({ idInicial }: { idInicial?: string }) {
  const clienteConsultas = useQueryClient();
  const ordenes = useLista(repoOrdenesCompra);
  const llegadas = useLista(repoLlegadas);
  const seguimientos = useLista(repoSeguimientosDePedido);
  const proveedores = useLista(repoProveedores);

  const [seleccionId, setSeleccionId] = useState<string | undefined>(undefined);
  const [inicialCerrado, setInicialCerrado] = useState(false);

  const filas = useMemo(
    () =>
      filasDeLlegadas(
        ordenes.datos,
        llegadas.datos,
        seguimientos.datos,
        new Map(proveedores.datos.map((p) => [p.id, p.nombre])),
      ),
    [ordenes.datos, llegadas.datos, seguimientos.datos, proveedores.datos],
  );
  const tarjetas = tarjetasDeLlegadas(filas);

  const inicialValido =
    idInicial !== undefined &&
    !inicialCerrado &&
    filas.some((f) => f.orden.id === idInicial)
      ? idInicial
      : undefined;
  const abiertoId = seleccionId ?? inicialValido;
  const seleccionada = filas.find((f) => f.orden.id === abiertoId);
  const cerrar = () => {
    setSeleccionId(undefined);
    setInicialCerrado(true);
  };

  const error =
    ordenes.error ?? llegadas.error ?? seguimientos.error ?? proveedores.error;
  const cargando = ordenes.cargando || llegadas.cargando;

  const columnas: ColumnDef<FilaLlegada>[] = [
    {
      id: "orden",
      header: "Orden",
      accessorFn: (f) => f.orden.folio,
      cell: ({ row }) => (
        <span className="font-mono text-texto">{row.original.orden.folio}</span>
      ),
    },
    { id: "proveedor", header: "Proveedor", accessorFn: (f) => f.proveedor },
    {
      id: "piezas",
      header: "Piezas",
      accessorFn: (f) => f.piezas,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatNumero(row.original.piezas)}</span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "comprometida",
      header: "Comprometida",
      accessorFn: (f) => f.fechaComprometida,
      cell: ({ row }) => formatFecha(row.original.fechaComprometida),
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (f) => f.texto,
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_LLEGADA[row.original.estado]}
          etiqueta={
            row.original.estado === "CONFIRMADA"
              ? `${ETIQUETA_ESTADO_LLEGADA.CONFIRMADA} · ${row.original.texto}`
              : row.original.texto
          }
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Recepción con documentos"
        conteo={filas.length}
        descripcion="Marca la hora en que llega cada orden y liga la foto de su guía y de sus permisos."
      />

      <KpiRow>
        <KpiCard
          etiqueta="Órdenes en ruta"
          valor={formatNumero(tarjetas.enRuta)}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Llegadas sin confirmar"
          valor={formatNumero(tarjetas.sinConfirmar)}
          tono={tarjetas.sinConfirmar > 0 ? "alerta" : "neutro"}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Confirmadas"
          valor={formatNumero(tarjetas.confirmadas)}
          tono="positivo"
          cargando={cargando}
        />
      </KpiRow>

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <SectionCard titulo="Órdenes pendientes de llegar" sinPadding>
          <DataTable
            columnas={columnas}
            datos={filas}
            cargando={cargando}
            idDeFila={(f) => f.orden.id}
            filaActivaId={abiertoId}
            onFilaClick={(f) => setSeleccionId(f.orden.id)}
            ocultarEnMovil={["proveedor", "piezas"]}
            vacio={
              <EmptyState
                icono={FileImage}
                titulo="Sin órdenes por llegar"
                descripcion="Las órdenes abiertas de la sucursal aparecen aquí hasta que se reciben."
              />
            }
          />
        </SectionCard>
      )}

      {seleccionada ? <AsistenteLlegada fila={seleccionada} onCerrar={cerrar} /> : null}
    </>
  );
}
