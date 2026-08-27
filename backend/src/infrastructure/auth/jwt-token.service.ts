import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomUUID } from 'node:crypto';
import { TokenService } from '../../application/ports/auth.ports';
import { PublicUser, RefreshClaims, TokenPair } from '../../domain/models/auth.models';

@Injectable()
export class JwtTokenService implements TokenService {
  private readonly accessSecret = requiredSecret('JWT_SECRET');
  private readonly refreshSecret = requiredSecret('JWT_REFRESH_SECRET');
  private readonly issuer = process.env.JWT_ISSUER ?? 'riwi-messaging';
  private readonly audience = process.env.JWT_AUDIENCE ?? 'riwi-messaging-web';
  private readonly accessTtl = positiveInteger('JWT_ACCESS_TTL_SECONDS', 900);
  private readonly refreshTtlDays = positiveInteger('JWT_REFRESH_TTL_DAYS', 7);

  constructor(private readonly jwt: JwtService) {
    if (this.accessSecret === this.refreshSecret) {
      throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be different');
    }
  }

  async issue(user: PublicUser, familyId = randomUUID()): Promise<TokenPair> {
    const refreshTokenId = randomUUID();
    const refreshExpiresAt = new Date(Date.now() + this.refreshTtlDays * 86_400_000);
    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(
        {
          email: user.email,
          name: user.displayName,
          jobTitle: user.jobTitle,
          locale: user.preferredLocale,
          type: 'access',
        },
        {
          secret: this.accessSecret,
          subject: user.id,
          issuer: this.issuer,
          audience: this.audience,
          expiresIn: this.accessTtl,
          jwtid: randomUUID(),
        },
      ),
      this.jwt.signAsync(
        { familyId, type: 'refresh' },
        {
          secret: this.refreshSecret,
          subject: user.id,
          issuer: this.issuer,
          audience: this.audience,
          expiresIn: this.refreshTtlDays * 86_400,
          jwtid: refreshTokenId,
        },
      ),
    ]);

    return {
      accessToken,
      accessExpiresIn: this.accessTtl,
      refreshToken,
      refreshExpiresAt,
      refreshTokenId,
      familyId,
    };
  }

  verifyRefresh(token: string): Promise<RefreshClaims> {
    return this.jwt.verifyAsync<RefreshClaims>(token, {
      secret: this.refreshSecret,
      issuer: this.issuer,
      audience: this.audience,
    }).then((claims) => {
      if (claims.type !== 'refresh' || !claims.sub || !claims.jti || !claims.familyId) {
        throw new Error('Invalid refresh claims');
      }
      return claims;
    });
  }

  verifyAccess(token: string) {
    return this.jwt.verifyAsync<{
      sub: string;
      email: string;
      name: string;
      jobTitle: string;
      locale: 'es' | 'en';
      type: 'access';
      exp?: number;
    }>(token, {
      secret: this.accessSecret,
      issuer: this.issuer,
      audience: this.audience,
    }).then((claims) => {
      if (claims.type !== 'access' || !claims.sub) throw new Error('Invalid access claims');
      return claims;
    });
  }

  hashRefresh(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }
}

function requiredSecret(name: 'JWT_SECRET' | 'JWT_REFRESH_SECRET'): string {
  const value = process.env[name];
  if (!value || value.length < 32) throw new Error(`${name} must contain at least 32 characters`);
  return value;
}

function positiveInteger(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} must be a positive integer`);
  return value;
}
