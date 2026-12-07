"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet } from "lucide-react";
import Link from "next/link";

import {
  EmptyState,
  EstadoError,
  PageHeader,
  SegmentedControl,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { repoCategorias } from "@/modulos/catalogos";
import { repoCuentasPorCobrar, repoCuentasPorPagar } from "@/modulos/finanzas";
import { repoProyectos } from "@/modulos/proyectos";
import { descargarArchivo } from "@/nucleo/csv";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy, mesDe } from "@/nucleo/fechas";
import { formatMesAnio } from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { repoCuentasContables, repoPolizas } from "../datos/repositorios";
import { balanza } from "../dominio/balanza";
import { balanceGeneral } from "../dominio/estados";
import { resultadoPorProyecto } from "../dominio/resultado-por-proyecto";
import {
  csvBalance,
  csvResultados,
  estadoDeResultadosComparado,
  filasConMovimiento,
  mesDelAnioAnterior,
  mesesHasta,
  periodoDe,
  serieDeResultados,
  type ModoPeriodo,
} from "./agregados";
import { PestanaBalance } from "./pestana-balance";
import { PestanaBalanza } from "./pestana-balanza";
import { PestanaPorProyecto } from "./pestana-por-proyecto";
import { PestanaResultados } from "./pestana-resultados";

type Pestana = "balanza" | "resultados" | "balance" | "proyecto";

const MESES_ELEGIBLES = 24;

/**
 * Estados financieros (decisión 7): balanza de comprobación, estado de
 * resultados, balance general y, si el módulo de proyectos está activo,
 * resultado por proyecto. Cada pestaña exporta a CSV.
 */
export function PantallaEstadosFinancieros() {
  const polizas = useLista(repoPolizas);
  const cuentas = useLista(repoCuentasContables);
  const cuentasPorCobrar = useLista(repoCuentasPorCobrar);
  const cuentasPorPagar = useLista(repoCuentasPorPagar);
  const proyectos = useLista(repoProyectos);
  const categorias = useLista(repoCategorias);
  const conProyectos = useModuloActivo("proyectos");
  const puedeCapturar = usePermiso("contabilidad.polizas.crear");
  const puedeRegistrarCuentas = usePermiso("finanzas.cuentas-por-cobrar.crear");
  const clienteConsultas = useQueryClient();
  const mesActual = mesDe(hoy());

  const [mes, setMes] = useState(mesActual);
  const [modo, setModo] = useState<ModoPeriodo>("MES");
  const [pestana, setPestana] = useState<Pestana>("balanza");

  const consultas = [
    polizas,
    cuentas,
    cuentasPorCobrar,
    cuentasPorPagar,
    proyectos,
    categorias,
  ];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const { desde, hasta } = periodoDe(mes, modo);
  const filasBalanza = useMemo(
    () => balanza(polizas.datos, cuentas.datos, desde, hasta),
    [polizas.datos, cuentas.datos, desde, hasta],
  );
  const resultados = useMemo(
    () => estadoDeResultadosComparado(polizas.datos, cuentas.datos, mes),
    [polizas.datos, cuentas.datos, mes],
  );
  const serie = useMemo(
    () => serieDeResultados(polizas.datos, cuentas.datos, mes),
    [polizas.datos, cuentas.datos, mes],
  );
  const balance = useMemo(
    () => balanceGeneral(polizas.datos, cuentas.datos, periodoDe(mes, "MES").hasta),
    [polizas.datos, cuentas.datos, mes],
  );
  const porProyecto = useMemo(
    () =>
      resultadoPorProyecto(
        proyectos.datos,
        cuentasPorCobrar.datos,
        cuentasPorPagar.datos,
        categorias.datos,
        desde,
        hasta,
      ),
    [
      proyectos.datos,
      cuentasPorCobrar.datos,
      cuentasPorPagar.datos,
      categorias.datos,
      desde,
      hasta,
    ],
  );

  const meses = mesesHasta(mesActual, MESES_ELEGIBLES).reverse();
  const itemsMes = Object.fromEntries(
    meses.map((opcion) => [opcion, formatMesAnio(opcion)]),
  );
  const pestanaVisible = pestana === "proyecto" && !conProyectos ? "balanza" : pestana;
  const sinPolizas =
    !cargando && !polizas.datos.some((poliza) => poliza.estado === "APLICADA");
  const irAPolizas = puedeCapturar ? (
    <Link href="/contabilidad/polizas" className={buttonVariants()}>
      Ir a pólizas
    </Link>
  ) : undefined;
  const sufijo = `${mes}${modo === "ACUMULADO" ? "-acumulado" : ""}`;

  return (
    <>
      <PageHeader
        titulo="Estados financieros"
        descripcion="Balanza, estado de resultados y balance general a partir de las pólizas aplicadas."
      />

      <div className="flex flex-wrap items-center gap-3">
        <Select
          items={itemsMes}
          value={mes}
          onValueChange={(valor) => {
            if (valor) setMes(String(valor));
          }}
        >
          <SelectTrigger size="sm" aria-label="Mes" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {meses.map((opcion) => (
              <SelectItem key={opcion} value={opcion}>
                {formatMesAnio(opcion)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <SegmentedControl<ModoPeriodo>
          etiqueta="Periodo"
          valor={modo}
          onChange={setModo}
          opciones={[
            { valor: "MES", etiqueta: "Del mes" },
            { valor: "ACUMULADO", etiqueta: "Acumulado del año" },
          ]}
        />
      </div>

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : sinPolizas ? (
        <EmptyState
          icono={FileSpreadsheet}
          titulo="Todavía no hay pólizas aplicadas"
          descripcion="Los estados financieros se arman con las pólizas aplicadas. Captura la primera o genera las del mes."
          accion={irAPolizas}
        />
      ) : (
        <Tabs
          value={pestanaVisible}
          onValueChange={(valor) => setPestana(valor as Pestana)}
        >
          <TabsList>
            <TabsTrigger value="balanza">Balanza de comprobación</TabsTrigger>
            <TabsTrigger value="resultados">Estado de resultados</TabsTrigger>
            <TabsTrigger value="balance">Balance general</TabsTrigger>
            {conProyectos ? (
              <TabsTrigger value="proyecto">Resultado por proyecto</TabsTrigger>
            ) : null}
          </TabsList>
          <TabsContent value="balanza">
            <PestanaBalanza
              filas={filasConMovimiento(filasBalanza)}
              todas={filasBalanza}
              cargando={cargando}
              nombreArchivo={`balanza-${sufijo}`}
              accionVacia={irAPolizas}
            />
          </TabsContent>
          <TabsContent value="resultados">
            <PestanaResultados
              filas={resultados.filas}
              mes={mes}
              mesPrevio={mesDelAnioAnterior(mes)}
              serie={serie}
              cargando={cargando}
              onExportar={() =>
                descargarArchivo(
                  `estado-de-resultados-${mes}.csv`,
                  csvResultados(resultados.filas),
                )
              }
            />
          </TabsContent>
          <TabsContent value="balance">
            <PestanaBalance
              balance={balance}
              cargando={cargando}
              onExportar={() =>
                descargarArchivo(`balance-general-${mes}.csv`, csvBalance(balance))
              }
            />
          </TabsContent>
          {conProyectos ? (
            <TabsContent value="proyecto">
              <PestanaPorProyecto
                renglones={porProyecto}
                cargando={cargando}
                nombreArchivo={`resultado-por-proyecto-${sufijo}`}
                accionVacia={
                  puedeRegistrarCuentas ? (
                    <Link
                      href="/finanzas/cuentas-por-cobrar"
                      className={buttonVariants({ variant: "outline" })}
                    >
                      Ir a cuentas por cobrar
                    </Link>
                  ) : undefined
                }
              />
            </TabsContent>
          ) : null}
        </Tabs>
      )}
    </>
  );
}
