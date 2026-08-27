import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { AskCopilotUseCase } from '../../application/use-cases/ask-copilot.use-case';
import { CurrentUser } from './authenticated-user';
class AskCopilotDto { @IsString() @IsNotEmpty() @MaxLength(1000) question!: string }
@ApiTags('copilot') @ApiBearerAuth() @Controller('ai')
export class CopilotController {
  constructor(private readonly askCopilot: AskCopilotUseCase) {}
  @Post('ask') @ApiOperation({ summary: 'Ask the permission-aware RAG copilot' })
  ask(@CurrentUser() user: { id: string; displayName?: string; jobTitle?: string }, @Body() body: AskCopilotDto) {
    return this.askCopilot.execute(user.id, body.question, {
      displayName: user.displayName ?? 'Authenticated user',
      jobTitle: user.jobTitle ?? 'Unknown',
    });
  }
}
