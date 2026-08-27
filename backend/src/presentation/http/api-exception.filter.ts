import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { DatabaseError } from 'pg';
import { ApplicationError } from '../../domain/errors/application.error';

interface ErrorDetails {
  status: number;
  code: string;
  message: string;
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const details = this.toDetails(exception);

    if (details.status >= 500) {
      this.logger.error({
        correlationId: request.correlationId,
        path: request.originalUrl,
        exception,
      });
    }

    response.status(details.status).json({
      error: {
        code: details.code,
        message: details.message,
        correlationId: request.correlationId,
        timestamp: new Date().toISOString(),
        path: request.originalUrl,
      },
    });
  }

  private toDetails(exception: unknown): ErrorDetails {
    if (exception instanceof ApplicationError) {
      return { status: exception.httpStatus, code: exception.code, message: exception.message };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const rawMessage = typeof body === 'object' && body && 'message' in body
        ? (body as { message: string | string[] }).message
        : exception.message;
      return {
        status,
        code: status === 400 ? 'VALIDATION_ERROR' : `HTTP_${status}`,
        message: Array.isArray(rawMessage) ? rawMessage.join('; ') : rawMessage,
      };
    }

    if (exception instanceof DatabaseError) return this.databaseError(exception);

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    };
  }

  private databaseError(error: DatabaseError): ErrorDetails {
    const mapped: Record<string, ErrorDetails> = {
      '22023': { status: 400, code: 'INVALID_INPUT', message: error.message },
      '22P02': { status: 400, code: 'INVALID_FORMAT', message: 'Invalid value format' },
      '23505': { status: 409, code: 'CONFLICT', message: 'The resource already exists' },
      '28000': { status: 401, code: 'AUTHENTICATION_REQUIRED', message: 'Authentication is required' },
      '42501': { status: 403, code: 'FORBIDDEN', message: 'You cannot perform this operation' },
      'P0002': { status: 404, code: 'NOT_FOUND', message: error.message },
      '55000': { status: 409, code: 'INVALID_STATE', message: error.message },
    };
    return mapped[error.code ?? ''] ?? {
      status: 500,
      code: 'DATABASE_ERROR',
      message: 'The database operation failed',
    };
  }
}
