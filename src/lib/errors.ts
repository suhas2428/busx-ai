export class AppError extends Error {
  constructor(public code: string, message: string, public status = 400, public details?: unknown) {
    super(message);
  }
}
export const notFound = (what: string) => new AppError("NOT_FOUND", `${what} was not found.`, 404);
export const unavailable = (service: string) =>
  new AppError("SERVICE_NOT_CONFIGURED", `${service} is not set up on this server. Add its credentials, or set DEMO_MODE=true to use sample data.`, 503);
