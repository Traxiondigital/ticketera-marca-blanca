import type { Metadata } from "next";
import Link from "next/link";
import { ui } from "@/components/ui";
import { PLATFORM_NAME } from "@/config/brand";
import { requirePlatformAdmin } from "@/lib/auth";
import { signOut } from "../panel/actions";

export const metadata: Metadata = { title: `Superadmin · ${PLATFORM_NAME}` };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requirePlatformAdmin();

  return (
    <div className="flex min-h-full flex-1 flex-col bg-zinc-50">
      <header className="border-b border-zinc-200 bg-zinc-900 text-white">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between gap-3 px-4">
          <Link href="/admin" className="font-semibold tracking-tight">
            {PLATFORM_NAME} · Superadmin
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-zinc-300 sm:inline">{user.email}</span>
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
