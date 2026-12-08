# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-08

### Added

- `envshield(schema, options)` validates environment variables and returns typed, frozen values.
- Validators: `str`, `num`, `port`, `bool`, `url`, `email`, `json`, `list`, `oneOf`.
- `makeValidator(type, parse)` for custom validators.
- Common options: `default`, `devDefault`, `optional`, `secret`, `desc`, `example`.
- A single error report listing every missing or invalid variable (`EnvShieldError`).
- `exitOnError` option to print the report and exit with code 1.
- Strict mode: reading an unknown key throws, with a "Did you mean …?" suggestion.
- Secret values are masked in error messages, `util.inspect` and `JSON.stringify`.
- `isProduction`, `isDevelopment` and `isTest` helpers.
- `generateExample(schema)` to generate a `.env.example` file.
- TypeScript types inferred from the schema, plus CommonJS and ESM entry points.

[Unreleased]: https://github.com/SIDD-builds/envshield/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/SIDD-builds/envshield/releases/tag/v1.0.0
