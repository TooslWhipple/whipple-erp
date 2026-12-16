import { DetalleCotizacion } from "@/modulos/inmuebles/comercializacion/cotizaciones/detalle-cotizacion";

export default async function PaginaDetalleCotizacionDeRenta({
  params,
}: PageProps<"/inmuebles/cotizaciones/[folio]">) {
  const { folio } = await params;
  return <DetalleCotizacion folio={folio} />;
}
