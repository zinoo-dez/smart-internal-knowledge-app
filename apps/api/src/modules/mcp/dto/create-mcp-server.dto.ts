import { IsEnum, IsNotEmpty, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { CreateMcpServerRequest, McpTransport } from '@knowledge/shared';

export class CreateMcpServerDto implements CreateMcpServerRequest {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsEnum(McpTransport)
  transport!: McpTransport;

  @IsString()
  @IsOptional()
  @MaxLength(2048)
  endpointUrl?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  command?: string;

  @IsObject()
  @IsOptional()
  headers?: Record<string, string>;

  @IsObject()
  @IsOptional()
  envSecrets?: Record<string, string>;
}
