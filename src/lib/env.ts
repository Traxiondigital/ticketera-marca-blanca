/**
 * Acceso a variables de entorno públicas. Se leen al usarlas (no al importar) para que
 * el build no dependa de ellas, y fallan con un mensaje claro si faltan.
 */
function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Falta la variable de entorno ${name}. Revisa .env.example.`);
  }
  return value;
}

export const env = {
  get appUrl() {
    return required("NEXT_PUBLIC_APP_URL", process.env.NEXT_PUBLIC_APP_URL).replace(/\/$/, "");
  },
  get rootDomain() {
    return required("NEXT_PUBLIC_ROOT_DOMAIN", process.env.NEXT_PUBLIC_ROOT_DOMAIN);
  },
  get supabaseUrl() {
    return required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
  },
  get supabasePublishableKey() {
    return required(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    );
  },
};
