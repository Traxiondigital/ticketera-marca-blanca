"use client";

import { startTransition, useActionState, type FormEvent, type ReactNode } from "react";
import type { ActionState } from "@/lib/action-state";
import { ui } from "./ui";

type Props = {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  submitLabel: string;
  children?: ReactNode;
  className?: string;
  variant?: "primary" | "secondary";
};

/** Formulario conectado a una acción de servidor: muestra su error o su mensaje de éxito. */
export function ActionForm({ action, submitLabel, children, className, variant = "primary" }: Props) {
  const [state, formAction, pending] = useActionState(action, {});

  // React vacía el formulario al terminar una acción. Enviándola a mano se conserva
  // lo que la persona escribió, para que pueda corregir un error sin empezar de nuevo.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form action={formAction} onSubmit={handleSubmit} className={className ?? "flex flex-col gap-4"}>
      {children}
      <button type="submit" disabled={pending} className={variant === "primary" ? ui.button : ui.buttonSecondary}>
        {pending ? "Un momento…" : submitLabel}
      </button>
      <p aria-live="polite" className="text-sm empty:hidden">
        {state.error ? <span className="text-red-600">{state.error}</span> : null}
        {state.ok ? <span className="text-green-700">{state.ok}</span> : null}
      </p>
    </form>
  );
}
