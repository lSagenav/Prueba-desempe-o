import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  DeleteMessageUseCase,
  EditMessageUseCase,
  GetAiUsageUseCase,
  GetConversationsUseCase,
  GetHistoryUseCase,
  SearchMessagesUseCase,
  SearchUsersUseCase,
  OpenDirectConversationUseCase,
  SendMessageUseCase,
} from '../../application/use-cases/messaging.use-cases';
import { ActorId } from './authenticated-user';
import { ChannelParamsDto, DirectConversationDto, HistoryQueryDto, MessageContentDto, MessageParamsDto, SearchQueryDto } from './dtos';

@ApiTags('messaging')
@ApiBearerAuth()
@Controller()
export class MessagingController {
  constructor(
    private readonly conversations: GetConversationsUseCase,
    private readonly history: GetHistoryUseCase,
    private readonly search: SearchMessagesUseCase,
    private readonly users: SearchUsersUseCase,
    private readonly openDirect: OpenDirectConversationUseCase,
    private readonly usage: GetAiUsageUseCase,
    private readonly send: SendMessageUseCase,
    private readonly edit: EditMessageUseCase,
    private readonly remove: DeleteMessageUseCase,
  ) {}

  @Get('conversations')
  @ApiOperation({ summary: 'List authenticated user conversations' })
  getConversations(@ActorId() actorId: string) {
    return this.conversations.execute(actorId);
  }

  @Get('users/search')
  @ApiOperation({ summary: 'Search active users to start a direct conversation' })
  searchUsers(@ActorId() actorId: string, @Query() query: SearchQueryDto) {
    return this.users.execute(actorId, query.q, query.limit);
  }

  @Post('conversations/direct')
  @ApiOperation({ summary: 'Create or open a direct conversation' })
  openDirectConversation(@ActorId() actorId: string, @Body() body: DirectConversationDto) {
    return this.openDirect.execute(actorId, body.targetUserId);
  }

  @Get('channels/:channelId/messages')
  @ApiOperation({ summary: 'Get channel history using a keyset cursor' })
  getHistory(
    @ActorId() actorId: string,
    @Param() params: ChannelParamsDto,
    @Query() query: HistoryQueryDto,
  ) {
    return this.history.execute(actorId, params.channelId, query.limit, query.before ?? null);
  }

  @Get('messages/search')
  @ApiOperation({ summary: 'Search authorized messages with highlighted terms' })
  searchMessages(@ActorId() actorId: string, @Query() query: SearchQueryDto) {
    return this.search.execute(actorId, query.q, query.limit);
  }

  @Get('ai/usage')
  @ApiOperation({ summary: 'Get authenticated user accumulated AI usage' })
  getUsage(@ActorId() actorId: string) {
    return this.usage.execute(actorId);
  }

  @Post('channels/:channelId/messages')
  @ApiResponse({ status: 201, description: 'Message created atomically' })
  sendMessage(
    @ActorId() actorId: string,
    @Param() params: ChannelParamsDto,
    @Body() body: MessageContentDto,
  ) {
    return this.send.execute(actorId, params.channelId, body.content);
  }

  @Patch('messages/:messageId')
  editMessage(
    @ActorId() actorId: string,
    @Param() params: MessageParamsDto,
    @Body() body: MessageContentDto,
  ) {
    return this.edit.execute(actorId, params.messageId, body.content);
  }

  @Delete('messages/:messageId')
  @HttpCode(204)
  async deleteMessage(
    @ActorId() actorId: string,
    @Param() params: MessageParamsDto,
  ): Promise<void> {
    await this.remove.execute(actorId, params.messageId);
  }
}
