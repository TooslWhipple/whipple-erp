import { PantallaConciliacion } from "@/modulos/finanzas/conciliacion/conciliacion";

export default async function PaginaConciliacion({
  searchParams,
}: PageProps<"/finanzas/conciliacion">) {
  const { id } = await searchParams;
  return <PantallaConciliacion idInicial={typeof id === "string" ? id : undefined} />;
}
