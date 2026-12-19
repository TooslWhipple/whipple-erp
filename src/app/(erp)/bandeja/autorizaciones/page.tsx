import { PantallaAutorizaciones } from "@/modulos/bandeja/autorizaciones/autorizaciones";

export default async function PaginaAutorizaciones({
  searchParams,
}: PageProps<"/bandeja/autorizaciones">) {
  const { id } = await searchParams;
  return <PantallaAutorizaciones idInicial={typeof id === "string" ? id : undefined} />;
}
