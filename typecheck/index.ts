// Compile-time checks for index.d.ts. Checked by `npm run test:types`.
import envshield, { str, num, port, bool, url, list, oneOf, json, makeValidator, generateExample } from '@siddd18/envshield';

const env = envshield({
  NODE_ENV: oneOf(['development', 'production', 'test'], { default: 'development' }),
  PORT: port({ default: 3000 }),
  DATABASE_URL: url({ secret: true }),
  DEBUG: bool({ default: false }),
  RATE: num({ min: 0 }),
  SENTRY_DSN: url({ optional: true }),
  ORIGINS: list(),
  PORTS: list({ of: port() }),
  FEATURES: json<{ beta: boolean }>(),
  NAME: str({ optional: true, default: 'api' }),
});

const nodeEnv: 'development' | 'production' | 'test' = env.NODE_ENV;
const portNumber: number = env.PORT;
const dbUrl: string = env.DATABASE_URL;
const debug: boolean = env.DEBUG;
const rate: number = env.RATE;
const sentry: string | undefined = env.SENTRY_DSN;
const origins: string[] = env.ORIGINS;
const ports: number[] = env.PORTS;
const beta: boolean = env.FEATURES.beta;
const name: string = env.NAME;
const prod: boolean = env.isProduction;

// @ts-expect-error optional values may be undefined
const sentryString: string = env.SENTRY_DSN;
// @ts-expect-error typos are compile errors
env.DATABSE_URL;
// @ts-expect-error the env object is read-only
env.PORT = 1;
// @ts-expect-error defaults must match the validator's type
port({ default: '3000' });

const duration = makeValidator('duration', (raw) => Number.parseInt(raw, 10) * 1000);
const timeout: number = envshield({ TIMEOUT: duration({ default: 5000 }) }).TIMEOUT;

const example: string = generateExample({ PORT: port() });

export { nodeEnv, portNumber, dbUrl, debug, rate, sentry, origins, ports, beta, name, prod, sentryString, timeout, example };
