# ScholarBot — bot and user-facing message catalogs

Khmer (`km`) is the default locale. Every user-facing string lives here; no
hard-coded text in handlers or services, per `CONVENTIONS.md` §8.

## Files

| File | Purpose |
|---|---|
| `km.yaml` | Khmer messages (default) |
| `en.yaml` | English messages |

Both files must carry the same keys. A test in `internal/modules/telegram`
compares the key sets so a missing translation fails CI rather than shipping an
empty message.

## Naming

`<feature>.<area>.<element>` in lower camelCase segments, matching the frontend
catalog keys (`@scholarbot/i18n`) so a string can move between the bot and the web
app without renaming.

## Formatting rules

- Khmer text is normalized to NFC before it is stored or hashed.
- Placeholders use `{{snake_case}}` and are substituted before sending; a
  placeholder that reaches the user is a bug.
- Messages are HTML-escaped for Telegram's HTML parse mode, except the small
  allowlist of formatting tags (`<b>`, `<i>`, `<a href>`).
- Keep messages under 4096 UTF-16 code units; longer messages are split by the
  Khmer-aware splitter, never truncated.
