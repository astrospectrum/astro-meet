import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import {
  AuthGuard,
  type AuthenticatedRequest,
  OptionalAuthGuard,
} from '../auth/auth.guard';
import { BroadcastListItem } from './rooms.repo';
import { JoinRoomResult, RoomsService } from './rooms.service';

interface CreateBroadcastBody {
  title?: unknown;
}

@Controller('rooms')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Post('call')
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  createCall(@Req() req: AuthenticatedRequest): Promise<JoinRoomResult> {
    return this.roomsService.createCall(req.user!);
  }

  @Post('broadcast')
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  createBroadcast(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateBroadcastBody,
  ): Promise<JoinRoomResult> {
    return this.roomsService.createBroadcast(req.user!, body?.title);
  }

  @Get('broadcasts')
  listBroadcasts(
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ): Promise<{ broadcasts: BroadcastListItem[] }> {
    return this.roomsService.listBroadcasts(limit, offset);
  }

  @Post('webhook')
  @SkipThrottle()
  @HttpCode(200)
  webhook(
    @Req() req: AuthenticatedRequest,
    @Headers('authorization') authHeader?: string,
  ): Promise<{ ok: boolean }> {
    return this.roomsService.handleWebhook(req.rawBody, authHeader);
  }

  @Post(':code/join')
  @HttpCode(200)
  @UseGuards(OptionalAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  joinRoom(
    @Param('code') code: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<JoinRoomResult> {
    return this.roomsService.joinRoom(code, req.user);
  }

  @Post(':code/end')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  endRoom(
    @Param('code') code: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<{ ok: boolean }> {
    return this.roomsService.endRoom(code, req.user!);
  }
}
