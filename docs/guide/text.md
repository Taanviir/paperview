# Text, Markdown and web pages

Text files show as they are, wrapped at the page edge.

Older files in Arabic, Hebrew, Russian, Chinese, Japanese or Korean often don't say how their letters are stored. Paperview works it out from the text. If a very short file shows the wrong letters, that guess was wrong.

Markdown files show formatted:

- Links to other files open them in Paperview, and links to headings go there.
- Pictures next to the file show. Pictures on the web show as their description, since a document can't reach the network.
- Mermaid diagrams are drawn, code is coloured, and task lists show their boxes ticked or not.
- The settings block some tools put at the top, between `---` lines, shows as a small table.
- HTML inside a Markdown file shows as text.

## Editing text, code and Markdown

**Edit** (Ctrl+E) turns a text file into an editor. **Save** (Ctrl+S) writes it, and **Done** (Ctrl+E again) goes back to reading. It works on code, JSON, logs, settings, .txt, .md and .html files up to 2 MB. PDFs have [an editor of their own](signing.md#editing-a-pdf). Word documents, slides and sheets can't be edited.

- A dot beside a file's name, in the top bar and the sidebar, means it has changes you haven't saved. You can open other files meanwhile: each keeps its changes, its undo history and its place. Ctrl+O lists unsaved files first. Closing the file or Paperview asks first.
- Unsaved changes are copied to Paperview's own folder as you type. After a crash or a power cut, the files open again with your changes in them. If a file can't be opened any more, Paperview asks whether to save your changes as a copy or delete them.
- Markdown shows a live preview beside the text, which scrolls along. In a narrow window there's only the text.
- If another program changes a file you're editing, the editor takes the new text over when you had no changes of your own. When you had, it shows yours with the differences marked, and you choose: **Keep mine** or **Take the one on disk**, for the whole file or for each place.
- Saving changes only what you typed. The file keeps its encoding, its line endings and its last line as they were. If an older encoding doesn't have a letter you typed, Paperview asks before it saves the file in another.

| Keys | In the editor |
| --- | --- |
| Ctrl+F | Find and replace |
| Ctrl+D | Add a cursor at the next same word |
| Alt+↑ ↓ | Move the line |
| Ctrl+/ | Comment the line out, or back in |
| Tab, Shift+Tab | Indent, as the file already does. Press Esc first to move on to the next button instead. |
| Alt+Z | Wrap long lines |
| Ctrl+=, Ctrl+-, Ctrl+0 | Text size |

Paperview's other shortcuts work from the editor too, such as Ctrl+O and Ctrl+B.

## Web pages

An HTML file shows as the page it is, with its scripts running. **Show the code** (Ctrl+Shift+V) shows its source instead, and Paperview remembers which you prefer. While you edit one, the page shows beside the code and follows what you type. Zoom, Find, Print and Export PDF work on the page. To open it in your browser, right-click it in the sidebar and pick **Open in its usual app**.

A page runs apart from Paperview:

- From your PC it gets only the styles, scripts, pictures, fonts and media in its own folder and below. It can't read other files, not even ones beside it, so a video's separate subtitles don't show.
- The internet is off. If the page asks for it, a bar names the sites, and **Allow** turns it on for that file until it changes or you close Paperview. Windows asks you to confirm. A page from an email or a zip never gets it.
- It can't use the camera, clipboard or location, download files, or open windows. Links to the web ask first, then open in your browser. A link to a file in the page's folder opens here.

A page that's part of an app, such as a React project's `index.html`, needs the app's own server and stays empty. Paperview says so.
