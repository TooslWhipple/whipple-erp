import { PantallaEmbarques } from "@/modulos/comercio-exterior/embarques/embarques";

export default async function PaginaEmbarques({
  searchParams,
}: PageProps<"/comercio-exterior/embarques">) {
  const { id } = await searchParams;
  return <PantallaEmbarques idInicial={typeof id === "string" ? id : undefined} />;
}
