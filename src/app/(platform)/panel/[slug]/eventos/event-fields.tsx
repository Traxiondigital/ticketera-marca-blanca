import { ui } from "@/components/ui";
import { dateToChileInput } from "@/lib/datetime";

type Props = {
  event?: {
    title: string;
    description: string;
    venue_name: string;
    venue_address: string;
    starts_at: string;
    ends_at: string | null;
  };
  disabled?: boolean;
};

/** Campos compartidos por los formularios de crear y editar evento. */
export function EventFields({ event, disabled }: Props) {
  return (
    <fieldset disabled={disabled} className="flex flex-col gap-4 disabled:opacity-70">
      <label className={ui.label}>
        Nombre del evento
        <input name="title" required maxLength={120} defaultValue={event?.title} placeholder="Fiesta de Año Nuevo" className={ui.input} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={ui.label}>
          Inicio (hora de Chile)
          <input
            name="startsAt"
            type="datetime-local"
            required
            defaultValue={event ? dateToChileInput(event.starts_at) : undefined}
            className={ui.input}
          />
        </label>
        <label className={ui.label}>
          Término (opcional)
          <input
            name="endsAt"
            type="datetime-local"
            defaultValue={event?.ends_at ? dateToChileInput(event.ends_at) : undefined}
            className={ui.input}
          />
        </label>
      </div>
      <label className={ui.label}>
        Lugar
        <input name="venueName" maxLength={120} defaultValue={event?.venue_name} placeholder="Club Noche" className={ui.input} />
      </label>
      <label className={ui.label}>
        Dirección
        <input
          name="venueAddress"
          maxLength={200}
          defaultValue={event?.venue_address}
          placeholder="Av. Ejemplo 123, Providencia"
          className={ui.input}
        />
      </label>
      <label className={ui.label}>
        Descripción
        <textarea
          name="description"
          rows={5}
          maxLength={5000}
          defaultValue={event?.description}
          placeholder="Line-up, edad mínima, código de vestimenta…"
          className={`${ui.input} h-auto py-2`}
        />
      </label>
    </fieldset>
  );
}

export const EVENT_STATUS: Record<string, { label: string; className: string }> = {
  draft: { label: "Borrador", className: "bg-zinc-100 text-zinc-700" },
  published: { label: "Publicado", className: "bg-green-100 text-green-800" },
  cancelled: { label: "Cancelado", className: "bg-red-100 text-red-700" },
};

export function EventStatusBadge({ status }: { status: string }) {
  const { label, className } = EVENT_STATUS[status] ?? EVENT_STATUS.draft;
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${className}`}>{label}</span>;
}
