/** Resultado de una acción de formulario: un error para mostrar o un mensaje de éxito. */
export type ActionState = { error?: string; ok?: string };

type DbError = { code?: string; message: string };

/**
 * Convierte un error de la base de datos en un mensaje para la persona.
 * Los errores que levantan nuestras funciones ya vienen redactados en español;
 * los de Postgres (permisos, restricciones) se reemplazan por un texto genérico.
 */
export function dbErrorMessage(error: DbError): string {
  const fromPostgres = /^(permission denied|new row violates|duplicate key|null value|invalid input)/i.test(error.message);

  if (!fromPostgres && ["42501", "23505", "P0002"].includes(error.code ?? "")) {
    return error.message;
  }
  switch (error.code) {
    case "42501":
      return "No tienes permiso para hacer esto.";
    case "23505":
      return "Ya existe un registro con esos datos.";
    case "23514":
    case "22P02":
      return "Revisa los datos ingresados.";
    default:
      return "Ocurrió un error. Inténtalo de nuevo.";
  }
}
