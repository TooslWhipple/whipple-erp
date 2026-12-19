"use client";

import { ArrowLeft, Download, FileSpreadsheet, Printer } from "lucide-react";

import { BotonImprimir, HojaDocumento, InsigniaDemostracion } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { descargarArchivo } from "@/nucleo/csv";
import { formatFecha, formatKilos, formatMesAnio } from "@/nucleo/formato";

import { deltaDeVariacion, formatCo2e, formatToneladas } from "../agregados";
import { csvDelReporte, nombreDelCsv, type ResumenDeReporte } from "./reporte";

/** «Descargar reporte»: la vista imprimible o el CSV del mes (decisión 13). */
export function MenuDescargarReporte({
  resumen,
  onVistaImprimible,
}: {
  /** `undefined` mientras no hay cliente ni tablero: el menú espera. */
  resumen: ResumenDeReporte | undefined;
  onVistaImprimible: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" disabled={resumen === undefined} />}
      >
        <Download aria-hidden />
        Descargar reporte
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onClick={onVistaImprimible}>
          <Printer aria-hidden />
          Vista imprimible
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            if (resumen) {
              descargarArchivo(nombreDelCsv(resumen), csvDelReporte(resumen));
            }
          }}
        >
          <FileSpreadsheet aria-hidden />
          CSV del mes
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const CELDA = "border-b border-borde py-1.5";

/** La hoja del reporte del mes, lista para imprimir; reemplaza a la pantalla. */
export function ReporteRecoleccion({
  resumen,
  onVolver,
}: {
  resumen: ResumenDeReporte;
  onVolver: () => void;
}) {
  const delta = deltaDeVariacion(resumen.variacion);
  return (
    <div className="flex flex-col gap-4">
      <div data-no-imprimir className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" onClick={onVolver}>
          <ArrowLeft aria-hidden />
          Volver
        </Button>
        <div className="flex items-center gap-2">
          <InsigniaDemostracion />
          <BotonImprimir />
        </div>
      </div>
      <HojaDocumento
        titulo="Reporte de recolección de residuos"
        subtitulo={resumen.cliente}
        meta={[
          { etiqueta: "Periodo", valor: formatMesAnio(resumen.mes) },
          { etiqueta: "Recolectado", valor: formatToneladas(resumen.toneladas) },
          { etiqueta: "Emisiones", valor: formatCo2e(resumen.co2eKg) },
        ]}
        pie={
          <p>
            CO2e calculado con un factor por tipo de residuo, de demostración y por
            validar; no es un cálculo certificado.
            {delta ? ` Respecto al mes anterior: ${delta.texto.toLowerCase()}.` : ""}
          </p>
        }
      >
        <div className="space-y-6">
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Por tipo de residuo</h2>
            {resumen.porTipo.length === 0 ? (
              <p className="text-texto-secundario">Sin recolecciones en el periodo.</p>
            ) : (
              <table className="w-full text-left">
                <thead className="text-xs text-texto-secundario">
                  <tr>
                    <th className={CELDA}>Residuo</th>
                    <th className={CELDA}>Clasificación</th>
                    <th className={`${CELDA} text-right`}>Peso</th>
                    <th className={`${CELDA} text-right`}>CO2e</th>
                  </tr>
                </thead>
                <tbody>
                  {resumen.porTipo.map((t) => (
                    <tr key={t.nombre}>
                      <td className={CELDA}>{t.nombre}</td>
                      <td className={CELDA}>{t.clasificacion}</td>
                      <td className={`${CELDA} text-right tabular-nums`}>
                        {formatKilos(t.kg)}
                      </td>
                      <td className={`${CELDA} text-right tabular-nums`}>
                        {formatCo2e(t.co2eKg)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Servicios del mes</h2>
            {resumen.servicios.length === 0 ? (
              <p className="text-texto-secundario">Sin servicios recolectados.</p>
            ) : (
              <table className="w-full text-left">
                <thead className="text-xs text-texto-secundario">
                  <tr>
                    <th className={CELDA}>Folio</th>
                    <th className={CELDA}>Fecha</th>
                    <th className={`${CELDA} text-right`}>Peso</th>
                    <th className={`${CELDA} text-right`}>CO2e</th>
                  </tr>
                </thead>
                <tbody>
                  {resumen.servicios.map((s) => (
                    <tr key={s.folio}>
                      <td className={`${CELDA} font-mono`}>{s.folio}</td>
                      <td className={`${CELDA} tabular-nums`}>{formatFecha(s.fecha)}</td>
                      <td className={`${CELDA} text-right tabular-nums`}>
                        {formatKilos(s.kg)}
                      </td>
                      <td className={`${CELDA} text-right tabular-nums`}>
                        {formatCo2e(s.co2eKg)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-medium">
                    <td className="py-1.5" colSpan={2}>
                      Total
                    </td>
                    <td className="py-1.5 text-right tabular-nums">
                      {formatKilos(resumen.kg)}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">
                      {formatCo2e(resumen.co2eKg)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}
          </section>
        </div>
      </HojaDocumento>
    </div>
  );
}
