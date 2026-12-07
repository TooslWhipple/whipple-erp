import { DetalleProyecto } from "@/modulos/proyectos/detalle/detalle-proyecto";

export default async function PaginaDetalleProyecto({
  params,
}: PageProps<"/proyectos/[proyectoId]">) {
  const { proyectoId } = await params;
  return <DetalleProyecto proyectoId={proyectoId} />;
}
