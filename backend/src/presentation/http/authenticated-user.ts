import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthenticationRequiredError } from '../../domain/errors/application.error';

export interface AuthenticatedRequestUser {
  id: string;
  email?: string;
  displayName?: string;
  jobTitle?: string;
  preferredLocale?: 'es' | 'en';
}

export const ActorId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedRequestUser }>();
    if (!request.user?.id) throw new AuthenticationRequiredError();
    return request.user.id;
  },
);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedRequestUser => {
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedRequestUser }>();
    if (!request.user?.id) throw new AuthenticationRequiredError();
    return request.user;
  },
);
