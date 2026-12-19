import { PantallaExpedientes } from "@/modulos/proyectos/servicios/expediente/expediente-por-servicio";

export default async function PaginaExpedientes({
  searchParams,
}: PageProps<"/proyectos/expedientes">) {
  const { id } = await searchParams;
  return <PantallaExpedientes idInicial={typeof id === "string" ? id : undefined} />;
}
