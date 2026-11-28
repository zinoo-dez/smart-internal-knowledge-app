import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AIModelProvider, ChatCompletionRequest, ChatMessage } from '@knowledge/shared';

export class ChatMessageDto implements ChatMessage {
  @IsString()
  @IsNotEmpty()
  @IsIn(['user', 'assistant', 'system'])
  role!: 'user' | 'assistant' | 'system';

  @IsString()
  @IsNotEmpty()
  @MaxLength(16000)
  content!: string;
}

export class ChatCompletionDto implements ChatCompletionRequest {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ChatMessageDto)
  messages!: ChatMessageDto[];

  @IsOptional()
  @IsEnum(AIModelProvider)
  modelProvider?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  modelName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  conversationId?: string;

  @IsOptional()
  @IsIn(['chat', 'tools', 'research'])
  mode?: 'chat' | 'tools' | 'research';

  @IsOptional()
  @IsIn(['normal', 'deep'])
  thinkingLevel?: 'normal' | 'deep';
}
