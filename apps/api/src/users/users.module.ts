import { Module } from '@nestjs/common';
import { UnsubscribeController } from './unsubscribe.controller.js';
import { UsersController } from './users.controller.js';

@Module({
  controllers: [UsersController, UnsubscribeController],
})
export class UsersModule {}
