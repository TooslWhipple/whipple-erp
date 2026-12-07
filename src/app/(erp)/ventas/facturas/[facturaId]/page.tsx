import { DetalleFactura } from "@/modulos/ventas/facturas/detalle-factura";

export default async function PaginaDetalleFactura({
  params,
}: PageProps<"/ventas/facturas/[facturaId]">) {
  const { facturaId } = await params;
  return <DetalleFactura facturaId={facturaId} />;
}
