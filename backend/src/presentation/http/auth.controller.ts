import { Body, Controller, HttpCode, Patch, Post, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { Request, Response } from 'express';
import { LoginUseCase, LogoutUseCase, RefreshSessionUseCase, UpdateProfileUseCase } from '../../application/use-cases/auth.use-cases';
import { ActorId } from './authenticated-user';
import { Public } from './public.decorator';

const REFRESH_COOKIE = 'rw_refresh_token';

class LoginDto {
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(200)
  password!: string;
}

class UpdateProfileDto {
  @IsString()
  @MaxLength(120)
  displayName!: string;

  @IsString()
  @MaxLength(120)
  jobTitle!: string;

  @IsIn(['es', 'en'])
  preferredLocale!: 'es' | 'en';
}

@ApiTags('authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly refreshUseCase: RefreshSessionUseCase,
    private readonly logoutUseCase: LogoutUseCase,
    private readonly updateProfileUseCase: UpdateProfileUseCase,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Authenticate and start a refresh-token family' })
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.loginUseCase.execute(body.email, body.password);
    setRefreshCookie(response, result.refreshToken, result.refreshExpiresAt);
    return result.response;
  }

  @Patch('profile')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update the authenticated user profile' })
  updateProfile(@ActorId() actorId: string, @Body() body: UpdateProfileDto) {
    return this.updateProfileUseCase.execute(
      actorId,
      body.displayName,
      body.jobTitle,
      body.preferredLocale,
    );
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rotate refresh token and issue a new access token' })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.refreshUseCase.execute(request.cookies?.[REFRESH_COOKIE]);
    setRefreshCookie(response, result.refreshToken, result.refreshExpiresAt);
    return result.response;
  }

  @Post('logout')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke the current refresh-token family' })
  async logout(
    @ActorId() actorId: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.logoutUseCase.execute(actorId, request.cookies?.[REFRESH_COOKIE]);
    response.clearCookie(REFRESH_COOKIE, cookieOptions());
  }
}

function setRefreshCookie(response: Response, token: string, expires: Date): void {
  response.cookie(REFRESH_COOKIE, token, { ...cookieOptions(), expires });
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/api/auth',
  };
}
