import { PantallaCuentasPorCobrar } from "@/modulos/finanzas/cuentas-por-cobrar/cuentas-por-cobrar";

export default async function PaginaCuentasPorCobrar({
  searchParams,
}: PageProps<"/finanzas/cuentas-por-cobrar">) {
  const { id } = await searchParams;
  return <PantallaCuentasPorCobrar idInicial={typeof id === "string" ? id : undefined} />;
}
