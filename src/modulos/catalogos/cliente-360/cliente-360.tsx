"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Users } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  PillsFiltro,
  StatusChip,
} from "@/components/shared";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RAIZ_CONSULTAS, useConsulta, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { useModuloActivo, useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import {
  TODOS_LOS_VENDEDORES,
  conteoDeLista,
  filtrarFichas,
  textoDeRecompra,
  textoSinContacto,
  type FiltroLista,
} from "./agregados";
import { cargarEntradaDeFichas } from "./carga";
import {
  ETIQUETA_CLASE,
  ETIQUETA_SITUACION_CLIENTE,
  TONO_CLASE,
  TONO_SITUACION_CLIENTE,
  armarFichas,
  type FichaDeCliente,
} from "./dominio/ficha";
import { rutaDeCliente360 } from "./ruta";

/** Clave de la consulta de fichas: la comparten la lista y la ficha. */
export const CLAVE_FICHAS = ["catalogos.cliente-360", "fichas"] as const;

/**
 * Cliente 360: la cartera de clientes con su clase, días sin contacto,
 * recompra y situación (lista: diseño propio, por validar con Allan; la ficha
 * sigue la captura p18-3). Clase A, B o C por Pareto del monto histórico
 * (70% y 90%); en riesgo, con compras y 30 días o más sin contacto, sin
 * contacto registrado o con la recompra atrasada más de 15 días.
 */
export function PantallaCliente360() {
  const router = useRouter();
  const clienteConsultas = useQueryClient();
  const { usuario } = useSesion();
  const usuarios = useLista(repoUsuarios);
  const conVentas = useModuloActivo("ventas");
  const conIdentidad = useSolucionActiva("identidad-unica-de-cliente");
  const fechaHoy = hoy();
  const fichas = useConsulta([...CLAVE_FICHAS, fechaHoy], async () =>
    armarFichas(await cargarEntradaDeFichas(), fechaHoy),
  );
  const [filtro, setFiltro] = useState<FiltroLista>("TODOS");
  const [vendedorElegido, setVendedorElegido] = useState<string | undefined>();

  const vendedores = usuarios.datos.filter((u) => u.esVendedor);
  const vendedorId =
    vendedorElegido ?? (usuario?.esVendedor ? usuario.id : TODOS_LOS_VENDEDORES);
  const nombreVendedor = new Map(usuarios.datos.map((u) => [u.id, u.nombre]));
  const todas = fichas.datos ?? [];
  const conteo = conteoDeLista(todas);
  const filas = filtrarFichas(todas, filtro, vendedorId);
  const cargando = fichas.cargando || usuarios.cargando;
  const filtrando = filtro !== "TODOS" || vendedorId !== TODOS_LOS_VENDEDORES;
  const enRiesgoMonto = todas
    .filter((f) => f.situacion === "EN_RIESGO")
    .reduce((suma, f) => suma + f.montoHistorico, 0);

  const columnas: ColumnDef<FichaDeCliente>[] = [
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (ficha) => `${ficha.cliente.nombre} ${ficha.cliente.rfc}`,
      cell: ({ row }) => (
        <div className="min-w-0">
          <p className="max-w-72 truncate font-medium">{row.original.cliente.nombre}</p>
          <p className="font-mono text-xs text-texto-secundario">
            {row.original.cliente.rfc}
          </p>
        </div>
      ),
    },
    ...(conVentas
      ? ([
          {
            id: "clase",
            header: "Clase",
            accessorFn: (ficha) => ETIQUETA_CLASE[ficha.clase],
            cell: ({ row }) => (
              <StatusChip
                tono={TONO_CLASE[row.original.clase]}
                etiqueta={ETIQUETA_CLASE[row.original.clase]}
              />
            ),
          },
        ] satisfies ColumnDef<FichaDeCliente>[])
      : []),
    {
      id: "vendedor",
      header: "Vendedor",
      accessorFn: (ficha) =>
        (ficha.cliente.vendedorId && nombreVendedor.get(ficha.cliente.vendedorId)) ??
        "Sin vendedor",
    },
    ...(conVentas
      ? ([
          {
            id: "sinContacto",
            header: "Sin contacto",
            accessorFn: (ficha) => ficha.diasSinContacto ?? Number.MAX_SAFE_INTEGER,
            cell: ({ row }) => (
              <span className="tabular-nums">
                {textoSinContacto(row.original.diasSinContacto)}
              </span>
            ),
            meta: {
              etiquetaCsv: "Sin contacto",
              valorCsv: (ficha: FichaDeCliente) =>
                textoSinContacto(ficha.diasSinContacto),
            },
          },
          {
            id: "recompra",
            header: "Recompra",
            accessorFn: (ficha) =>
              ficha.recompra?.diasRestantes ?? Number.MAX_SAFE_INTEGER,
            cell: ({ row }) => (
              <span className="tabular-nums">
                {textoDeRecompra(row.original.recompra)}
              </span>
            ),
            meta: {
              etiquetaCsv: "Recompra",
              valorCsv: (ficha: FichaDeCliente) => textoDeRecompra(ficha.recompra),
            },
          },
          {
            id: "situacion",
            header: "Situación",
            accessorFn: (ficha) => ETIQUETA_SITUACION_CLIENTE[ficha.situacion],
            cell: ({ row }) => (
              <StatusChip
                tono={TONO_SITUACION_CLIENTE[row.original.situacion]}
                etiqueta={ETIQUETA_SITUACION_CLIENTE[row.original.situacion]}
              />
            ),
          },
        ] satisfies ColumnDef<FichaDeCliente>[])
      : []),
  ];

  function limpiar() {
    setFiltro("TODOS");
    setVendedorElegido(TODOS_LOS_VENDEDORES);
  }

  return (
    <>
      <PageHeader
        titulo="Cliente 360"
        conteo={todas.length}
        descripcion="Cada cliente con su clase, sus días sin contacto, su ciclo de recompra y su situación. Clase A, B o C por Pareto del monto histórico (70% y 90%); en riesgo si compra y lleva 30 días o más sin contacto, ninguno registrado o la recompra atrasada más de 15 días. Diseño propio, por validar con Allan."
      />

      {fichas.error ? (
        <EstadoError
          error={fichas.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          {conVentas ? (
            <KpiRow>
              <KpiCard
                etiqueta="Clientes en riesgo"
                valor={formatNumero(conteo.EN_RIESGO)}
                tono={conteo.EN_RIESGO > 0 ? "peligro" : "neutro"}
                subtexto={`${formatMonedaCompacta(enRiesgoMonto)} de monto histórico`}
                cargando={cargando}
                onClick={() => setFiltro("EN_RIESGO")}
                activo={filtro === "EN_RIESGO"}
              />
              <KpiCard
                etiqueta="Clase A"
                valor={formatNumero(todas.filter((f) => f.clase === "A").length)}
                subtexto="el primer 70% del monto histórico"
                cargando={cargando}
              />
              <KpiCard
                etiqueta="Sin historial"
                valor={formatNumero(
                  todas.filter((f) => f.clase === "SIN_HISTORIAL").length,
                )}
                cargando={cargando}
              />
            </KpiRow>
          ) : null}

          <div className="flex flex-col gap-3">
            <BarraFiltros onLimpiar={filtrando ? limpiar : undefined}>
              <PillsFiltro<FiltroLista>
                etiqueta="Clientes"
                valor={filtro}
                onChange={setFiltro}
                opciones={[
                  { valor: "TODOS", etiqueta: "Clientes", conteo: conteo.TODOS },
                  ...(conVentas
                    ? [
                        {
                          valor: "EN_RIESGO" as const,
                          etiqueta: "En riesgo",
                          conteo: conteo.EN_RIESGO,
                        },
                      ]
                    : []),
                  ...(conIdentidad
                    ? [
                        {
                          valor: "IDENTIDAD" as const,
                          etiqueta: "Identidad por revisar",
                          conteo: conteo.IDENTIDAD,
                        },
                      ]
                    : []),
                ]}
              />
              <Select
                items={{
                  [TODOS_LOS_VENDEDORES]: "Todos los vendedores",
                  ...Object.fromEntries(vendedores.map((v) => [v.id, v.nombre])),
                }}
                value={vendedorId}
                onValueChange={(nuevo) =>
                  setVendedorElegido(nuevo ?? TODOS_LOS_VENDEDORES)
                }
              >
                <SelectTrigger
                  size="sm"
                  aria-label="Filtrar por vendedor"
                  className="w-56"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS_LOS_VENDEDORES}>
                    Todos los vendedores
                  </SelectItem>
                  {vendedores.map((vendedor) => (
                    <SelectItem key={vendedor.id} value={vendedor.id}>
                      {vendedor.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </BarraFiltros>
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={cargando}
              idDeFila={(ficha) => ficha.cliente.id}
              onFilaClick={(ficha) => router.push(rutaDeCliente360(ficha.cliente.id))}
              busqueda={{ marcador: "Buscar por nombre o RFC" }}
              exportar={{ nombreArchivo: "cliente-360" }}
              filtrosActivos={filtrando}
              onLimpiarFiltros={limpiar}
              ocultarEnMovil={["vendedor", "recompra"]}
              vacio={
                <EmptyState
                  icono={Users}
                  titulo="No hay clientes en el catálogo"
                  descripcion="Da de alta clientes en Catálogos para ver su ficha 360."
                />
              }
            />
          </div>
        </>
      )}
    </>
  );
}
