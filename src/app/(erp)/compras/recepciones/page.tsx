import { PantallaRecepciones } from "@/modulos/compras/recepciones/recepciones";

export default async function PaginaRecepciones({
  searchParams,
}: PageProps<"/compras/recepciones">) {
  const { id } = await searchParams;
  return <PantallaRecepciones idInicial={typeof id === "string" ? id : undefined} />;
}
