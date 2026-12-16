import { PantallaDiscrepancias } from "@/modulos/finanzas/discrepancias/discrepancias";

export default async function PaginaDiscrepancias({
  searchParams,
}: PageProps<"/finanzas/discrepancias">) {
  const { id } = await searchParams;
  return <PantallaDiscrepancias idInicial={typeof id === "string" ? id : undefined} />;
}
