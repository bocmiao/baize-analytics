export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message?: string) {
    super(message ?? code);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export const badRequest = (message: string, code = 'BAD_REQUEST') =>
  new AppError(400, code, message);
export const unauthorized = (message = '请先登录', code = 'UNAUTHORIZED') =>
  new AppError(401, code, message);
export const forbidden = (message = '权限不足', code = 'FORBIDDEN') =>
  new AppError(403, code, message);
export const notFound = (message = '资源不存在', code = 'NOT_FOUND') =>
  new AppError(404, code, message);
export const conflict = (message: string, code = 'CONFLICT') =>
  new AppError(409, code, message);
export const tooManyRequests = (message = '请求过于频繁，请稍后重试', code = 'RATE_LIMITED') =>
  new AppError(429, code, message);
