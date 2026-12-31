import { Redis } from '@upstash/redis';
import { validateBetaRedisConfig } from './beta-guard';
import { isBetaDeployment } from './deployment-profile';

// The beta deployment must only use its isolated Upstash instance. Production
// keeps the existing Redis.fromEnv() behavior.
if (isBetaDeployment()) {
  validateBetaRedisConfig(process.env);
}

// This single line reads the environment variables `UPSTASH_REDIS_REST_URL`
// and `UPSTASH_REDIS_REST_TOKEN` that Vercel provides.
export const redis = Redis.fromEnv();
