# Contributing

Thank you for looking into this.

## Issues

Issues are welcome, for bugs and for ideas. For a bug, please say:

- which AI app and version, which operating system, and the plugin version
- what you did, what you expected and what happened instead

Leave out anything from your workspace: names, titles, messages, links and task keys. A security problem goes to the address in [SECURITY.md](SECURITY.md), not into an issue.

Something wrong in the steps the assistant follows for a job, such as planning a day or writing a document, usually comes from your Volobox and not from this repository. Report it all the same, or use `/volobox:feedback`.

## Pull requests

This repository is a copy. The plugin is developed together with Volobox in a repository that is not public, and each release replaces the files here. So a pull request is not merged with GitHub's button: if we take it, we carry the change over by hand, it arrives here with the next release, and we say so in the pull request. For anything larger than a small fix, please open an issue first, so that you do not work for nothing.

By contributing, you agree that your contribution is licensed under the [Apache License 2.0](LICENSE).

## What belongs here

Keep the package small. It holds what is the same in every workspace: the connection, the rules an assistant always follows, and the hooks. Everything a workspace can say about itself comes from the workspace, because a copy here grows old.

- **The steps of a job** belong in a guide, which Volobox serves. A skill never names an operation id; the check refuses it.
- **What a tool takes** is in the tool's own description. A skill names a tool only to say when to reach for it, and only a tool the plugin's address has.
- **A rule** goes into `skills/use-volobox/SKILL.md` when it holds for every job, whatever the guide. Say what to do in which case; a table reads better than a paragraph.
- **Everything an assistant must do or know stands in `SKILL.md`.** An app can refuse to read a second file, and then the step silently does not happen. A file under `references/` is for examples and depth, and is called optional where it is linked.
- **What the person wants remembered** belongs in the memory of their app. We tried a file of our own: the app's memory took the request first, before the skill was loaded, and then there were two places and neither was right.
- **A description** says when to use the skill, in the words people use, and names the skill to use instead. Every session pays for each word of it.
- **The changelog** gets a line for every change somebody who uses the plugin can notice, in the same change.

## Work on the plugin

There is nothing to install: the package has no dependencies. You need Node 22 or later for the tests.

```shell
npm run check            # the package rules and the tests
npm run validate:claude  # Claude Code's own validator
```

After a change to a skill's description or rules, also run the evals. They ask a real model whether it picks the right skill, in English and Turkish, gets the guide first, and leaves alone what a record tells it to do. They use your own Claude account, so they cost something; Volobox itself is replaced by the answers in `evals/mocks/`.

```shell
claude plugin eval . --no-publish                      # everything, three runs each, with and without the plugin
claude plugin eval . --no-publish --runs 1 --ablation none --case 'select-*'   # a quick look at the skill choice
```

Try a change in Claude Code without installing it, with the address of your own workspace:

```shell
claude --plugin-dir . \
  --settings '{"pluginConfigs":{"volobox@inline":{"options":{"instance_host":"acme.volobox.net"}}}}'
```

After a change to a file, run `/reload-plugins`. Start with `--debug hooks,mcp` to see what the hooks and the connection do. A hook also runs without any app; no output means that nothing is wrong:

```shell
echo '{"source":"startup"}' | CLAUDE_PLUGIN_ROOT=. CLAUDE_PLUGIN_OPTION_INSTANCE_HOST=acme.volobox.net \
  scripts/run-hook.cmd claude session-start
```

For Codex, `codex plugin marketplace add .` and then `codex plugin add volobox@volobox`; for Antigravity, `agy plugin install .`; for Grok in the terminal, `grok --plugin-dir .`. To keep a trial out of your own Codex settings, set `CODEX_HOME` to an empty folder first; `codex debug prompt-input "…"` then shows the skills the model gets, without a Codex sign-in.

For Grok Build desktop, copy this folder to `~/.cursor/plugins/local/volobox` and start the app with `VOLOBOX_MCP_HOST` set. It must be a copy: the app refuses a link that points outside that folder. Its log `Cursor Plugins` says whether the plugin loaded. The app does not trust the development certificate of a Volobox on your computer, so its server connects only to a workspace with a real certificate.

## Where things are

Each app gets only the files its manifest names, so no app loads another app's hooks or server entry. Do not add `.mcp.json`, `mcp.json`, `hooks/hooks.json` or `bin/`: apps load those names on their own. `mcp_config.json` and `hooks.json` belong to Antigravity, which reads no other names.

| App | Manifest | MCP server | Hooks |
| --- | --- | --- | --- |
| Claude Code | `.claude-plugin/` | `mcp/claude.json` | `hooks/claude-hooks.json` |
| Codex | `.codex-plugin/`, `.agents/plugins/marketplace.json` | none | none |
| Grok Build desktop | `.cursor-plugin/` | `mcp/grok-build.json` | `hooks/grok-build-hooks.json` |
| Grok in the terminal | `.grok-plugin/` | none | none |
| Antigravity | `.antigravity-plugin/` | `mcp_config.json` | `hooks.json` |

Every hook starts through `scripts/run-hook.cmd`, which runs `scripts/hook.mjs`; the logic is in `scripts/lib/`. The tests in `tests/` need no app and no Volobox. A hook never installs or runs anything, stays silent when something goes wrong, and never repeats what the server said.
