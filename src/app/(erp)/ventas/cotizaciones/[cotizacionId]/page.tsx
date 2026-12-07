import { DetalleCotizacion } from "@/modulos/ventas/cotizaciones/detalle-cotizacion";

export default async function PaginaDetalleCotizacion({
  params,
}: PageProps<"/ventas/cotizaciones/[cotizacionId]">) {
  const { cotizacionId } = await params;
  return <DetalleCotizacion cotizacionId={cotizacionId} />;
}
