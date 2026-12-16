import type { Metadata } from "next";
import Link from "next/link";
import { ui } from "@/components/ui";
import { PLATFORM_NAME } from "@/config/brand";
import { isPlatformAdmin, requireUser } from "@/lib/auth";
import { signOut } from "./actions";

export const metadata: Metadata = { title: { default: "Panel", template: `%s · ${PLATFORM_NAME}` } };

export default async function PanelLayout({ children }: LayoutProps<"/panel">) {
  const user = await requireUser();
  const admin = await isPlatformAdmin();

  return (
    <div className="flex min-h-full flex-1 flex-col bg-zinc-50">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between gap-3 px-4">
          <Link href="/panel" className="font-semibold tracking-tight text-zinc-900">
            {PLATFORM_NAME}
          </Link>
          <div className="flex items-center gap-3">
            {admin ? (
              <Link href="/admin" className="text-sm font-medium text-zinc-700 underline-offset-4 hover:underline">
                Superadmin
              </Link>
            ) : null}
            <span className="hidden text-sm text-zinc-500 sm:inline">{user.email}</span>
            <form action={signOut}>
              <button type="submit" className={ui.buttonSecondary}>
                Salir
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-6">{children}</main>
    </div>
  );
}
