import {
  Body,
  Controller,
  Delete,
  Get,
  Optional,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import {
  ConversationDetail,
  ConversationSummary,
  TenantContext,
  TicketStatus,
} from '@knowledge/shared';
import { ClerkAuthGuard } from '../auth/guards/clerk-auth.guard';
import { CurrentTenant } from '../auth/decorators/tenant-context.decorator';
import { RagAgentService } from './rag-agent.service';
import { AgentToolsService } from './tools/agent-tools.service';
import { ConversationsService } from './conversations.service';
import {
  ConfirmedActionResult,
  HitlActionService,
} from './services/hitl-action.service';
import { ChatCompletionDto } from './dto/chat-completion.dto';
import { CreateTicketDto } from './dto/create-ticket.dto';

@Controller('api/chat')
@UseGuards(ClerkAuthGuard)
export class ChatController {
  constructor(
    private readonly ragAgentService: RagAgentService,
    private readonly agentToolsService: AgentToolsService,
    private readonly conversationsService: ConversationsService,
    @Optional() private readonly hitlActionService?: HitlActionService,
  ) {}

  @Get('conversations')
  async listConversations(
    @CurrentTenant() tenant: TenantContext,
  ): Promise<ConversationSummary[]> {
    return this.conversationsService.listConversations(tenant);
  }

  @Get('conversations/:id')
  async getConversation(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
  ): Promise<ConversationDetail> {
    return this.conversationsService.getConversation(tenant, id);
  }

  @Delete('conversations/:id')
  async deleteConversation(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
  ): Promise<{ success: boolean }> {
    return this.conversationsService.deleteConversation(tenant, id);
  }

  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('stream')
  async streamChat(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: ChatCompletionDto,
    @Res() res: Response,
  ): Promise<void> {
    await this.ragAgentService.streamChat(tenant, dto, res);
  }

  @Post('tools/ticket')
  async createTicket(
    @CurrentTenant() tenant: TenantContext,
    @Body() params: CreateTicketDto,
  ): Promise<{ ticketId: string; status: TicketStatus; message: string }> {
    return this.agentToolsService.createInternalTicket(tenant, params);
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('actions/:actionId/confirm')
  async confirmPendingAction(
    @CurrentTenant() tenant: TenantContext,
    @Param('actionId') actionId: string,
  ): Promise<ConfirmedActionResult> {
    if (!this.hitlActionService) {
      throw new Error('HITL Action service is unavailable.');
    }
    return this.hitlActionService.confirmAndConsume(tenant, actionId);
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('actions/:actionId/cancel')
  async cancelPendingAction(
    @CurrentTenant() tenant: TenantContext,
    @Param('actionId') actionId: string,
  ): Promise<{ cancelled: boolean; actionId: string }> {
    if (!this.hitlActionService) {
      return { cancelled: false, actionId };
    }
    return this.hitlActionService.cancelPendingAction(tenant, actionId);
  }
}
