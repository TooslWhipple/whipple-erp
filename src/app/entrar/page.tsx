import type { Metadata } from "next";

import { Entrar } from "./entrar";

export const metadata: Metadata = {
  title: "Entrar · Whipple ERP",
};

export default function PaginaEntrar() {
  return <Entrar />;
}
