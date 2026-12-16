import { PantallaCierreDiario } from "@/modulos/finanzas/cierre-diario/cierre-diario";

export default async function PaginaCierreDiario({
  searchParams,
}: PageProps<"/finanzas/cierre-diario">) {
  const { fecha } = await searchParams;
  return (
    <PantallaCierreDiario fechaInicial={typeof fecha === "string" ? fecha : undefined} />
  );
}
