import { PantallaAvisos } from "@/modulos/ventas/avisos/avisos";

export default async function PaginaAvisos({
  searchParams,
}: PageProps<"/ventas/avisos">) {
  const { cliente } = await searchParams;
  const clienteInicial = typeof cliente === "string" ? cliente : undefined;
  return (
    <PantallaAvisos key={clienteInicial ?? "lista"} clienteInicial={clienteInicial} />
  );
}
