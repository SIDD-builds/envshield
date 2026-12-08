# envshield + Express example

```bash
npm install
cp .env.example .env     # then edit .env
npm start                # node --env-file=.env server.js
```

Try breaking it: set `PORT=abc` or delete `JWT_SECRET` and set `NODE_ENV=production` in `.env`,
then run `npm start` again. The app refuses to start and lists every problem.

- `config.js` holds the schema and exports the validated `env`.
- `npm run env:example` regenerates `.env.example` from the schema.
- `GET /health` and `GET /debug/config` show the typed values (secrets are masked).
