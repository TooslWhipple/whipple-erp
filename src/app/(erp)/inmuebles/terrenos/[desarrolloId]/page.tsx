import { DetalleDesarrollo } from "@/modulos/inmuebles/terrenos/detalle-desarrollo";

export default async function PaginaDetalleDesarrollo({
  params,
}: PageProps<"/inmuebles/terrenos/[desarrolloId]">) {
  const { desarrolloId } = await params;
  return <DetalleDesarrollo desarrolloId={desarrolloId} />;
}
