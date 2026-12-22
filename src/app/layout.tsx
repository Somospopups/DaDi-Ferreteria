import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "react-data-table-component/css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "DA-DI Ferretería — Materiales para la construcción",
    template: "%s · DA-DI Ferretería",
  },
  description:
    "DA-DI Ferretería — Materiales para la construcción e implementos agrícolas en Mattaldi, Córdoba. Cemento, ladrillos, hierro, pinturas, herramientas y más. Hacé tu pedido online o pedí tu presupuesto.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-icon.png", type: "image/png", sizes: "180x180" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" data-scroll-behavior="smooth">
      <body className={`${inter.variable} antialiased`}>{children}</body>
    </html>
  );
}
