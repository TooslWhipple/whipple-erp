import { PantallaPedidos } from "@/modulos/compras/pedidos/pedidos";

export default async function PaginaPedidos({
  searchParams,
}: PageProps<"/compras/pedidos">) {
  const { id } = await searchParams;
  return <PantallaPedidos idInicial={typeof id === "string" ? id : undefined} />;
}
