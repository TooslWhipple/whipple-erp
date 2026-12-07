"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { FolderKanban } from "lucide-react";

import {
  BarraProgreso,
  DataTable,
  EmptyState,
  KpiCard,
  KpiRow,
  MoneyAmount,
  StatusChip,
  type TonoChip,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { repoCategorias } from "@/modulos/catalogos";
import { repoCuentasPorCobrar, repoCuentasPorPagar } from "@/modulos/finanzas";
import {
  repoContratosObra,
  repoCortes,
  repoEstimaciones,
  type Semaforo,
} from "@/modulos/obra";
import {
  ETIQUETA_ESTADO_PROYECTO,
  TONO_ESTADO_PROYECTO,
  repoProyectos,
} from "@/modulos/proyectos";
import { useLista } from "@/nucleo/datos/hooks";
import { formatMoneda, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import type { Rol } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";

import {
  PERMISOS_TABLERO,
  RUTAS_TABLERO,
  enlaceSiPuede,
  resumenProyectos,
  textoSemaforo,
  type FilaProyectoTablero,
  type SeccionesTablero,
} from "./agregados";
import { BloqueSeccion, estadoDeConsultas } from "./bloque-seccion";

/*
 * `TONO_SEMAFORO` e `Indice` son réplicas de `obra/control/agregados.ts` y de
 * `obra/comun/piezas.tsx`, forzadas por C1.3: obra no las exporta desde su
 * `index.ts`.
 */
const TONO_SEMAFORO: Readonly<Record<Semaforo, TonoChip>> = {
  VERDE: "verde",
  AMARILLO: "ambar",
  ROJO: "rojo",
};

function SinDato() {
  return <span className="text-texto-terciario">—</span>;
}

function Indice({ valor }: { valor: number | null }) {
  return valor === null ? (
    <SinDato />
  ) : (
    <span className="tabular-nums">{formatNumero(valor)}</span>
  );
}

function columnas(obra: boolean): ColumnDef<FilaProyectoTablero>[] {
  const base: ColumnDef<FilaProyectoTablero>[] = [
    {
      id: "proyecto",
      header: "Proyecto",
      accessorFn: (fila) => `${fila.clave} ${fila.nombre}`,
      cell: ({ row }) => (
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 font-mono text-xs text-texto-secundario">
            {row.original.clave}
          </span>
          <span className="truncate font-medium text-texto">{row.original.nombre}</span>
        </span>
      ),
      meta: { valorCsv: (fila) => `${fila.clave} · ${fila.nombre}` },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (fila) => ETIQUETA_ESTADO_PROYECTO[fila.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_PROYECTO[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_PROYECTO[row.original.estado]}
        />
      ),
    },
    {
      id: "venta",
      header: "Venta sin IVA",
      accessorFn: (fila) => fila.venta,
      cell: ({ row }) => <MoneyAmount valor={row.original.venta} />,
      meta: { alinear: "derecha", etiquetaCsv: "Venta sin IVA (MXN)" },
    },
    {
      id: "presupuesto",
      header: "Presupuesto",
      accessorFn: (fila) => fila.presupuesto,
      cell: ({ row }) => <MoneyAmount valor={row.original.presupuesto} />,
      meta: { alinear: "derecha", etiquetaCsv: "Presupuesto (MXN)" },
    },
  ];
  if (!obra) return base;
  return [
    ...base,
    {
      id: "avance",
      header: "Avance físico",
      accessorFn: (fila) => fila.avanceFisico ?? -1,
      cell: ({ row }) =>
        row.original.avanceFisico === null ? (
          <SinDato />
        ) : (
          <BarraProgreso
            valor={row.original.avanceFisico}
            etiqueta={`Avance físico de ${row.original.nombre}`}
          />
        ),
      meta: {
        etiquetaCsv: "Avance físico (%)",
        valorCsv: (fila) =>
          fila.avanceFisico === null ? "" : Math.round(fila.avanceFisico * 1000) / 10,
      },
    },
    {
      id: "spi",
      header: "SPI",
      accessorFn: (fila) => fila.spi ?? -1,
      cell: ({ row }) => <Indice valor={row.original.spi} />,
      meta: { alinear: "derecha", valorCsv: (fila) => fila.spi ?? "" },
    },
    {
      id: "cpi",
      header: "CPI",
      accessorFn: (fila) => fila.cpi ?? -1,
      cell: ({ row }) => <Indice valor={row.original.cpi} />,
      meta: { alinear: "derecha", valorCsv: (fila) => fila.cpi ?? "" },
    },
    {
      id: "semaforo",
      header: "Semáforo",
      accessorFn: (fila) => textoSemaforo(fila),
      cell: ({ row }) =>
        row.original.semaforo ? (
          <StatusChip
            tono={TONO_SEMAFORO[row.original.semaforo]}
            etiqueta={textoSemaforo(row.original)}
          />
        ) : (
          <span className="text-xs whitespace-nowrap text-texto-terciario">
            {textoSemaforo(row.original)}
          </span>
        ),
    },
  ];
}

/** Proyectos en curso, lo contratado, su presupuesto y, con obra, su avance. */
export function SeccionProyectos({
  partes,
  rol,
  hoy,
}: {
  partes: NonNullable<SeccionesTablero["proyectos"]>;
  rol: Rol | undefined;
  hoy: FechaISO;
}) {
  const router = useRouter();
  const proyectos = useLista(repoProyectos);
  const cobrar = useLista(repoCuentasPorCobrar);
  const pagar = useLista(repoCuentasPorPagar);
  const categorias = useLista(repoCategorias);
  const contratos = useLista(repoContratosObra);
  const cortes = useLista(repoCortes);
  const estimaciones = useLista(repoEstimaciones);
  const { cargando, error } = estadoDeConsultas([
    proyectos,
    cobrar,
    pagar,
    categorias,
    contratos,
    cortes,
    estimaciones,
  ]);

  const resumen = resumenProyectos(
    {
      proyectos: proyectos.datos,
      cobrar: cobrar.datos,
      pagar: pagar.datos,
      categorias: categorias.datos,
      contratos: contratos.datos,
      cortes: cortes.datos,
      estimaciones: estimaciones.datos,
      hoy,
    },
    partes,
  );
  const enlace = enlaceSiPuede(rol, PERMISOS_TABLERO.proyectos, RUTAS_TABLERO.proyectos);
  const ejercidoTexto =
    resumen.ejercido === null || resumen.porcentajeEjercido === null
      ? "De proyectos en curso"
      : `Ejercido ${formatMoneda(resumen.ejercido)} (${formatPorcentaje(
          resumen.porcentajeEjercido,
        )}) · de proyectos en curso`;

  return (
    <BloqueSeccion
      titulo={partes.obra ? "Proyectos y obra" : "Proyectos"}
      descripcion="Lo contratado y su presupuesto se suman sobre los proyectos en curso, sin IVA."
      error={error}
    >
      <KpiRow>
        <KpiCard
          etiqueta="Proyectos en curso"
          valor={formatNumero(resumen.enCurso)}
          subtexto={`${formatNumero(resumen.filas.length)} activos en total`}
          cargando={cargando}
          href={enlace}
        />
        <KpiCard
          etiqueta="Valor contratado"
          valor={formatMoneda(resumen.valorContratado)}
          subtexto="Venta sin IVA de los proyectos en curso"
          cargando={cargando}
          href={enlace}
        />
        <KpiCard
          etiqueta={
            resumen.ejercido === null ? "Presupuesto" : "Presupuesto contra ejercido"
          }
          valor={formatMoneda(resumen.presupuesto)}
          subtexto={ejercidoTexto}
          tono={
            resumen.ejercido !== null && resumen.ejercido > resumen.presupuesto
              ? "peligro"
              : "neutro"
          }
          cargando={cargando}
          href={enlace}
        />
      </KpiRow>
      <DataTable
        columnas={columnas(partes.obra)}
        datos={resumen.filas}
        cargando={cargando}
        tamanoPagina={10}
        idDeFila={(fila) => fila.id}
        onFilaClick={(fila) =>
          router.push(
            partes.obra
              ? `${RUTAS_TABLERO.obra}/${fila.id}`
              : `${RUTAS_TABLERO.proyectos}/${fila.id}`,
          )
        }
        busqueda={{ marcador: "Buscar proyecto" }}
        ocultarEnMovil={["presupuesto", "spi", "cpi"]}
        vacio={
          <EmptyState
            icono={FolderKanban}
            titulo="No hay proyectos activos"
            descripcion="Los proyectos en planeación, en curso o pausados aparecerán aquí."
            accion={
              <Link
                href={RUTAS_TABLERO.proyectos}
                className={buttonVariants({ variant: "outline" })}
              >
                Ir a Proyectos
              </Link>
            }
          />
        }
      />
    </BloqueSeccion>
  );
}
