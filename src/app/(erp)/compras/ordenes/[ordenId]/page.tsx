import { DetalleOrden } from "@/modulos/compras/ordenes/detalle-orden";

export default async function PaginaDetalleOrden({
  params,
}: PageProps<"/compras/ordenes/[ordenId]">) {
  const { ordenId } = await params;
  return <DetalleOrden ordenId={ordenId} />;
}
