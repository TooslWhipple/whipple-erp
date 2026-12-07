"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ChevronDown, ChevronRight, ListTree, Lock, Plus, Search } from "lucide-react";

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
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { RAIZ_CONSULTAS, useConsulta, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import { cn } from "@/lib/utils";

import { repoCuentasContables, repoPolizas } from "../datos/repositorios";
import { balanza } from "../dominio/balanza";
import {
  AVISO_FALTA_CUENTA_DE_SISTEMA,
  ETIQUETA_NATURALEZA,
  ETIQUETA_TIPO_CUENTA,
  TIPOS_CUENTA,
} from "../dominio/cuentas";
import type { CuentaContable } from "../dominio/tipos";
import {
  arbolDeCuentas,
  conteoPorTipo,
  indicadoresDelCatalogo,
  type FilaArbol,
  type FiltroTipoCuenta,
} from "./agregados";
import { DialogoCuenta } from "./dialogo-cuenta";

const SIN_POLIZAS: never[] = [];

/**
 * Catálogo de cuentas: franja de indicadores, árbol de dos niveles con el
 * saldo a hoy (las agrupadoras muestran el acumulado y se pliegan), filtro
 * por tipo y búsqueda.
 */
export function PantallaCuentasContables() {
  const cuentas = useLista(repoCuentasContables);
  const polizas = useLista(repoPolizas);
  // Las reglas de "tiene movimientos" miran las pólizas de todas las sucursales.
  const todas = useConsulta([repoPolizas.coleccion, "todas"], () =>
    repoPolizas.listarTodas(),
  );
  const clienteConsultas = useQueryClient();
  const puedeCrear = usePermiso("contabilidad.cuentas.crear");
  const puedeEditar = usePermiso("contabilidad.cuentas.editar");
  const fechaHoy = hoy();

  const [tipo, setTipo] = useState<FiltroTipoCuenta>("TODAS");
  const [busqueda, setBusqueda] = useState("");
  const [plegadas, setPlegadas] = useState<ReadonlySet<string>>(new Set());
  const [dialogo, setDialogo] = useState<{ cuentaId?: string } | null>(null);

  const consultas = [cuentas, polizas, todas];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;
  const polizasTodas = todas.datos ?? SIN_POLIZAS;

  const filasBalanza = useMemo(
    () => balanza(polizas.datos, cuentas.datos, fechaHoy, fechaHoy),
    [polizas.datos, cuentas.datos, fechaHoy],
  );
  const arbol = useMemo(
    () => arbolDeCuentas(filasBalanza, { plegadas, busqueda, tipo }),
    [filasBalanza, plegadas, busqueda, tipo],
  );
  const visibles = useMemo(() => arbol.filter((fila) => fila.visible), [arbol]);
  const conteo = useMemo(() => conteoPorTipo(cuentas.datos), [cuentas.datos]);
  const indicadores = useMemo(
    () => indicadoresDelCatalogo(cuentas.datos, polizasTodas),
    [cuentas.datos, polizasTodas],
  );
  const filtrando = tipo !== "TODAS" || busqueda.trim() !== "";
  const enEdicion: CuentaContable | undefined = dialogo?.cuentaId
    ? cuentas.datos.find((cuenta) => cuenta.id === dialogo.cuentaId)
    : undefined;

  function alternarPlegado(cuentaId: string) {
    setPlegadas((actuales) => {
      const nuevas = new Set(actuales);
      if (nuevas.has(cuentaId)) {
        nuevas.delete(cuentaId);
      } else {
        nuevas.add(cuentaId);
      }
      return nuevas;
    });
  }

  function limpiarFiltros() {
    setTipo("TODAS");
    setBusqueda("");
  }

  const columnas: ColumnDef<FilaArbol>[] = [
    {
      id: "codigo",
      header: "Código",
      enableSorting: false,
      accessorFn: (fila) => fila.cuenta.codigo,
      cell: ({ row }) => {
        const fila = row.original;
        if (fila.nivel === 2) {
          return (
            <span className="pl-7 font-mono text-texto-secundario">
              {fila.cuenta.codigo}
            </span>
          );
        }
        const Icono = fila.plegada ? ChevronRight : ChevronDown;
        return (
          <span className="inline-flex items-center gap-1">
            {fila.tieneHijas ? (
              <Button
                variant="ghost"
                size="icon-xs"
                aria-expanded={!fila.plegada}
                aria-label={`${fila.plegada ? "Desplegar" : "Plegar"} ${fila.cuenta.nombre}`}
                onClick={(evento) => {
                  evento.stopPropagation();
                  alternarPlegado(fila.cuenta.id);
                }}
              >
                <Icono aria-hidden />
              </Button>
            ) : (
              <span aria-hidden className="inline-block w-6" />
            )}
            <span className="font-mono font-medium">{fila.cuenta.codigo}</span>
          </span>
        );
      },
    },
    {
      id: "nombre",
      header: "Nombre",
      enableSorting: false,
      accessorFn: (fila) => fila.cuenta.nombre,
      cell: ({ row }) => (
        <span className="inline-flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "truncate",
              row.original.nivel === 1 ? "font-medium text-texto" : "text-texto",
            )}
          >
            {row.original.cuenta.nombre}
          </span>
          {row.original.deSistema ? (
            <Badge variant="outline">
              <Lock aria-hidden />
              Sistema
            </Badge>
          ) : null}
        </span>
      ),
    },
    {
      id: "tipo",
      header: "Tipo",
      enableSorting: false,
      accessorFn: (fila) => ETIQUETA_TIPO_CUENTA[fila.cuenta.tipo],
    },
    {
      id: "naturaleza",
      header: "Naturaleza",
      enableSorting: false,
      accessorFn: (fila) => ETIQUETA_NATURALEZA[fila.cuenta.naturaleza],
    },
    {
      id: "saldo",
      header: "Saldo a hoy",
      enableSorting: false,
      accessorFn: (fila) => fila.saldo,
      cell: ({ row }) => (
        <MoneyAmount
          valor={row.original.saldo}
          className={row.original.nivel === 1 ? "font-medium" : undefined}
        />
      ),
      meta: { alinear: "derecha", valorCsv: (fila: FilaArbol) => fila.saldo },
    },
    {
      id: "estado",
      header: "Estado",
      enableSorting: false,
      accessorFn: (fila) => (fila.cuenta.activa ? "Activa" : "Inactiva"),
      cell: ({ row }) => (
        <StatusChip
          tono={row.original.cuenta.activa ? "verde" : "neutro"}
          etiqueta={row.original.cuenta.activa ? "Activa" : "Inactiva"}
        />
      ),
    },
  ];

  const botonNueva = (
    <Button onClick={() => setDialogo({})}>
      <Plus aria-hidden />
      Nueva cuenta
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Catálogo de cuentas"
        conteo={cuentas.datos.length}
        descripcion="Las cuentas contables en dos niveles: las agrupadoras acumulan el saldo de sus subcuentas."
        acciones={
          <SoloConPermiso permiso="contabilidad.cuentas.crear">
            {botonNueva}
          </SoloConPermiso>
        }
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
          <KpiRow>
            <KpiCard
              etiqueta="Cuentas activas"
              valor={formatNumero(indicadores.activas)}
              subtexto={`De ${formatNumero(indicadores.total)} en el catálogo`}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Cuentas de sistema"
              valor={formatNumero(indicadores.deSistema)}
              subtexto={
                indicadores.faltaDeSistema
                  ? AVISO_FALTA_CUENTA_DE_SISTEMA
                  : "Las usan las pólizas automáticas"
              }
              tono={indicadores.faltaDeSistema ? "peligro" : "neutro"}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Subcuentas sin movimientos"
              valor={formatNumero(indicadores.subcuentasSinMovimientos)}
              subtexto="Activas y sin pólizas vigentes"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Cuentas inactivas"
              valor={formatNumero(indicadores.inactivas)}
              subtexto="No se ofrecen al capturar pólizas"
              cargando={cargando}
            />
          </KpiRow>

          <div className="flex flex-col gap-3">
            <BarraFiltros onLimpiar={filtrando ? limpiarFiltros : undefined}>
              <PillsFiltro<FiltroTipoCuenta>
                etiqueta="Tipo de cuenta"
                valor={tipo}
                onChange={setTipo}
                opciones={[
                  { valor: "TODAS", etiqueta: "Todas", conteo: conteo.TODAS },
                  ...TIPOS_CUENTA.map((opcion) => ({
                    valor: opcion,
                    etiqueta: ETIQUETA_TIPO_CUENTA[opcion],
                    conteo: conteo[opcion],
                  })),
                ]}
              />
            </BarraFiltros>
            <div className="w-full max-w-xs">
              <InputGroup>
                <InputGroupAddon>
                  <Search aria-hidden />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  aria-label="Buscar por código o nombre"
                  placeholder="Buscar por código o nombre"
                  value={busqueda}
                  onChange={(evento) => setBusqueda(evento.target.value)}
                />
              </InputGroup>
            </div>
            <DataTable
              columnas={columnas}
              datos={visibles}
              cargando={cargando}
              tamanoPagina={50}
              idDeFila={(fila) => fila.cuenta.id}
              exportar={{ nombreArchivo: "catalogo-de-cuentas" }}
              onFilaClick={
                puedeEditar
                  ? (fila) => setDialogo({ cuentaId: fila.cuenta.id })
                  : undefined
              }
              filaActivaId={enEdicion?.id}
              filtrosActivos={filtrando}
              onLimpiarFiltros={limpiarFiltros}
              ocultarEnMovil={["tipo", "naturaleza"]}
              vacio={
                <EmptyState
                  icono={ListTree}
                  titulo="Todavía no hay cuentas"
                  descripcion="Crea las agrupadoras y sus subcuentas para empezar a capturar pólizas."
                  accion={puedeCrear ? botonNueva : undefined}
                />
              }
            />
          </div>
        </>
      )}

      <DialogoCuenta
        abierto={dialogo !== null}
        onAbiertoChange={(abrir) => !abrir && setDialogo(null)}
        cuenta={enEdicion}
        cuentas={cuentas.datos}
        polizas={polizasTodas}
      />
    </>
  );
}
