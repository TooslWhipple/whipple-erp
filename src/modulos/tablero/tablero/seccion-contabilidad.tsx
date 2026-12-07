"use client";

import { KpiCard, KpiRow } from "@/components/shared";
import { repoCuentasContables, repoPolizas } from "@/modulos/contabilidad";
import { useLista } from "@/nucleo/datos/hooks";
import { formatMesAnio, formatMoneda, formatPorcentaje } from "@/nucleo/formato";
import type { Rol } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";

import {
  PERMISOS_TABLERO,
  RUTAS_TABLERO,
  enlaceSiPuede,
  resumenContabilidad,
} from "./agregados";
import { BloqueSeccion, estadoDeConsultas } from "./bloque-seccion";

/** Utilidad del último mes con pólizas, la acumulada del año y el margen. */
export function SeccionContabilidad({
  rol,
  hoy,
}: {
  rol: Rol | undefined;
  hoy: FechaISO;
}) {
  const polizas = useLista(repoPolizas);
  const cuentas = useLista(repoCuentasContables);
  const { cargando, error } = estadoDeConsultas([polizas, cuentas]);

  const resumen = resumenContabilidad({
    polizas: polizas.datos,
    cuentas: cuentas.datos,
    hoy,
  });
  const enlace = enlaceSiPuede(
    rol,
    PERMISOS_TABLERO.estadosFinancieros,
    RUTAS_TABLERO.estadosFinancieros,
  );
  const mes = resumen.mes === null ? "Sin pólizas aplicadas" : formatMesAnio(resumen.mes);
  const tonoDe = (valor: number) => (valor < 0 ? "peligro" : "neutro");

  return (
    <BloqueSeccion
      titulo="Contabilidad"
      descripcion="Resultados de las pólizas aplicadas."
      error={error}
    >
      <KpiRow>
        <KpiCard
          etiqueta={resumen.esMesEnCurso ? "Utilidad del mes" : "Utilidad del último mes"}
          valor={formatMoneda(resumen.delMes.utilidad)}
          subtexto={
            resumen.mes === null || resumen.esMesEnCurso
              ? mes
              : `${mes}: el mes en curso aún no tiene pólizas`
          }
          tono={tonoDe(resumen.delMes.utilidad)}
          cargando={cargando}
          href={enlace}
        />
        <KpiCard
          etiqueta={`Utilidad acumulada ${hoy.slice(0, 4)}`}
          valor={formatMoneda(resumen.acumulado.utilidad)}
          subtexto="Del 1 de enero a hoy"
          tono={tonoDe(resumen.acumulado.utilidad)}
          cargando={cargando}
          href={enlace}
        />
        <KpiCard
          etiqueta="Margen"
          valor={formatPorcentaje(resumen.margen)}
          subtexto={resumen.mes === null ? mes : `Utilidad entre ingresos de ${mes}`}
          tono={tonoDe(resumen.margen)}
          cargando={cargando}
          href={enlace}
        />
      </KpiRow>
    </BloqueSeccion>
  );
}
