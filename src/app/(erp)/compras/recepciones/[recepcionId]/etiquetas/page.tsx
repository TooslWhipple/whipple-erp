import { PantallaEtiquetas } from "@/modulos/compras/recepciones/etiquetas-recepcion";

export default async function PaginaEtiquetasDeRecepcion({
  params,
}: PageProps<"/compras/recepciones/[recepcionId]/etiquetas">) {
  const { recepcionId } = await params;
  return <PantallaEtiquetas recepcionId={recepcionId} />;
}
