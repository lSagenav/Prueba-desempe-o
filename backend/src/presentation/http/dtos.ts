import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class ChannelParamsDto {
  @IsUUID()
  channelId!: string;
}

export class MessageParamsDto {
  @IsUUID()
  messageId!: string;
}

export class HistoryQueryDto {
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 30;

  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  before?: number;
}

export class SearchQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q = '';

  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}

export class MessageContentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(10_000)
  content!: string;
}

export class DirectConversationDto {
  @IsUUID()
  targetUserId!: string;
}
