import { PantallaCuentasPorPagar } from "@/modulos/finanzas/cuentas-por-pagar/cuentas-por-pagar";

export default async function PaginaCuentasPorPagar({
  searchParams,
}: PageProps<"/finanzas/cuentas-por-pagar">) {
  const { id } = await searchParams;
  return <PantallaCuentasPorPagar idInicial={typeof id === "string" ? id : undefined} />;
}
