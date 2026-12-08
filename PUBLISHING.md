# Publishing checklist (for maintainers)

## First release (1.0.0)

```bash
npm run check            # lint + tests + types
npm pack --dry-run       # confirm only src/, index.d.ts, README, LICENSE, CHANGELOG, package.json
npm login                # once per machine
npm publish              # public access is set in publishConfig; prepublishOnly runs `npm run check` again
git tag v1.0.0
git push origin v1.0.0
```

Then create a GitHub release from the tag and paste the CHANGELOG section.

## Later releases

1. Make the change, with tests.
2. Move the **Unreleased** notes in `CHANGELOG.md` under a new version heading.
3. Bump the version (this also commits and tags):

   ```bash
   npm version patch   # bug fix:          1.0.0 → 1.0.1
   npm version minor   # new feature:      1.0.0 → 1.1.0
   npm version major   # breaking change:  1.0.0 → 2.0.0
   ```

4. Publish and push the tag:

   ```bash
   npm publish
   git push --follow-tags
   ```
