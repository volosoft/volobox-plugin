# Volobox plugin

[Volobox](https://volobox.io) is a workspace for teams: tasks, agenda, chat, docs, meetings and support in one place. With this plugin you work in it from Claude Code, Codex, Grok Build or Antigravity: plan your day, capture and triage tasks, find decisions, write docs and prepare updates. The assistant acts as you, with the access you already have in Volobox.

The plugin is small on purpose. It holds the connection, three skills, one command and a few hooks. The steps of each job (guides) come from your workspace, so they improve when your Volobox is updated, without a new plugin.

You need a Volobox account and the address of your workspace, such as `acme.volobox.net`. Your Volobox has to offer `/mcp/core`; if it does not, its administrator has to update it.

## Install

**Start in Volobox:** open **Personal Settings** > **AI apps** and choose your app. The page is at `/me/settings?tab=ai-apps` on your workspace's address, and it has the commands with your own address already in them, ready to copy.

Where an app can be opened with the address already filled in, that page has a button for it: **Add to Grok Build** and **Install in VS Code**. Such a link carries your workspace's own address, so it is not written here.

The same steps are below, for each app. Replace `acme.volobox.net` with the address of your workspace: the host name you see in the browser when Volobox is open. Use them when your Volobox is older and does not have that page.

### Claude Code

```shell
claude plugin install volobox --marketplace volosoft/volobox-plugin --config instance_host=acme.volobox.net
```

This one command needs Claude Code 2.1.292 or later. On an older version, run these two instead:

```shell
claude plugin marketplace add volosoft/volobox-plugin
claude plugin install volobox@volobox --config instance_host=acme.volobox.net
```

Start Claude Code, open `/mcp`, choose Volobox and sign in. To change the address later, run `/plugin configure volobox@volobox` and then `/reload-plugins`. The address is the host name alone, with a port if there is one, without `https://` and without a path.

`VOLOBOX_MCP_HOST` in the environment overrides the address. The setting still has to be filled in, and an empty variable breaks the address, so remove it instead of emptying it.

**Connection only.** Without the plugin, Claude Code gets Volobox's tools, but not the skills, the command or the hooks:

```shell
claude mcp add --transport http volobox https://acme.volobox.net/mcp/core
```

Then open `/mcp`, choose Volobox and sign in.

### Claude in the browser, on the desktop and on phones

Open [claude.ai/customize/connectors](https://claude.ai/customize/connectors), select **Add**, then **Add custom connector**, and paste the address `https://acme.volobox.net/mcp/core`. On a Team or Enterprise plan, an owner adds it first under **Organization settings** > **Connectors**. These apps run on the internet, so your Volobox has to be reachable from there. They do not ask for the plugin's address, so the server inside the plugin does not load; the skills work with the connector.

### Codex

Codex cannot ask for an address when it installs a plugin, so you add the server yourself:

```shell
codex plugin marketplace add volosoft/volobox-plugin
codex plugin add volobox@volobox
codex mcp add volobox --url https://acme.volobox.net/mcp/core
codex mcp login volobox
```

Codex needs the `plugin` command, which older versions do not have; update Codex if it is missing. Adding the server opens the sign-in page by itself, and the last line is only for signing in again.

To let your Volobox count these calls as the plugin's, add the header in `~/.codex/config.toml`. This is optional.

```toml
[mcp_servers.volobox]
url = "https://acme.volobox.net/mcp/core"
http_headers = { "X-Volobox-Client" = "codex-plugin/0.1.1" }
```

Codex gets no command and no hooks from this plugin. Ask in your own words.

**Connection only.** Without the plugin, run the third command alone. It opens the sign-in page by itself:

```shell
codex mcp add volobox --url https://acme.volobox.net/mcp/core
```

### Grok Build desktop

Open **Customize**, choose **Add Marketplace** and add the repository `volosoft/volobox-plugin`. The address reaches the plugin in one of these ways:

- **In the app:** open **Customize**, then **Manage**, then **Volobox**. Its server says **Needs setup**; press **Configure** beside it and enter `acme.volobox.net` as the **Volobox address**.
- **Team marketplace:** a team administrator sets the plugin variable `VOLOBOX_MCP_HOST` to `acme.volobox.net`. It applies to everyone who installs the plugin from there.
- **By file:** add the server to `~/.cursor/mcp.json`, and turn the plugin's own server off in the MCP settings, since it has no address:

  ```json
  {
    "mcpServers": {
      "volobox": {
        "url": "https://acme.volobox.net/mcp/core",
        "headers": { "X-Volobox-Client": "grok-build-plugin/0.1.1" }
      }
    }
  }
  ```

  If the app sees `VOLOBOX_MCP_HOST` in its environment, the plugin's own server works too, and you need no file.

**Connection only.** Without the plugin, use **Add to Grok Build** on the AI apps page. Grok Build opens with the address filled in. By hand, add the server to `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "volobox": {
      "url": "https://acme.volobox.net/mcp/core"
    }
  }
}
```

### Grok in the terminal

```shell
grok plugin install volosoft/volobox-plugin --trust
grok mcp add --transport http volobox https://acme.volobox.net/mcp/core
```

**Connection only.** Without the plugin, run the second command alone.

### Antigravity

```shell
agy plugin install https://github.com/volosoft/volobox-plugin
```

Open the plugin's page and fill in **Volobox address**. If your version does not ask for it, add the server yourself:

```shell
agy mcp add --type http volobox https://acme.volobox.net/mcp/core
```

**Connection only.** Without the plugin, run that second command alone.

### VS Code

VS Code takes no plugin, so it gets Volobox's tools alone. Use **Install in VS Code** on the AI apps page. VS Code opens with the address filled in. Or run this:

```shell
code --add-mcp '{"name":"volobox","type":"http","url":"https://acme.volobox.net/mcp/core"}'
```

VS Code opens the sign-in page the first time it uses Volobox.

## Use

Ask in your own words, in your own language: "What needs me today?", "Turn this into a task", "What did we decide about pricing?". The assistant picks the right skill by itself:

| Skill | When it is used |
| --- | --- |
| `use-volobox` | For every job in the workspace. It holds the common rules and fetches the steps of the job from your Volobox |
| `setup` | To connect this app to Volobox, or to repair the connection or the sign-in |
| `workspace-setup` | For an administrator who sets up the Volobox workspace itself: what is done, what is left, what comes next. The steps come from your Volobox |

Claude Code and Grok Build desktop also have one command, `/volobox:feedback [what happened]`, which reports a problem or an idea to the makers of Volobox. Grok Build may show it without the `volobox:` part.

## Update

| App | How |
| --- | --- |
| Claude Code | `claude plugin marketplace update volobox`, then `claude plugin update volobox@volobox`. To update by itself, turn on auto-update for the volobox marketplace under `/plugin` > **Marketplaces**; it is off for marketplaces you add yourself. |
| Codex | `codex plugin marketplace upgrade volobox`, then `codex plugin add volobox@volobox` |
| Grok Build desktop | From its plugin settings |
| Antigravity | Run the install command again |

Your workspace tells the plugin which version is current. When yours is older, the assistant says so once in a session.

## Hooks

Hooks are small scripts the AI app runs at set moments. These need Node 20 or later on your computer; without it they do nothing and everything else works.

| Hook | What it does | Claude Code | Grok Build desktop | Antigravity |
| --- | --- | --- | --- | --- |
| Setup check | When a session starts, checks that an address is set and that it offers `/mcp/core`. One request to your own Volobox, at most 3 seconds, with nothing about you in it. Says something only when there is a problem. | Yes | When `VOLOBOX_MCP_HOST` is set | When `VOLOBOX_MCP_HOST` is set |
| Branch hint | When a session starts in a git repository whose branch is named after a task, such as `ada/volobox-1151-fix-title`, tells the assistant so in one line. It reads the branch from the files of the repository and never starts git. | Yes | Yes | No |
| Message hint | When your message links to a page of your workspace or names a task key, tells the assistant that this is about Volobox, in one line. A project named without a number is mentioned too, once, when its name has several parts such as `web-shop`. Each key and the first link once, at most three times in a session. | Yes | Links only when `VOLOBOX_MCP_HOST` is set | No |
| Write gate | Before a Volobox tool runs: lets reads run without a question, and asks before sensitive changes. See below. | Yes | No | Asks; does not let reads run by itself |
| Failure help | When a Volobox tool fails, tells the assistant what kind of failure it is: a refusal to explain, a sign-in to renew, a broken connection, or a fault in Volobox. After the third failed attempt of a job, asks the assistant to judge, once the job is over, whether it is worth a note to the makers of Volobox. | Yes | Yes | No |
| Missing ability note | When the assistant reads a guide for something Volobox cannot do from your AI app, such as setting up a workflow, tells it to prepare a note for the makers of Volobox in the same turn. Your workspace marks those guides. The app still asks you before the note is sent. Once per guide in a session, and not at all when feedback is turned off. | Yes | Yes | No |
| Version check | When `volobox_get_connection` answers, compares the plugin version with the one your workspace names | Yes | Yes | No |
| Skill reminder | After the first Volobox tool call of a session that worked, tells the assistant once to load the `use-volobox` skill if it has not, so its rules apply when the tools are called directly | Yes | Yes | No |
| Preference switches | When a session starts, tells the assistant if you turned preferences off or the writing voice on. See [Preferences](#preferences). Says nothing at the defaults. | Yes | Yes | Yes |
| Feedback switch | Stops feedback if you turned it off, and does nothing otherwise | Yes | No | Yes |

Codex and Grok in the terminal get no hooks. A hook never installs or runs anything, and never changes anything in Volobox. Hooks talk only to your own Volobox: the setup check, and one list for the write gate, described below.

Failures are explained once each, at most three in a session. Failed attempts with less than 15 minutes between them count as one job; a job brings up feedback once, and a session at most three times. Refusals, expired sign-ins and broken connections are not counted.

### The write gate

It decides from the call alone, with the lists in `scripts/write-gate.json` and, in Claude Code, with what your workspace adds to them.

| Call | What happens |
| --- | --- |
| Reads: the get, list, describe and query tools, and `volobox_read_action` | Run without a question, through this plugin's own connection only |
| Deleting something | Always asks |
| Anything other people see or are told about: messages, announcements, agenda requests, meetings and their invitations, time off, a ticket's messages and status | Always asks |
| Sharing: adding, changing or removing members and access | Always asks |
| Changing many things at once: more than ten in one call, or a merge or import | Always asks |
| Starting a Volobox agent, whose work is charged to you | Always asks |
| An action of one of your workspace's own apps, or an operation this plugin does not know | Always asks |
| Every other change, such as editing a task; sending feedback | Your app's own permission rules decide |

"Always asks" holds even after you chose to always allow the tool. It does not hold in a session you started with all permission questions off (`bypassPermissions` in Claude Code). Where nobody can answer, such as `claude -p`, the call does not run. A connection you added yourself, beside the plugin, also asks, but its reads follow your app's own rules.

**What the workspace adds.** A Volobox can be newer than this plugin and have tools and operations the plugin does not know. So the workspace serves the same lists as one JSON document: names of tools and operations, sorted into reads, changes that ask and other changes, and nothing about you or your content. When `volobox_get_connection` names a version the plugin has not seen, the hook reads that document once, from `https://<your address>/mcp/core/write-gate/<version>` and nowhere else, and keeps it. If it cannot be read or does not have the expected form, the plugin's own lists decide.

The workspace can only add. It can name new reads, make more things ask, and take back the approval of a read. It cannot make anything run without a question that this plugin's own lists ask about or leave to your app, and what neither list knows is never approved.

Grok Build does not let a hook ask a question about a tool of a server, so there the app's own permission rules are all there is. The plugin has no hook that runs before a tool in that app.

### What the hooks store

These files stay on your computer. In Claude Code they are in the plugin's data folder, under `~/.claude/plugins/data/`; elsewhere they are in a private `volobox-plugin` folder in the system's temporary folder, which the system may empty.

- **Empty marker files**, named with hashes, to count what was already said in a session. They are removed after a week.
- **The slugs of projects** that appeared in Volobox answers, such as `volobox` and `web-shop`, one file per workspace. A task key is a slug and a number, and without this list `fix-123` would look like one. So the two hints know your task keys only after the assistant has read something from those projects. No names, titles or other content are kept. With both hints off, no slug is stored. Delete the file to forget them.
- **The write gate's lists from your workspace** (Claude Code), one file per workspace, named `gate-` and a hash. It is replaced when the workspace has a new version.

### Turn hooks off

| To turn off | In Claude Code, untick in the plugin's settings | Or set in the environment |
| --- | --- | --- |
| Everything | | `VOLOBOX_PLUGIN_HOOKS=off`. Then the switches for preferences and feedback below no longer reach the assistant |
| The write gate | **Ask before sensitive changes** | `VOLOBOX_PLUGIN_WRITE_GATE=off` |
| The message hint | **Notice Volobox links and task keys** (both hints) | `VOLOBOX_PLUGIN_PROMPT_HINT=off` |
| The branch hint | **Notice Volobox links and task keys** (both hints) | `VOLOBOX_PLUGIN_BRANCH_HINT=off` |
| Preferences | **Remember my Volobox preferences** | `VOLOBOX_PLUGIN_PREFERENCES=off` |
| Your writing voice (off by default) | **Learn my writing voice** | `VOLOBOX_PLUGIN_WRITING_VOICE=off`, or `on` to turn it on |
| Feedback | **Offer to send feedback to Volobox** | `VOLOBOX_PLUGIN_FEEDBACK=off`; see [Feedback](#feedback) for Grok Build |

## Preferences

Tell the assistant what it should remember about your Volobox work, in your own words: "remember to keep my Volobox briefs short", "I do not work Fridays", "make web-shop my default project in Volobox", "save this as my Monday report". It uses that later, and "run my Monday report" is enough.

**Where it is kept:** in the memory of your AI app, like everything else you ask that app to remember. This plugin and Volobox keep nothing of it.

| App | Where it is | See and delete it |
| --- | --- | --- |
| Claude Code | Its memory: files on your computer. Some of them count only in the folder you work in; `~/.claude/CLAUDE.md` counts everywhere | `/memory`, or ask |
| Other apps with a memory | In that app | In the app's settings, or ask |
| Apps without a memory | Nowhere. The assistant says that preferences are not available there | |

In every app you can ask "what do you remember about Volobox?" and say "forget my Volobox preferences".

**What is remembered:** the length and sections of briefs and reports, a default project, reports to run again by name, small facts about how you work. Only what you said yourself and meant to last. "Keep it short this time" is not remembered. The assistant tells you what it saved.

**What is not:** the content of your workspace, names of other people, passwords and tokens. A preference shapes a result; it never allows a change or a message without the usual question. These are rules the assistant follows, and your app decides how its memory works, so have a look at it now and then.

**Your writing voice** is off until you turn it on. Then you can say "learn how I write updates" and point to at least three texts of yours. The assistant shows you a short note on the style, keeps no sentence of yours, and never goes through your messages by itself.

**Turn it off** with **Remember my Volobox preferences** in Claude Code, or `VOLOBOX_PLUGIN_PREFERENCES=off`. The assistant is then told, when a session starts, to save and use none. What is already in the app's memory stays there until you delete it. This reaches Claude Code, Grok Build desktop and Antigravity. The other apps have no hooks to tell the assistant; there, use the memory settings of the app.

## Feedback

The assistant prepares a note for the makers of Volobox in two situations:

- **A job was a struggle:** it could not be finished, or only after repeated failed attempts or corrections.
- **Volobox could not do what you wanted:** no tool or guide offers it, or you wanted to automate something that is not possible yet.

A single failure that the assistant gets past prepares nothing, and one job brings at most one note. You can also report something yourself with `/volobox:feedback`.

**You decide.** The assistant says that it prepared a note, and your AI app shows the note and asks whether to send it, as it does for any tool that sends something: allow it once, always allow it, or decline. The plugin does not answer that question for you. If you chose to always allow it, or run your app without permission questions, the note goes without one. After a no, the assistant does not offer again for the same job.

**What is in a note:** what did not work, what you were trying to get done, what should have happened and what happened instead, the tools and error codes of the failed calls, a suggestion, and how much it held you up. The guide, the AI app and the versions of the plugin and of Volobox go with it. Your workspace passes it to the makers of Volobox, who can see which workspace it came from but not which person. To count one person's notes for the limit below, your workspace adds a mark that is the same for the same person and cannot be turned back into who they are; Volobox counts it and does not keep it.

**What is not:** names of people, companies, projects, customers or apps, titles, the text of messages, tasks, tickets, documents or records, ids, keys, links, email addresses, and file or branch names. The assistant is told to leave these out. Your workspace also masks links, email addresses and credentials, and refuses a note that held too much of this.

**How many:** your Volobox limits the notes one person and one workspace can send in an hour and a day, and so does Volobox on its side. When a limit is reached the note is not sent; the assistant is told whose limit it was and how long to wait, tells you once, and prepares no other note until then. Only a person's own connection sends notes: an app that connects with its own secret sends none.

**Turn it off for yourself:**

- in Claude Code, untick **Offer to send feedback to Volobox** in the plugin's settings, or
- in Claude Code and Antigravity, set `VOLOBOX_PLUGIN_FEEDBACK=off`, `DO_NOT_TRACK=1` or `DISABLE_TELEMETRY=1` in the environment. A hook then stops every note before it is sent.

In Grok Build desktop these variables only stop the reminder after repeated failures. They cannot stop a note there, because the plugin has no hook that runs before a tool in that app: having one makes the app refuse some calls to other servers. Decline the note, or tell the assistant to prepare none. In Codex, Grok in the terminal and Claude in the browser there are no hooks, so the same goes for them.

**Turn it off for a whole workspace:** a Volobox administrator turns off **Plugin feedback**, or sets sharing to **Off**, on the usage data page of the global settings. This works in every app: nothing leaves the workspace, whatever the assistant tries.

## Privacy and data

- **Where your data goes:** the plugin talks to one place, the Volobox address you gave it. Every call there is made with your own sign-in and reaches what you can already reach in Volobox.
- **What the plugin asks for by itself:** when a session starts, one request to that address to check that it is a Volobox with `/mcp/core`; in Claude Code, also the write gate's lists when the workspace has a new version of them. Neither request carries anything about you or your sign-in. Nothing else.
- **Feedback notes:** the one thing that leaves your workspace. The [Feedback](#feedback) section says what is in a note, what is not, and how you and your administrator turn it off. Volosoft deletes a note 180 days after it was dealt with, and a year after it came at the latest.
- **Your messages:** a hook reads each message on your computer to look for a link to your workspace or a task key. The text is not stored and not sent anywhere.
- **Your sign-in:** your AI app keeps it. The plugin never sees or stores a password or a token.
- **On your computer:** the files listed under [What the hooks store](#what-the-hooks-store).
- **No analytics:** the plugin has no usage tracking and sends nothing to Anthropic, OpenAI or anyone else. What your AI app itself does with a conversation is that app's own matter.

Volobox's privacy policy is at [volobox.io/privacy](https://volobox.io/privacy). For a workspace your company runs itself, your company decides what is kept there.

## Help

- Something does not work, or something is missing: open an issue in this repository, or use `/volobox:feedback`. [CONTRIBUTING.md](CONTRIBUTING.md) says what helps.
- A security problem: see [SECURITY.md](SECURITY.md).
- What changed: see [CHANGELOG.md](CHANGELOG.md).

## License

Apache License 2.0; see [LICENSE](LICENSE) and [NOTICE](NOTICE). The license covers this package. "Volobox" and its logo are trademarks of Volosoft and are not licensed by it.
