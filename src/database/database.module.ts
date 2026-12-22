import { Global, Injectable, Module, OnApplicationShutdown } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { connectionOptions } from './connection-options.js';
import { User } from '../auth/user.entity.js';
import { SQL_EXECUTOR, TypeOrmSqlExecutor, UnavailableSqlExecutor } from './sql-executor.js';

@Injectable()
class DatabaseShutdown implements OnApplicationShutdown {
  constructor(private readonly dataSource: DataSource) {}

  async onApplicationShutdown(): Promise<void> {
    if (this.dataSource?.isInitialized) await this.dataSource.destroy();
  }
}

/**
 * Conexión PostgreSQL compartida. Sin DATABASE_URL el DataSource es null y los
 * repositorios responden 503, de modo que /ping y la interfaz siguen disponibles.
 */
@Global()
@Module({
  providers: [
    DatabaseShutdown,
    {
      provide: DataSource,
      useFactory: async () => {
        if (!process.env.DATABASE_URL) return null;
        return new DataSource({ ...connectionOptions(process.env.DATABASE_URL),
          entities: [User], synchronize: false, logging: false }).initialize();
      },
    },
    {
      provide: SQL_EXECUTOR,
      inject: [DataSource],
      useFactory: (dataSource: DataSource | null) => dataSource
        ? new TypeOrmSqlExecutor(dataSource) : new UnavailableSqlExecutor(),
    },
  ],
  exports: [DataSource, SQL_EXECUTOR],
})
export class DatabaseModule {}
