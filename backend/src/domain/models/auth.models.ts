export interface AuthUser {
  id: string;
  email: string;
  passwordHash: string;
  displayName: string;
  jobTitle: string;
  preferredLocale: 'es' | 'en';
}

export type PublicUser = Omit<AuthUser, 'passwordHash'>;

export interface TokenPair {
  accessToken: string;
  accessExpiresIn: number;
  refreshToken: string;
  refreshExpiresAt: Date;
  refreshTokenId: string;
  familyId: string;
}

export interface RefreshClaims {
  sub: string;
  jti: string;
  familyId: string;
  type: 'refresh';
}

export interface RotationResult {
  status: 'rotated' | 'invalid' | 'expired' | 'inactive' | 'reuse_detected';
  user: PublicUser | null;
  familyId: string | null;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: PublicUser;
}
