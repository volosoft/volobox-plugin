# Changelog

Each entry says what changes for the person who uses the plugin. Guides are not listed here: they come from the workspace.

## 0.1.1

- Feedback asks first. The assistant prepares the note and your AI app shows it and asks before it is sent; in 0.1.0 a note was sent without a question while feedback was on. The setting is named **Offer to send feedback to Volobox** again.
- When the limit for notes is reached, the assistant is told whose limit it was and how long to wait, says so once, and prepares no other note until then.
- When you ask for something that should run by itself and it cannot be set up from your AI app, a hook in Claude Code and Grok Build reminds the assistant to prepare a note for Volobox's makers about the missing ability. Your app still asks before the note is sent.
- The README has a section on privacy and data: where your data goes, what the plugin asks for by itself, and a link to Volobox's privacy policy.

## 0.1.0

First version.

- Connects Claude Code, Codex, Grok Build and Antigravity to a Volobox workspace at its core address, `/mcp/core`.
- Three skills: `use-volobox` for every job in the workspace, `setup` to connect the app and repair the connection, starting from the AI apps page in Volobox, and `workspace-setup` for an administrator who sets up the workspace itself.
- One command in Claude Code and Grok Build desktop: `feedback`.
- Hooks that point out a missing or wrong address, explain a refusal, and notice an outdated plugin. They can be turned off.
- A write gate in Claude Code: Volobox reads and feedback notes run without a question, and deleting, sharing, changing many things at once or anything other people see always asks first, even after "always allow". Antigravity asks too. In Claude Code the workspace can add its own tools and operations to the gate, so a newer Volobox works without a new plugin.
- Two hints in Claude Code and Grok Build desktop: the assistant notices links to the workspace and task keys in a message, and a git branch named after a task.
- Preferences: the assistant keeps what you ask it to remember about your Volobox work, such as the length of your briefs or a report you run every week, in the memory of your AI app. It can be turned off. Learning your writing voice is a separate setting, off by default.
- Feedback to the makers of Volobox when a job was a struggle or Volobox could not do it. The assistant sends one note per job, without workspace content and without asking you, and says so in its answer. Some apps ask before any tool call. It can be turned off, on your computer and for the whole workspace.
