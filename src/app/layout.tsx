import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { PLATFORM_NAME } from "@/config/brand";
import { LOCALE } from "@/config/locale";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: PLATFORM_NAME,
  description: `Venta de entradas con ${PLATFORM_NAME}`,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang={LOCALE}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* Las páginas leen datos de la petición (host, sesión): se transmiten tras este límite. */}
        <Suspense fallback={null}>{children}</Suspense>
      </body>
    </html>
  );
}
