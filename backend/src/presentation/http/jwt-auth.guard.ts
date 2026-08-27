import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { InvalidCredentialsError } from '../../domain/errors/application.error';
import { JwtTokenService } from '../../infrastructure/auth/jwt-token.service';
import { AuthenticatedRequestUser } from './authenticated-user';
import { IS_PUBLIC_ROUTE } from './public.decorator';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: JwtTokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_ROUTE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedRequestUser }>();
    const authorization = request.header('authorization');
    const [scheme, token, extra] = authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token || extra) throw new InvalidCredentialsError('Access token is required');

    try {
      const claims = await this.tokens.verifyAccess(token);
      request.user = {
        id: claims.sub,
        email: claims.email,
        displayName: claims.name,
        jobTitle: claims.jobTitle,
        preferredLocale: claims.locale,
      };
      return true;
    } catch {
      throw new InvalidCredentialsError('Access token is invalid or expired');
    }
  }
}
