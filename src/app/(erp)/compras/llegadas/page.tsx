import { PantallaLlegadas } from "@/modulos/compras/llegadas/llegadas";

export default async function PaginaLlegadas({
  searchParams,
}: PageProps<"/compras/llegadas">) {
  const { id } = await searchParams;
  return <PantallaLlegadas idInicial={typeof id === "string" ? id : undefined} />;
}
