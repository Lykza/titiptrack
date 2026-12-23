export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(
    message: string,
    statusCode: number,
    code: string,
    fieldErrors?: Record<string, string[]>
  ) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, fieldErrors?: Record<string, string[]>) {
    super(message, 400, 'VALIDATION_ERROR', fieldErrors);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Anda tidak memiliki izin untuk melakukan tindakan ini.') {
    super(message, 403, 'FORBIDDEN');
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Data yang diminta tidak ditemukan.') {
    super(message, 404, 'NOT_FOUND');
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409, 'CONFLICT');
  }
}

export class TooManyRequestsError extends AppError {
  constructor(
    message = 'Terlalu banyak percobaan gagal. Silakan tunggu beberapa menit sebelum mencoba lagi.'
  ) {
    super(message, 429, 'TOO_MANY_REQUESTS');
  }
}
