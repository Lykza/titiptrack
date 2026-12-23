import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, ValidationError } from './errors';

export function parseWithSchema<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const flat = z.flattenError(result.error);
    const fieldErrors = flat.fieldErrors as Record<string, string[] | undefined>;
    const firstFieldError = Object.values(fieldErrors).flat().find(Boolean);
    const firstMessage =
      flat.formErrors[0] || firstFieldError || 'Data masukan tidak valid.';

    const normalizedFields: Record<string, string[]> = {};
    for (const [key, messages] of Object.entries(fieldErrors)) {
      if (messages && messages.length > 0) {
        normalizedFields[key] = messages;
      }
    }
    throw new ValidationError(firstMessage, normalizedFields);
  }
  return result.data;
}

export function jsonError(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          fieldErrors: error.fieldErrors,
        },
      },
      { status: error.statusCode }
    );
  }

  console.error('[TitipTrack API Error]', error instanceof Error ? error.message : 'Unknown error');
  return NextResponse.json(
    {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Terjadi kesalahan pada server. Silakan coba lagi.',
      },
    },
    { status: 500 }
  );
}
