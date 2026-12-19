import { PantallaDanados } from "@/modulos/inventario/danados/danados";

export default async function PaginaMercanciaDanada({
  searchParams,
}: PageProps<"/inventario/danados">) {
  const { id } = await searchParams;
  return <PantallaDanados idInicial={typeof id === "string" ? id : undefined} />;
}
