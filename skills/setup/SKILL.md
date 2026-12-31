---
name: setup
description: Use when the person asks to connect this AI app to Volobox or to sign in here, just installed the Volobox plugin, wants to change the Volobox address, finds Volobox tools missing or every Volobox call failing, or asks what they can do with Volobox here. It connects one person's app and changes nothing in the workspace. For an administrator setting up the workspace itself, use workspace-setup instead. For the work itself, use the use-volobox skill.
---

# Connect this app to Volobox

This is about the connection between this app and an existing Volobox. If the person means the workspace itself, such as adding a model provider or inviting the team, use the workspace-setup skill.

Get the person from where they are to one working result. Find out first, then give one step at a time.

**Connected means one thing:** `volobox_get_connection` answered in this conversation. A command that ran without an error, a server in a list or a finished sign-in page is not yet that. Do not say it works before you have seen the answer.

## 1. Find out where it stands

Look for `volobox_get_connection` in your tool list, and call it. Your app may put a prefix in front of the name.

| What you find | Do |
| --- | --- |
| It answers | Go to part 4. |
| It is there and fails | Go to part 3. |
| It is not there, and other Volobox tools are | The connection uses another address and still works. Go to part 4. |
| No Volobox tool is there | Go to part 2. |

## 2. Connect

Volobox itself gives the finished steps. Send the person there first:

> Open Volobox in your browser, go to **Personal Settings**, then **AI apps**, and choose your app.

That page has the commands for each app with the address of their workspace already in them, so there is nothing to type or look up. If they already gave you the host name, give the link: `https://<their host>/me/settings?tab=ai-apps`. Offer to go through the steps together: they can paste a command here, and where you may run commands you can run it for them after showing it.

If the person has no account yet, their Volobox administrator invites them.

Use the table only when that page is not there, because their Volobox is older, or when they cannot open it. Then ask for the host name they see in the browser when Volobox is open, such as `acme.volobox.net`. This is the only question you need. Give only the step for the app you are running in:

| App | Step |
| --- | --- |
| Claude Code | Run `/plugin configure volobox@volobox` and set **Volobox address** to the host name alone, then run `/reload-plugins`. Then open `/mcp`, choose Volobox and authenticate. |
| Claude in the browser, on the desktop or on a phone | Open **Settings**, then **Connectors**, add a custom connector named Volobox with the address `https://<their host>/mcp/core`, and connect it. |
| Codex | In a terminal: `codex mcp add volobox --url https://<their host>/mcp/core`, then `codex mcp login volobox`. Start a new session. |
| Grok Build desktop | Open **Settings**, then the MCP servers, add a server named volobox with the address `https://<their host>/mcp/core`, and sign in when the app asks. |
| Grok in the terminal | `grok mcp add --transport http volobox https://<their host>/mcp/core`, then start a new session. |
| Antigravity | Open the plugin page and fill in **Volobox address**. If it does not ask, run `agy mcp add --type http volobox https://<their host>/mcp/core`. |

If you cannot tell which app this is, ask. A browser window opens for the sign-in. The person signs in with their own Volobox account and accepts the request on the page Volobox shows.

Then check: call `volobox_get_connection`. If the tool is still not in your list, this app shows new tools only in a new session. Ask the person to start one and to say "check my Volobox connection" there.

## 3. Repair

Match what you see and give that one fix, then check again:

| What you see | What to do |
| --- | --- |
| The sign-in is missing or has expired | Sign in again. In Claude Code: `/mcp`, choose Volobox, authenticate. In Codex: `codex mcp login volobox`. Elsewhere: reconnect Volobox on the app's connector or MCP page. |
| The address cannot be reached | Check that Volobox opens in the browser. If it does not, the person may need a VPN. An app that runs on the internet, such as Claude in the browser, cannot reach a Volobox that is only open inside a company network. |
| The address answers "not found" | First check the host name. If Volobox opens there, that Volobox is older than this plugin and its administrator has to update it. |
| The address in Claude Code is wrong, or contains `https://` or a path | The setting takes the host name alone. **AI apps** in Volobox shows it, ready to copy; set it with `/plugin configure volobox@volobox`. |
| Volobox answers with a server error | Nothing is wrong here. Try again in a few minutes, then tell the Volobox administrator. |
| Volobox refuses the sign-in | The page shows an error code. The person sends it to their Volobox administrator. |
| Some tools answer and others are refused | This is not a connection problem. The person's role, the sign-in or a turned-off area decides that; `volobox_get_connection` names the reason per area. |

When the person did what was asked and it still does not work, tell the person to contact their Volobox administrator, and give them one or two sentences they can forward. If `volobox_send_feedback` is available, also prepare one note with `kind: setup_problem`, by the feedback rules of the use-volobox skill.

Until it works, do not leave the person empty-handed. If they came with a job, such as a task to capture or a text to write, prepare it in the conversation and say that it is not in Volobox yet.

## 4. Show the first result

1. Call `volobox_get_connection`, if you have not.
2. If `volobox_list_guides` is available, call `volobox_get_guide` with the name `setup` and this app as `host` (`claude-code`, `claude`, `codex`, `chatgpt`, `grok-build` or `antigravity`), and follow it. It knows this workspace. The rest of this part is for when there is no such guide.
3. Say in one sentence who is connected and to which workspace.
4. Read the person's agenda for today with `volobox_get_agenda`, and suggest three things they can say next, in their own language, with real names from what you read. Name no tool or skill.
5. End there.

## Never during setup

- Ask for a password, a token or a key, or have one pasted into the conversation. If one was pasted, do not repeat or use it, and advise replacing it.
- Run a command, or change a settings file, that you have not shown first.
- Install software the person did not ask for, or add a second Volobox server beside one that is there: repair the one they have.
- Create, change or send anything in Volobox.
