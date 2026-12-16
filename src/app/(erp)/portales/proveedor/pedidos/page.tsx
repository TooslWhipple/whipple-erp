import { PedidosDelPortal } from "@/modulos/portales/proveedor/pedidos/pedidos";

export default async function PaginaPedidosDelPortal({
  searchParams,
}: PageProps<"/portales/proveedor/pedidos">) {
  const { id } = await searchParams;
  return <PedidosDelPortal idInicial={typeof id === "string" ? id : undefined} />;
}
