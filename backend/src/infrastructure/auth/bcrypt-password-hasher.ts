import { Injectable } from '@nestjs/common';
import { compare } from 'bcryptjs';
import { PasswordHasher } from '../../application/ports/auth.ports';

@Injectable()
export class BcryptPasswordHasher implements PasswordHasher {
  compare(plainText: string, passwordHash: string): Promise<boolean> {
    return compare(plainText, passwordHash);
  }
}
