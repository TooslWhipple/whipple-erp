import { PantallaCredito } from "@/modulos/finanzas/credito/credito";

export default async function PaginaCredito({
  searchParams,
}: PageProps<"/finanzas/credito">) {
  const { cliente } = await searchParams;
  const clienteInicial = typeof cliente === "string" ? cliente : undefined;
  return (
    <PantallaCredito key={clienteInicial ?? "lista"} clienteInicial={clienteInicial} />
  );
}
