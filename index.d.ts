/** Options shared by every validator. */
export interface BaseOptions<T> {
  /** Used when the variable is missing, in every environment. */
  default?: T;
  /** Used when the variable is missing and NODE_ENV is not "production". */
  devDefault?: T;
  /** If true, a missing variable becomes `undefined` instead of an error. */
  optional?: boolean;
  /** If true, the value is never printed in errors, logs or JSON. */
  secret?: boolean;
  /** Description, shown in error messages and in `.env.example`. */
  desc?: string;
  /** Example value written to `.env.example`. */
  example?: string;
}

export interface StrOptions extends BaseOptions<string> {
  minLength?: number;
  maxLength?: number;
  pattern?: RegExp;
  choices?: readonly string[];
}

export interface NumOptions extends BaseOptions<number> {
  min?: number;
  max?: number;
  integer?: boolean;
}

export interface UrlOptions extends BaseOptions<string> {
  /** Allowed protocols without the colon, e.g. `['https']`. */
  protocols?: readonly string[];
}

export interface ListOptions<T = unknown> extends BaseOptions<T[]> {
  /** Item separator. Default: "," */
  separator?: string;
  /** Validator applied to every item, e.g. `num()`. */
  of?: Validator<T>;
}

/** The spec for one environment variable. Create these with `str()`, `port()` and friends. */
export interface Validator<T> {
  readonly type: string;
  readonly parse: (raw: string) => unknown;
  readonly default?: unknown;
  readonly devDefault?: unknown;
  readonly optional: boolean;
  readonly secret: boolean;
  readonly desc?: string;
  readonly example?: string;
  readonly choices?: readonly string[];
  /** Type-level only: the type this variable resolves to. Not present at runtime. */
  readonly __output: T;
}

/** `T`, or `T | undefined` when the variable is optional and has no default. */
export type Resolve<T, O> = O extends { default: {} | null }
  ? T
  : O extends { optional: true }
    ? T | undefined
    : T;

type ListItem<O> = O extends { of: Validator<infer U> } ? Exclude<U, undefined> : string;

export function str<const O extends StrOptions = {}>(options?: O): Validator<Resolve<string, O>>;
export function num<const O extends NumOptions = {}>(options?: O): Validator<Resolve<number, O>>;
export function port<const O extends BaseOptions<number> = {}>(options?: O): Validator<Resolve<number, O>>;
export function bool<const O extends BaseOptions<boolean> = {}>(options?: O): Validator<Resolve<boolean, O>>;
export function url<const O extends UrlOptions = {}>(options?: O): Validator<Resolve<string, O>>;
export function email<const O extends BaseOptions<string> = {}>(options?: O): Validator<Resolve<string, O>>;
export function json<T = unknown, O extends BaseOptions<T> = {}>(options?: O): Validator<Resolve<T, O>>;
export function list<const O extends ListOptions<any> = {}>(options?: O): Validator<Resolve<ListItem<O>[], O>>;
export function oneOf<const C extends readonly string[], const O extends BaseOptions<C[number]> = {}>(
  choices: C,
  options?: O,
): Validator<Resolve<C[number], O>>;

/** Creates a validator factory for your own type. Throw an Error from `parse` to reject a value. */
export function makeValidator<T>(
  type: string,
  parse: (raw: string, options: Record<string, any>) => T,
): <const O extends BaseOptions<T> & Record<string, any> = {}>(options?: O) => Validator<Resolve<T, O>>;

export function isValidator(value: unknown): value is Validator<unknown>;

export type Schema = Record<string, Validator<any>>;

export interface EnvHelpers {
  /** NODE_ENV === "production" */
  readonly isProduction: boolean;
  /** NODE_ENV === "development" */
  readonly isDevelopment: boolean;
  /** NODE_ENV === "test" */
  readonly isTest: boolean;
}

/** The validated, typed, read-only env object returned by `envshield()`. */
export type CleanEnv<S extends Schema> = {
  readonly [K in keyof S]: S[K]['__output'];
} & EnvHelpers;

export interface EnvShieldOptions {
  /** Where to read variables from. Default: `process.env`. */
  env?: Record<string, string | undefined>;
  /** Print the report to stderr and exit with code 1 instead of throwing. */
  exitOnError?: boolean;
  /** Throw when reading a key that is not in the schema. Default: true. */
  strict?: boolean;
}

/** Validates environment variables against a schema and returns them converted to the right types. */
export function envshield<const S extends Schema>(schema: S, options?: EnvShieldOptions): CleanEnv<S>;

/** Generates the contents of a `.env.example` file from a schema. */
export function generateExample(schema: Schema): string;

export interface EnvIssue {
  readonly key: string;
  readonly message: string;
}

/** Thrown when variables are missing or invalid. `message` is a ready-to-print report. */
export class EnvShieldError extends Error {
  readonly name: 'EnvShieldError';
  readonly issues: readonly EnvIssue[];
  constructor(issues: EnvIssue[]);
}

export default envshield;
