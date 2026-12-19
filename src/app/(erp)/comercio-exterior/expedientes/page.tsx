import { PantallaExpedientes } from "@/modulos/comercio-exterior/expedientes/expedientes";

export default async function PaginaExpedientesAduanales({
  searchParams,
}: PageProps<"/comercio-exterior/expedientes">) {
  const { id } = await searchParams;
  return <PantallaExpedientes idInicial={typeof id === "string" ? id : undefined} />;
}
