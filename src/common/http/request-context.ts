// Adds the per-request trace id to Express's Request type.
declare module 'express-serve-static-core' {
  interface Request {
    /** Set first by traceIdMiddleware; equals the X-Request-Id response header. */
    traceId?: string;
  }
}

export {};
