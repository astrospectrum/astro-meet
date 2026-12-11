import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RoomsController } from './rooms.controller';
import { RoomsRepo } from './rooms.repo';
import { RoomsService } from './rooms.service';
import { SignalingGateway } from './signaling.gateway';

@Module({
  imports: [AuthModule],
  controllers: [RoomsController],
  providers: [RoomsRepo, RoomsService, SignalingGateway],
  exports: [SignalingGateway],
})
export class RoomsModule {}
