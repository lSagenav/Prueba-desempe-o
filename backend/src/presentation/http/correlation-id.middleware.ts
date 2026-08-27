import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';

const SAFE_CORRELATION_ID = /^[a-zA-Z0-9._-]{8,128}$/;

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(request: Request, response: Response, next: NextFunction): void {
    const supplied = request.header('x-correlation-id');
    const correlationId = supplied && SAFE_CORRELATION_ID.test(supplied)
      ? supplied
      : randomUUID();

    request.correlationId = correlationId;
    response.setHeader('x-correlation-id', correlationId);
    next();
  }
}

declare global {
  namespace Express {
    interface Request {
      correlationId: string;
    }
  }
}
