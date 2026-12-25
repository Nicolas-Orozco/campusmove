export interface ApiErrorInfo {
  message: string;
  redirectToLogin?: boolean;
}

/**
 * Maps HTTP status + backend error code (or network failure) to Spanish UI copy.
 */
export function mapApiError(
  status?: number,
  code?: string,
  isNetworkError = false,
): ApiErrorInfo {
  if (isNetworkError || status === undefined) {
    return { message: 'No se pudo conectar con el servidor.' };
  }

  if (status === 401 && code === 'unauthenticated') {
    return {
      message: 'Tu sesión expiró. Inicia sesión para continuar.',
      redirectToLogin: true,
    };
  }

  if (status === 401 && code === 'integration_token_required') {
    return {
      message:
        'No hay conexión con el entorno de prueba. Avisa al equipo de backend.',
    };
  }

  if (status === 403 && code === 'forbidden_origin') {
    return { message: 'Abre la app en http://localhost:5173.' };
  }

  if (status === 429) {
    return {
      message: 'El asistente está saturado. Reintenta en un minuto.',
    };
  }

  if (status === 502 || status === 530) {
    return {
      message: 'El servidor no está disponible. Reintenta en unos minutos.',
    };
  }

  return {
    message: 'Ocurrió un error al comunicarse con el servidor.',
  };
}

export function extractErrorCode(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const record = payload as Record<string, unknown>;
  if (typeof record.code === 'string') return record.code;
  if (typeof record.error === 'string') return record.error;
  if (record.error && typeof record.error === 'object') {
    const nested = record.error as Record<string, unknown>;
    if (typeof nested.code === 'string') return nested.code;
  }
  return undefined;
}
