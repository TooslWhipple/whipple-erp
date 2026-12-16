import { DetalleContrato } from "@/modulos/inmuebles/comercializacion/contratos/detalle-contrato";

export default async function PaginaDetalleContratoDeRenta({
  params,
}: PageProps<"/inmuebles/contratos/[folio]">) {
  const { folio } = await params;
  return <DetalleContrato folio={folio} />;
}
