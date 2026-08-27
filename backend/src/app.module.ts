import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { JwtModule } from '@nestjs/jwt';
import { AUTH_REPOSITORY, PASSWORD_HASHER, TOKEN_SERVICE } from './application/ports/auth.ports';
import { MESSAGING_REPOSITORY } from './application/ports/messaging.repository';
import { AI_PROVIDER } from './application/ports/ai-provider';
import { COPILOT_REPOSITORY } from './application/ports/copilot.repository';
import { AskCopilotUseCase } from './application/use-cases/ask-copilot.use-case';
import { MESSAGE_EVENT_PUBLISHER } from './application/ports/message-event.publisher';
import { CONVERSATION_EVENT_PUBLISHER } from './application/ports/conversation-event.publisher';
import { LoginUseCase, LogoutUseCase, RefreshSessionUseCase, UpdateProfileUseCase } from './application/use-cases/auth.use-cases';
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
} from './application/use-cases/messaging.use-cases';
import { HealthController } from './health/health.controller';
import { BcryptPasswordHasher } from './infrastructure/auth/bcrypt-password-hasher';
import { JwtTokenService } from './infrastructure/auth/jwt-token.service';
import { PostgresAuthRepository } from './infrastructure/database/postgres-auth.repository';
import { PostgresMessagingRepository } from './infrastructure/database/postgres-messaging.repository';
import { PostgresCopilotRepository } from './infrastructure/database/postgres-copilot.repository';
import { GeminiAiProvider } from './infrastructure/ai/gemini-ai.provider';
import { OpenAiProvider } from './infrastructure/ai/openai-ai.provider';
import { AiProvider } from './application/ports/ai-provider';
import { selectAiProvider } from './infrastructure/ai/ai-provider.factory';
import { PostgresService } from './infrastructure/database/postgres.service';
import { MessagingGateway } from './infrastructure/realtime/messaging.gateway';
import { NestMessageEventPublisher } from './infrastructure/realtime/nest-message-event.publisher';
import { NestConversationEventPublisher } from './infrastructure/realtime/nest-conversation-event.publisher';
import { CorrelationIdMiddleware } from './presentation/http/correlation-id.middleware';
import { AuthController } from './presentation/http/auth.controller';
import { JwtAuthGuard } from './presentation/http/jwt-auth.guard';
import { MessagingController } from './presentation/http/messaging.controller';
import { CopilotController } from './presentation/http/copilot.controller';

const readUseCases = [
  GetConversationsUseCase,
  GetHistoryUseCase,
  SearchMessagesUseCase,
  GetAiUsageUseCase,
  SearchUsersUseCase,
].map((useCase) => ({
  provide: useCase,
  inject: [MESSAGING_REPOSITORY],
  useFactory: (repository: PostgresMessagingRepository) => new useCase(repository),
}));

@Module({
  imports: [JwtModule.register({}), EventEmitterModule.forRoot()],
  controllers: [HealthController, AuthController, MessagingController, CopilotController],
  providers: [
    PostgresService,
    PostgresAuthRepository,
    BcryptPasswordHasher,
    JwtTokenService,
    MessagingGateway,
    NestMessageEventPublisher,
    NestConversationEventPublisher,
    PostgresMessagingRepository,
    PostgresCopilotRepository,
    GeminiAiProvider,
    OpenAiProvider,
    { provide: AUTH_REPOSITORY, useExisting: PostgresAuthRepository },
    { provide: PASSWORD_HASHER, useExisting: BcryptPasswordHasher },
    { provide: TOKEN_SERVICE, useExisting: JwtTokenService },
    { provide: MESSAGE_EVENT_PUBLISHER, useExisting: NestMessageEventPublisher },
    { provide: CONVERSATION_EVENT_PUBLISHER, useExisting: NestConversationEventPublisher },
    { provide: MESSAGING_REPOSITORY, useExisting: PostgresMessagingRepository },
    { provide: COPILOT_REPOSITORY, useExisting: PostgresCopilotRepository },
    {
      provide: AI_PROVIDER,
      inject: [GeminiAiProvider, OpenAiProvider],
      useFactory: (gemini: GeminiAiProvider, openai: OpenAiProvider): AiProvider =>
        selectAiProvider(process.env.AI_PROVIDER, gemini, openai),
    },
    { provide: AskCopilotUseCase, inject: [COPILOT_REPOSITORY, AI_PROVIDER], useFactory: (repository: PostgresCopilotRepository, provider: AiProvider) => new AskCopilotUseCase(repository, provider) },
    {
      provide: LoginUseCase,
      inject: [AUTH_REPOSITORY, PASSWORD_HASHER, TOKEN_SERVICE],
      useFactory: (repository: PostgresAuthRepository, passwords: BcryptPasswordHasher, tokens: JwtTokenService) =>
        new LoginUseCase(repository, passwords, tokens),
    },
    {
      provide: RefreshSessionUseCase,
      inject: [AUTH_REPOSITORY, TOKEN_SERVICE],
      useFactory: (repository: PostgresAuthRepository, tokens: JwtTokenService) =>
        new RefreshSessionUseCase(repository, tokens),
    },
    {
      provide: LogoutUseCase,
      inject: [AUTH_REPOSITORY, TOKEN_SERVICE],
      useFactory: (repository: PostgresAuthRepository, tokens: JwtTokenService) =>
        new LogoutUseCase(repository, tokens),
    },
    {
      provide: UpdateProfileUseCase,
      inject: [AUTH_REPOSITORY],
      useFactory: (repository: PostgresAuthRepository) => new UpdateProfileUseCase(repository),
    },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    ...readUseCases,
    ...[SendMessageUseCase, EditMessageUseCase, DeleteMessageUseCase].map((useCase) => ({
      provide: useCase,
      inject: [MESSAGING_REPOSITORY, MESSAGE_EVENT_PUBLISHER],
      useFactory: (
        repository: PostgresMessagingRepository,
        events: NestMessageEventPublisher,
      ) => new useCase(repository, events),
    })),
    {
      provide: OpenDirectConversationUseCase,
      inject: [MESSAGING_REPOSITORY, CONVERSATION_EVENT_PUBLISHER],
      useFactory: (repository: PostgresMessagingRepository, events: NestConversationEventPublisher) =>
        new OpenDirectConversationUseCase(repository, events),
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('{*path}');
  }
}
