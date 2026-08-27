import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PostgresService } from '../infrastructure/database/postgres.service';
import { Public } from '../presentation/http/public.decorator';

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly database: PostgresService) {}

  @Get()
  @ApiOperation({ summary: 'Process liveness' })
  getHealth() {
    return {
      status: 'ok',
      service: 'riwi-messaging-backend',
    };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Database readiness' })
  async getReadiness() {
    try {
      await this.database.ping();
      return { status: 'ready', database: 'connected' };
    } catch {
      throw new ServiceUnavailableException('Database unavailable');
    }
  }
}
