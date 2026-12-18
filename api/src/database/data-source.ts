import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';
import databaseConfig from '../config/database.config';

const envFilePath = resolve(__dirname, '../../.env');

if (existsSync(envFilePath)) {
  const result = loadEnv({ path: envFilePath });
  if (result.error) {
    throw result.error;
  }
}

const { host, port, username, password, database, logging } = databaseConfig();
const entityGlob = join(__dirname, '../modules/**/*.entity{.ts,.js}').replace(/\\/g, '/');
const migrationGlob = join(__dirname, 'migrations/*{.ts,.js}').replace(/\\/g, '/');

export default new DataSource({
  type: 'postgres',
  host,
  port,
  username,
  password,
  database,
  logging,
  synchronize: false,
  migrationsRun: false,
  entities: [entityGlob],
  migrations: [migrationGlob],
});
