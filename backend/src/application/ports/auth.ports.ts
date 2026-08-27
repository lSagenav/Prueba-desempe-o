import { AuthUser, PublicUser, RefreshClaims, RotationResult, TokenPair } from '../../domain/models/auth.models';

export const AUTH_REPOSITORY = Symbol('AUTH_REPOSITORY');
export const PASSWORD_HASHER = Symbol('PASSWORD_HASHER');
export const TOKEN_SERVICE = Symbol('TOKEN_SERVICE');

export interface AuthRepository {
  findByEmail(email: string): Promise<AuthUser | null>;
  updateProfile(userId: string, displayName: string, jobTitle: string, preferredLocale: 'es' | 'en'): Promise<PublicUser>;
  storeRefreshToken(userId: string, pair: TokenPair): Promise<void>;
  rotateRefreshToken(presentedHash: string, pair: TokenPair): Promise<RotationResult>;
  revokeRefreshFamily(presentedHash: string, expectedUserId: string): Promise<boolean>;
}

export interface PasswordHasher {
  compare(plainText: string, passwordHash: string): Promise<boolean>;
}

export interface TokenService {
  issue(user: Omit<AuthUser, 'passwordHash'>, familyId?: string): Promise<TokenPair>;
  verifyRefresh(token: string): Promise<RefreshClaims>;
  hashRefresh(token: string): string;
  verifyAccess(token: string): Promise<{ sub: string; email: string; name: string; jobTitle: string; locale: 'es' | 'en'; type: 'access'; exp?: number }>;
}
