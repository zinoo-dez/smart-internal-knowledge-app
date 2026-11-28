import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  RawBodyRequest,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { SlackEventPayload } from '@knowledge/shared';
import { SlackBotService } from './slack-bot.service';

@Controller('api/connectors/slack')
export class SlackEventsController {
  constructor(private readonly slackBotService: SlackBotService) {}

  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Post('events')
  @HttpCode(HttpStatus.OK)
  async handleSlackEvents(
    @Body() payload: SlackEventPayload,
    @Headers('x-slack-signature') signature?: string,
    @Headers('x-slack-request-timestamp') timestamp?: string,
    @Req() req?: RawBodyRequest<Request>,
  ) {
    if (!payload || typeof payload !== 'object' || typeof payload.type !== 'string') {
      throw new BadRequestException('Invalid Slack event payload');
    }
    const rawBody = req?.rawBody
      ? req.rawBody.toString('utf8')
      : JSON.stringify(payload);
    return this.slackBotService.handleSlackEvent(payload, rawBody, signature, timestamp);
  }
}
