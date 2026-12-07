import { Expediente } from "@/modulos/obra/expediente/expediente";

export default async function PaginaExpedienteObra({
  params,
}: PageProps<"/obra/[proyectoId]">) {
  const { proyectoId } = await params;
  return <Expediente proyectoId={proyectoId} />;
}
