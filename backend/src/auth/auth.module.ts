import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthGuard, OptionalAuthGuard } from './auth.guard';
import { AuthRepo } from './auth.repo';
import { AuthService } from './auth.service';

@Module({
  controllers: [AuthController],
  providers: [AuthRepo, AuthService, AuthGuard, OptionalAuthGuard],
  exports: [AuthService, AuthGuard, OptionalAuthGuard],
})
export class AuthModule {}
