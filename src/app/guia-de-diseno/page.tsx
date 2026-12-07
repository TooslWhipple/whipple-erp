import type { Metadata } from "next";

import { GuiaDeDiseno } from "./guia-de-diseno";

export const metadata: Metadata = {
  title: "Guía de diseño · Whipple ERP",
  description: "Tokens, primitivos y componentes compartidos del sistema de diseño.",
};

export default function PaginaGuiaDeDiseno() {
  return <GuiaDeDiseno />;
}
