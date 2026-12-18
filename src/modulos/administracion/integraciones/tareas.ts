import { mesDe } from "@/nucleo/fechas";
import { formatCantidad } from "@/nucleo/formato";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import type { TareaProgramada } from "@/nucleo/programador/tipos";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { repoLotesDeSincronizacion } from "./datos/repositorios";
import { configuracionDeIntegracion, sincronizar } from "./datos/servicios";
import { ETIQUETA_ENTIDAD } from "./dominio/exportacion";
import type { EntidadSincronizable } from "./dominio/tipos";

const SIN_AUTOMATICA = "Sincronización automática apagada";

/**
 * Manda a diario lo que la configuración activa (decisión 7): las pólizas del
 * mes en curso de la sucursal en turno, solo con Contabilidad prendida, y los
 * clientes y proveedores (de empresa) una sola vez por día aunque la tarea
 * corra en cada sucursal. El error de una entidad no detiene a las demás.
 */
async function sincronizarSola(hoy: FechaISO): Promise<string> {
  const configuracion = await configuracionDeIntegracion();
  if (!configuracion.automatica) return SIN_AUTOMATICA;

  const enviadasHoy = new Set(
    (await repoLotesDeSincronizacion.listarTodas())
      .filter((lote) => lote.automatico && lote.fecha === hoy)
      .map((lote) => lote.entidad),
  );
  const contabilidadPrendida = await solucionPrendida("contabilidad");

  let lotes = 0;
  let registros = 0;
  const omitidas: string[] = [];
  const fallidas: string[] = [];

  for (const entidad of configuracion.entidadesActivas) {
    const nombre = ETIQUETA_ENTIDAD[entidad];
    if (entidad === "POLIZAS" && !contabilidadPrendida) {
      omitidas.push(`${nombre} (Contabilidad apagada)`);
      continue;
    }
    if (entidad !== "POLIZAS" && enviadasHoy.has(entidad)) {
      omitidas.push(`${nombre} (ya se enviaron hoy)`);
      continue;
    }
    try {
      const { lote } = await sincronizar({
        entidad,
        periodo: periodoDe(entidad, hoy),
        automatica: true,
      });
      lotes += 1;
      registros += lote.enviados;
    } catch (error) {
      if (!(error instanceof ErrorDeNegocio)) throw error;
      fallidas.push(`${nombre}: ${error.message}`);
    }
  }

  const partes = [
    `${formatCantidad(lotes, "lote enviado", "lotes enviados")} con ${formatCantidad(registros, "registro", "registros")}`,
  ];
  if (omitidas.length > 0) partes.push(`Omitidas: ${omitidas.join(", ")}`);
  if (fallidas.length > 0) partes.push(`Fallidas: ${fallidas.join(", ")}`);
  return partes.join(". ");
}

function periodoDe(entidad: EntidadSincronizable, hoy: FechaISO): string | undefined {
  return entidad === "POLIZAS" ? mesDe(hoy) : undefined;
}

/** Envío diario a un ERP externo: solo corre con la solución prendida. */
export const tareaSincronizacionErpExterno: TareaProgramada = {
  clave: "administracion.sincronizacion-erp-externo",
  etiqueta: "Sincronización con ERP externo",
  modulo: "administracion",
  solucion: "sincronizacion-erp-externo",
  ejecutar: sincronizarSola,
};

/** Las tareas de integraciones; es lo que carga el aporte con `import()`. */
export function tareasDeIntegraciones(): TareaProgramada[] {
  return [tareaSincronizacionErpExterno];
}
