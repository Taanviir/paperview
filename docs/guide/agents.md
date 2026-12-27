# Working with agents

Paperview can be the screen of Claude Code, Codex and Pi: they show you files, see what you have open when you say "this", ask for your review, and show what they changed.

It's off until you switch on **Agents** in Settings (Ctrl+,). That connects the ones you have, in all your projects, on Windows and in WSL. Restart the sessions you have open. Codex then asks you once to trust Paperview's hooks, which tell it when Codex starts and finishes; without them it can't show what changed.

Paperview adds a plugin to Claude Code (`skills/paperview` in its folder), an extension to Pi (`extensions/paperview.js`), and a marked part at the end of Codex's `config.toml`. Switching it off takes them away again, so do that before you uninstall Paperview.

Other agents that run in WSL and speak the Model Context Protocol, version 2026-07-28 or newer, can start `paperview mcp`. They don't get **What changed**.

Then talk to the agent as usual: "show me the contract", "show me what you changed", "fix what I selected".

- **Showing a file.** It opens at the line the agent means, with its comment beside it. If you're in the middle of something, such as editing, Paperview offers the file instead. From a folder you haven't opened, only the file itself is shown: pictures and styles kept beside it stay out until you open that folder.
- **A review.** The agent's question waits in a bar at the top, and Paperview's icon in the taskbar gets a dot. **Review** lists only the files it's about, each beside what it was at the last commit. **Looks good** says so, **Send back** has the agent ask you what to change, and **Close** answers nothing. None of them commits or changes a file.
- **What changed.** When an agent is done, a bar says which documents it made, changed or deleted. **Show changes** lists them, each beside what it was before your message, with the words and cells that differ marked. Changes you haven't looked at add up until you do. **Undo** puts the open file back as it was, **Undo all** every one, and **Redo** takes that back, until you press **Close**. A file the agent made goes to the Recycle Bin. The agent isn't told.
- **Comments** are listed in a panel on the right. What they're about is highlighted on the file, or has a box around it. Click a comment to go to its place, or a mark to find its comment. Esc closes the panel. Comments are kept by Paperview, never in the file, and follow what they're about when the file changes.
- **Boxes.** Ask an agent to point something out, such as "box the clause about the deposit", and it draws a box around that part. Without a comment, the box goes with your next click on the file.
- **Out of the way.** The button with the number of comments, at the top right, hides and shows the panel. **Save comments into a PDF…** under **⋯** makes a copy with them as notes that other PDF readers show too.

To show what changed, Paperview copies the documents in the agent's folder when you send it a message: Word, PDF, slides, spreadsheets, pictures, web pages, text and Markdown. The copies stay on this PC, and go once they're no longer needed, or when Paperview closes.

- Every change made while the agent worked counts, also your own.
- Code isn't listed, nor is what Git ignores. The button for Git changes shows code.
- Only text is marked. A new font or margin shows, but nothing points at it.
- A file over 50 MB is listed, without the version before.
- Nothing is tracked in a very large folder, such as your whole home folder on Windows.

What an agent can't do: change, save, move, delete or sign anything through Paperview. It reaches Paperview through a private channel on this PC, not over the network. It says so when an agent looks at what you have open. Keep in mind that what an agent reads goes to the service it runs on, and that a document can hold text meant to mislead it.
