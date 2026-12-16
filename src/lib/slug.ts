/** Convierte un título en un texto apto para URL: "Año Nuevo 2027 ¡Fiesta!" → "ano-nuevo-2027-fiesta". */
export function slugify(text: string, maxLength = 60): string {
  const slug = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/, "");
  return slug || "evento";
}
