# Working with agents

Paperview can be the screen of Claude Code, Codex and Pi: they show you files, comment on them, and see what you have open when you say "this".

It's off until you switch on **Agents** in Settings (Ctrl+,). That connects the ones you have, in all your projects, on Windows and in WSL. Restart the sessions you have open.

Paperview adds a plugin to Claude Code (`skills/paperview` in its folder), an extension to Pi (`extensions/paperview.js`), and a marked part at the end of Codex's `config.toml`. Switching it off takes them away again, so do that before you uninstall Paperview.

Other agents that run in WSL and speak the Model Context Protocol, version 2026-07-28, can start `paperview mcp`.

Then talk to the agent as usual: "show me the contract", "show me what you changed", "fix what I selected".

- **Showing a file.** It opens at the line the agent means, with its comment beside it, if you're in another window, such as the agent's. While you're using Paperview it waits in the panel on the right instead, and the button with the number turns blue. If Paperview is closed, it opens. From a folder you haven't opened, only the file itself is shown: pictures and styles kept beside it stay out until you open that folder.
- **Several files.** An agent can show a list of files, such as those it just worked on, with a word about them. It's in the panel on the right until you press ×. Click one to open it, beside what it was at the last commit if it changed since. The agent doesn't wait: tell it what you think in the chat.
- **Comments** are listed in a panel on the right. What they're about is highlighted on the file, or has a box around it. Click a comment to go to its place, or a mark to find its comment. Esc closes the panel. Comments are kept by Paperview, never in the file, and follow what they're about when the file changes.
- **Boxes.** Ask an agent to point something out, such as "box the clause about the deposit", and it draws a box around that part. Without a comment, the box goes with your next click on the file.
- **Out of the way.** The button with the number of comments, in the bar over the file, hides and shows the panel. **Save comments into a PDF…** under **⋯** makes a copy with them as notes that other PDF readers show too.

What an agent can't do: change, save, move, delete or sign anything through Paperview. It reaches Paperview through a private channel on this PC, not over the network. It says so when an agent looks at what you have open. Keep in mind that what an agent reads goes to the service it runs on, and that a document can hold text meant to mislead it.
