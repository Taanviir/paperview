# What Paperview is, and isn't

For whoever changes it. It says what was decided and why, so that it needn't be decided again.

## Who it's for

Anyone who uses files, and is tired of a separate paid app for each kind. Agents are one more user of files, not the point of the app.

- **It's a viewer.** It opens a file at once and gets out of the way. Editing is there where it saves a trip to another app: signing, a PDF's text and pages, forms, text and code.
- **Agents show and point things out.** They open a file, mark a place and leave a comment. There are no replies, threads or chat, and no list of what an agent did. Talking happens in the agent. A tool never waits for the user.
- **New features come from real use.** Small and fast stay more important than complete.

## Privacy

- Nothing about the user is collected or sent. No accounts, no counting, no ids, no reports by themselves.
- It goes online only when asked: for updates, the voice of Read aloud, a link, or a web page the user allows.
- It never deletes what people made or kept without asking them.
- [site/privacy.html](../site/privacy.html) says all of this to users. Change it together with the code.

## How it looks

- As little as possible. The bar over the file (`app/tools.blood`) is full: a PDF has about ten things in it. Before adding one, take one out or put it in a menu. Read aloud keeps its place there.
- The top bar, in place of a title bar (`app/bar.blood`), stays as it is: the sidebar button, the panel with the file's name in the middle, the window's buttons.
- Few words. No lines that explain a button: that goes in a tooltip. A button names what it does. One word for one thing, everywhere.
- Few borders, never one in another. Colour only for meaning. Red is for deleting.
- Nothing moves when something else appears. Nothing gets bolder when it's picked.
- One filled button in a view. Cancel comes before the button that does it, and Enter never deletes.
- A new part looks like what's beside it. Change one thing at a time, and look at it in light and dark, with long names, with nothing in it, and in a narrow window.
- It has to feel right, not only work: try small turns of the wheel, pinching, dragging and hovering.

## The website

It's a page with facts and a small Paperview that works. No slogans, no big headline, no rows of icons or feature cards, no numbers to impress. Say what it can't do as well.

## Limits it keeps to

- Nothing is cached on the disk. What's kept in memory has a limit and goes after ten minutes: `app/made.blood`.
- Memory mustn't grow while it stays open.
- A saved file is whole or as it was: every save goes through a new file that takes the old one's place.
- Unsaved work comes back after a crash.
- Files come from anywhere, so a broken or hostile one may be refused but must never crash the app, run something or reach another computer.

## Tried, and left out

- **Other layouts:** a bar at the bottom, icons at the side as in VS Code, no top bar. None felt like Paperview.
- **Tabs.** Back and forward, and the search, do it.
- **`--lto` and `--pgo` builds:** no faster in a way anyone would notice, and slower to make. Try again with a much newer Blood.
- **Reading files in WSL in larger pieces:** no difference in the app.
- **An install command for Windows:** the virus scanner takes it for an attack.
- **Sentry and the like:** they send by themselves what happened on someone's PC. A report the user reads and sends does the job.

## Known weak spots

- Zooming far into code can stop for about a tenth of a second.
- Very large spreadsheets trail a fast drag of the scrollbar.
- When another program saves a very large text file that's open, the window stops for seconds.
- A signature that's half drawn is lost when another program opens a file in Paperview.
- Read aloud speaks only English. It says so for other languages.
- Old .doc and .ppt files don't open. Some rare kinds of Mermaid diagram show as their code.
- On Linux there's no Quick look, no updating by itself and no agents.
- A crash report from Linux has where it happened, but not Blood's own message.
- Installing over a running Quick look ends it until Paperview is opened again.
- The installer isn't signed, so Windows warns about it. Its virus scanner has also taken test installers for malware by its own guess.
- Not tried yet: 120 and 144 Hz screens, a real touchpad with this version, and the .rpm on a real Fedora.

When you fix one, take it out of this list.
