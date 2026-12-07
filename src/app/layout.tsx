import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";

import { Proveedores } from "@/components/proveedores";
import { Toaster } from "@/components/ui/sonner";
import { CLAVE_CONFIGURACION } from "@/nucleo/claves";

import "./globals.css";

export const metadata: Metadata = {
  title: "Whipple ERP",
  description: "Demo navegable de un ERP modular para constructoras.",
};

/**
 * Corre al parsear el HTML, antes del primer pintado: lee la configuración
 * guardada (forma de zustand persist) y pone la clase del tema, la densidad y
 * los tonos de marca ya calculados. Si la clave no existe no toca nada.
 */
const SCRIPT_TEMA = `(function(){try{
var raw=localStorage.getItem(${JSON.stringify(CLAVE_CONFIGURACION)});if(!raw)return;
var s=(JSON.parse(raw)||{}).state||{};var d=document.documentElement;
var oscuro=s.tema==="oscuro"||(s.tema==="sistema"&&window.matchMedia("(prefers-color-scheme: dark)").matches);
d.classList.toggle("dark",oscuro);
if(s.densidad==="compacta"||s.densidad==="comoda")d.setAttribute("data-densidad",s.densidad);
var t=s.tonosMarca;var hex=/^#[0-9a-fA-F]{6}$/;
if(t&&t.claro&&t.oscuro){["claro","oscuro"].forEach(function(tema){["primario","texto","hover","sutil"].forEach(function(k){
var v=t[tema][k];if(typeof v==="string"&&hex.test(v))d.style.setProperty("--marca-"+tema+"-"+k,v);});});}
}catch(e){}})();`;

function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="es-MX"
      data-densidad="comoda"
      className={`${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <InlineScript html={SCRIPT_TEMA} />
      </head>
      <body>
        <Proveedores>{children}</Proveedores>
        <Toaster />
      </body>
    </html>
  );
}
