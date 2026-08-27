import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { AuthRepository } from '../../application/ports/auth.ports';
import { AuthUser, PublicUser, RotationResult, TokenPair } from '../../domain/models/auth.models';
import { PostgresService } from './postgres.service';

type DbRow = Record<string, unknown>;

@Injectable()
export class PostgresAuthRepository implements AuthRepository {
  constructor(private readonly database: PostgresService) {}

  async updateProfile(
    userId: string,
    displayName: string,
    jobTitle: string,
    preferredLocale: 'es' | 'en',
  ): Promise<PublicUser> {
    return this.database.withActor(userId, async (client) => {
      await client.query(
        'call rw_manage_user($1::text, $2::uuid, $3::text, $4::text, $5::text)',
        ['edit', userId, displayName, jobTitle, preferredLocale],
      );
      const { rows } = await client.query<DbRow>(
        'select * from rw_get_user_profile()',
      );
      const row = PostgresService.first(rows, 'updated profile');
      return {
        id: String(row.rw_user_id),
        email: String(row.rw_email),
        displayName: String(row.rw_display_name),
        jobTitle: String(row.rw_job_title),
        preferredLocale: row.rw_preferred_locale as 'es' | 'en',
      };
    });
  }

  async findByEmail(email: string): Promise<AuthUser | null> {
    return this.database.transaction(async (client) => {
      const { rows } = await client.query<DbRow>(
        'select * from rw_find_user_for_auth($1::text)',
        [email],
      );
      return rows[0] ? mapAuthUser(rows[0]) : null;
    });
  }

  async storeRefreshToken(userId: string, pair: TokenPair): Promise<void> {
    await this.database.transaction(async (client) => {
      await client.query(
        'select rw_store_refresh_token($1::uuid, $2::uuid, $3::text, $4::uuid, $5::timestamptz)',
        [
          pair.refreshTokenId,
          userId,
          hash(pair.refreshToken),
          pair.familyId,
          pair.refreshExpiresAt,
        ],
      );
    });
  }

  async rotateRefreshToken(presentedHash: string, pair: TokenPair): Promise<RotationResult> {
    return this.database.transaction(async (client) => {
      const { rows } = await client.query<DbRow>(
        'select * from rw_rotate_refresh_token($1::text, $2::uuid, $3::text, $4::timestamptz)',
        [presentedHash, pair.refreshTokenId, hash(pair.refreshToken), pair.refreshExpiresAt],
      );
      const row = PostgresService.first(rows, 'refresh rotation');
      const status = String(row.rw_status) as RotationResult['status'];
      return {
        status,
        familyId: row.rw_token_family_id == null ? null : String(row.rw_token_family_id),
        user: row.rw_user_id == null ? null : {
          id: String(row.rw_user_id),
          email: String(row.rw_email),
          displayName: String(row.rw_display_name),
          jobTitle: String(row.rw_job_title),
          preferredLocale: row.rw_preferred_locale as 'es' | 'en',
        },
      };
    });
  }

  async revokeRefreshFamily(presentedHash: string, expectedUserId: string): Promise<boolean> {
    return this.database.transaction(async (client) => {
      const { rows } = await client.query<{ rw_revoked: boolean }>(
        'select rw_revoke_refresh_family($1::text, $2::uuid) as rw_revoked',
        [presentedHash, expectedUserId],
      );
      return Boolean(rows[0]?.rw_revoked);
    });
  }
}

function mapAuthUser(row: DbRow): AuthUser {
  return {
    id: String(row.rw_user_id),
    email: String(row.rw_email),
    passwordHash: String(row.rw_password_hash),
    displayName: String(row.rw_display_name),
    jobTitle: String(row.rw_job_title),
    preferredLocale: row.rw_preferred_locale as 'es' | 'en',
  };
}

function hash(token: string): string {
  // Kept local to avoid persisting or logging the raw refresh token.
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
