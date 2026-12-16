import { PLATFORM_NAME } from "@/config/brand";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">{PLATFORM_NAME}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Plataforma de venta de entradas. En construcción.
      </p>
    </main>
  );
}
