import { FichaCliente } from "@/modulos/catalogos/cliente-360/ficha/ficha-cliente";

export default async function PaginaFichaCliente({
  params,
}: PageProps<"/catalogos/cliente-360/[clienteId]">) {
  const { clienteId } = await params;
  return <FichaCliente key={clienteId} clienteId={clienteId} />;
}
