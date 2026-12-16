import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { PLATFORM_NAME } from "@/config/brand";
import { resolveTenantBrand } from "@/lib/tenancy/resolve";
import { readableTextColor } from "@/lib/tenancy/theme";

export async function generateMetadata({ params }: LayoutProps<"/t/[tenant]">): Promise<Metadata> {
  const { tenant } = await params;
  const brand = await resolveTenantBrand(decodeURIComponent(tenant));
  return brand ? { title: { default: brand.name, template: `%s · ${brand.name}` } } : {};
}

export default async function TenantLayout({ children, params }: LayoutProps<"/t/[tenant]">) {
  const { tenant } = await params;
  const brand = await resolveTenantBrand(decodeURIComponent(tenant));
  if (!brand) notFound();

  const theme = {
    "--brand": brand.primaryColor,
    "--brand-contrast": readableTextColor(brand.primaryColor),
  } as CSSProperties;

  return (
    <div style={theme} className="flex min-h-full flex-1 flex-col">
      <header className="bg-(--brand) text-(--brand-contrast)">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center gap-3 px-4">
          {brand.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- logo externo de la productora
            <img src={brand.logoUrl} alt="" className="h-8 w-auto" />
          ) : null}
          <span className="text-lg font-semibold tracking-tight">{brand.name}</span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
      <footer className="px-4 py-6 text-center text-xs text-zinc-500">
        Venta de entradas con {PLATFORM_NAME}
      </footer>
    </div>
  );
}
