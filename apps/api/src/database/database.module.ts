import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

// The schema is managed by migrations/*.sql (npm run migrate), so synchronize stays off.
@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      autoLoadEntities: true,
      synchronize: false,
    }),
  ],
})
export class DatabaseModule {}
