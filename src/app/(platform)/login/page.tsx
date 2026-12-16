import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { ui } from "@/components/ui";
import { PLATFORM_NAME } from "@/config/brand";
import { getCurrentUser } from "@/lib/auth";
import { requestLoginLink } from "./actions";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/panel");
  const { error } = await searchParams;

  return (
    <main className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-10">
      <div className={`${ui.card} flex w-full max-w-sm flex-col gap-5`}>
        <div className="flex flex-col gap-1">
          <p className={ui.muted}>{PLATFORM_NAME}</p>
          <h1 className={ui.h1}>Iniciar sesión</h1>
          <p className={ui.muted}>Te enviaremos un enlace de acceso a tu correo. No necesitas contraseña.</p>
        </div>
        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            El enlace no es válido o ya venció. Pide uno nuevo.
          </p>
        ) : null}
        <ActionForm action={requestLoginLink} submitLabel="Enviarme el enlace">
          <label className={ui.label}>
            Correo
            <input
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              placeholder="tu@correo.cl"
              className={ui.input}
            />
          </label>
        </ActionForm>
      </div>
    </main>
  );
}
