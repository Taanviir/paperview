# What Paperview is, and isn't

For whoever changes it. It says what was decided and why, so that it needn't be decided again.

## Who it's for

Anyone who uses files, and is tired of a separate paid app for each kind. Agents are one more user of files, not the point of the app.

- **It's a viewer.** It opens a file at once and gets out of the way. Editing is there where it saves a trip to another app: signing, a PDF's text and pages, forms, text and code.
- **Agents show and point things out.** They open a file, mark a place and leave a comment. There are no replies, threads or chat, and no list of what an agent did. Talking happens in the agent. A tool never waits for the user.
- **New features come from real use.** Small and fast stay more important than complete.
- **It's an alpha.** The website, the README, Settings and the notes of every release say so, until the maintainer decides it isn't one.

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
- On the website: Paperview is an app, a file is named by its kind (Word document, Excel spreadsheet), and someone who has never heard of it has to understand each line. Try it with held keys, a short window and a phone before showing it.
- Settings say what they do in plain sight, and what else they bring, such as starting with Windows. In tooltips that was missed.
- It has to feel right, not only work: try small turns of the wheel, pinching, dragging and hovering.

## The website, and how Paperview shows itself

The idea: a computer sees code, and Paperview shows what's in it. So the page is the code of a file, wall to wall, and the window over it has the file as people see it.

- The first page of the site is one line in ordinary type and the kinds of file as buttons with their coloured icons, in the window. A large bold headline felt out of place, and the kinds of file said twice was too much to take in. The tabs come with the first example. The code behind the window is fainter here than behind the examples, and the footer is solid over it. "faster than you can blink" is the punchline, and fades in a moment after the rest. A window that blinked like an eye was tried, and felt weird. Dots at the foot of the window show which page it is. Under the window, on the code, they belonged to nothing. There is one Download button, with Windows and Linux as tabs in its box, and the links are in the footer.
- What can be tried in an example is said in a small dark note right beside it, which goes once it has been tried. Under the window's dots, and in its toolbar, it was out of place. Not in blue: that's for buttons.
- On the site, a turn of the wheel is a page, and a wheel that's rolled goes from page to page. `site.js` does that itself, as the browser's own scrolling fought with stopping at each page.
- **Paperview opens files… faster than you can blink.** That's the line at the top of the site. Opening a Word document, a sheet, slides or a short PDF took 0.21 to 0.26 seconds on the maintainer's PC with the app closed, and a blink takes 0.1 to 0.4. Measure again with `tools/speed-windows.sh` if opening gets slower. Under it, the kinds of file in words everyone knows, and that you don't need Microsoft Office or an account.
- The picture for shared links, the README's banners and GitHub's preview are the logo, the line, and the coloured icons under it, on a plain page. With the window, the code and the row at the foot of the site, they were too busy. `tools/brand/make.sh` makes them. The app, its packages and the guide only say what it does.
- **Two looks, and no loud colours.** Paper `#ece9e2` in the light and black `#17171b` in the dark, for the website and the README. Shared links show the black one. Blue is only in the logo and the one button. The rest of each set is at the top of `site/style.css`. A colour for each kind of file was tried and was a rainbow, and a page all in blue was too loud.
- **The letters** are Figtree, bold and close together when large. Code is in the system's monospace.
- **The window stays still** while files go by inside it, and what's in it works: sign, add up, tick.
- **Plain words.** No slogans, no rows of icons or feature cards, no numbers to impress. It says what it can't do as well.
- The app itself stays quiet. None of this goes into its window.

`tools/brand/make.sh` makes the picture for shared links and the banners of the README.

## Limits it keeps to

- Nothing is cached on the disk. What's kept in memory has a limit and goes after ten minutes: `app/made.blood`.
- Memory mustn't grow while it stays open.
- What a file claims costs nothing until its bytes back it up. A page of a PDF may read and keep only so many pixels of pictures: `pkg/pdfpage/picture.blood`.
- A saved file is whole or as it was: every save goes through a new file that takes the old one's place.
- Unsaved work comes back after a crash.
- Files come from anywhere, so a broken or hostile one may be refused but must never crash the app, run something or reach another computer.

## Quick look

It's Paperview without the list of files, for reading. It closes with Space and goes on to the next file with an arrow, so nothing in it changes a file: **Edit** and **Sign** open Paperview's own window. Keep it that way, or unsaved work is lost with a press of a key.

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
- With the keyboard alone, text can be added to a PDF, but the text that's already there can't be changed, and white out, drawing, shapes, links and form fields need a mouse. So does drawing a new signature.
- Not tried with a real screen reader: the tests check what one is told. Windows' high-contrast colours aren't used.
- A crash report from Linux has where it happened, but not Blood's own message.
- Installing over a running Quick look ends it until Paperview is opened again.
- The installer isn't signed, so Windows warns about it. Its virus scanner has also taken test installers for malware by its own guess.
- Not tried yet: 120 and 144 Hz screens, a real touchpad with this version, and the .rpm on a real Fedora.

When you fix one, take it out of this list.
