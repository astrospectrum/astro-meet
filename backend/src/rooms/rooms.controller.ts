import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  AuthGuard,
  type AuthenticatedRequest,
  OptionalAuthGuard,
} from '../auth/auth.guard';
import { BroadcastListItem } from './rooms.repo';
import { JoinRoomResult, RoomsService } from './rooms.service';
import { SignalingGateway } from './signaling.gateway';

interface CreateBroadcastBody {
  title?: unknown;
}

@Controller('rooms')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService, private readonly gateway: SignalingGateway) {}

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

  @Get(':code/live')
  async live(@Param('code') code: string) {
    return { live: await this.roomsService.isLive(code) };
  }

  @Post(':code/presence')
  @HttpCode(200)
  @Throttle({default: {limit: 600, ttl: 60000}})
  presence(@Param('code') code: string, @Body() body: Parameters<RoomsService['signedPresence']>[1]) {
    return this.roomsService.signedPresence(code, body);
  }

  @Post(':code/join')
  @HttpCode(200)
  @UseGuards(OptionalAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  joinRoom(
    @Param('code') code: string,
    @Req() req: AuthenticatedRequest,
    @Body('callHostKey') callHostKey?: unknown,
  ): Promise<JoinRoomResult> {
    return this.roomsService.joinRoom(code, req.user, callHostKey);
  }

  @Post(':code/end')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async endRoom(
    @Param('code') code: string,
    @Req() req: AuthenticatedRequest,
    @Body('callHostKey') callHostKey?: unknown,
  ): Promise<{ ok: boolean }> {
    const result = await this.roomsService.endRoom(code, req.user!, callHostKey);
    this.gateway.end(code.trim().toLowerCase());
    return result;
  }
}
