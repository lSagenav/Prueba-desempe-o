import { randomUUID } from 'node:crypto';
import { InvalidCredentialsError, InvalidInputError } from '../../domain/errors/application.error';
import { AuthResponse, PublicUser } from '../../domain/models/auth.models';
import { AuthRepository, PasswordHasher, TokenService } from '../ports/auth.ports';

export interface AuthenticationResult {
  response: AuthResponse;
  refreshToken: string;
  refreshExpiresAt: Date;
}

export class LoginUseCase {
  constructor(
    private readonly repository: AuthRepository,
    private readonly passwords: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async execute(email: string, password: string): Promise<AuthenticationResult> {
    const user = await this.repository.findByEmail(email.trim().toLowerCase());
    if (!user || !(await this.passwords.compare(password, user.passwordHash))) {
      throw new InvalidCredentialsError();
    }

    const publicUser = withoutPassword(user);
    const pair = await this.tokens.issue(publicUser, randomUUID());
    await this.repository.storeRefreshToken(user.id, pair);
    return toResult(publicUser, pair);
  }
}

export class RefreshSessionUseCase {
  constructor(
    private readonly repository: AuthRepository,
    private readonly tokens: TokenService,
  ) {}

  async execute(refreshToken: string | undefined): Promise<AuthenticationResult> {
    if (!refreshToken) throw new InvalidCredentialsError('Refresh token is required');

    let claims;
    try {
      claims = await this.tokens.verifyRefresh(refreshToken);
    } catch {
      throw new InvalidCredentialsError('Refresh token is invalid or expired');
    }

    const placeholderUser: PublicUser = {
      id: claims.sub,
      email: '',
      displayName: '',
      jobTitle: '',
      preferredLocale: 'es',
    };
    const pair = await this.tokens.issue(placeholderUser, claims.familyId);
    const rotation = await this.repository.rotateRefreshToken(
      this.tokens.hashRefresh(refreshToken),
      pair,
    );

    if (rotation.status !== 'rotated' || !rotation.user || !rotation.familyId) {
      throw new InvalidCredentialsError(
        rotation.status === 'reuse_detected'
          ? 'Refresh token reuse detected; session family revoked'
          : 'Refresh token is invalid or expired',
      );
    }

    if (rotation.user.id !== claims.sub || rotation.familyId !== claims.familyId) {
      throw new InvalidCredentialsError('Refresh token claims do not match session');
    }

    // Regenerate only the access portion with authoritative profile claims. The
    // refresh token already persisted above keeps its original subject, jti and family.
    const authoritative = await this.tokens.issue(rotation.user, rotation.familyId);
    return toResult(rotation.user, {
      ...pair,
      accessToken: authoritative.accessToken,
      accessExpiresIn: authoritative.accessExpiresIn,
    });
  }
}

export class LogoutUseCase {
  constructor(
    private readonly repository: AuthRepository,
    private readonly tokens: TokenService,
  ) {}

  async execute(actorId: string, refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    try {
      const claims = await this.tokens.verifyRefresh(refreshToken);
      if (claims.sub !== actorId) throw new InvalidInputError('Session does not belong to actor');
      await this.repository.revokeRefreshFamily(this.tokens.hashRefresh(refreshToken), actorId);
    } catch (error) {
      if (error instanceof InvalidInputError) throw error;
      // Logout remains idempotent when the cookie is already invalid or expired.
    }
  }
}

export class UpdateProfileUseCase {
  constructor(private readonly repository: AuthRepository) {}

  execute(
    actorId: string,
    displayName: string,
    jobTitle: string,
    preferredLocale: 'es' | 'en',
  ): Promise<PublicUser> {
    if (!displayName.trim() || !jobTitle.trim()) {
      throw new InvalidInputError('Display name and job title are required');
    }
    return this.repository.updateProfile(
      actorId,
      displayName.trim(),
      jobTitle.trim(),
      preferredLocale,
    );
  }
}

function withoutPassword(user: import('../../domain/models/auth.models').AuthUser): PublicUser {
  const { passwordHash: _passwordHash, ...publicUser } = user;
  return publicUser;
}

function toResult(user: PublicUser, pair: import('../../domain/models/auth.models').TokenPair): AuthenticationResult {
  return {
    response: {
      accessToken: pair.accessToken,
      tokenType: 'Bearer',
      expiresIn: pair.accessExpiresIn,
      user,
    },
    refreshToken: pair.refreshToken,
    refreshExpiresAt: pair.refreshExpiresAt,
  };
}
