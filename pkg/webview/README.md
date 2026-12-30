# webview

Shows an .html file as a page inside the window `ui` made, with WebView2, the browser engine in Windows 11. `webview.blood` has the calls, `serve.blood` the rules for what a page may load and where it may go.

## Using it

1. `Host.open(0, file)`, then `place` it in pixels of the window.
2. Call `state`, `take_links`, `take_files` and `take_keys` on every turn of the window's loop. The page's events arrive while `ui` handles its messages.
3. Draw the page's place with `ui.Style { vibrancy: true }`. `ui` draws above every child window, so without that hole the page is hidden.
4. When `state.dialog` holds a question, show it and call `answer`. The page's code stands still until then.

A menu drawn over the page is visible, but Windows gives clicks there to the page. Call `place` with `visible: false` while a menu or dialog lies over it.

The page sits in a child window. Composition hosting would mean passing on every mouse, pen and touch event ourselves, and `ui` already has the top layer of its window, so the page would lie under it either way.

## What keeps a page in

- The page has a made-up address, `paperview-page://<hash of its folder>/`. The C code answers each request after asking `serve.blood`. It opens a file once, asks Windows where that file really is, checks that, and sends the same open file.
- Links (symbolic links and junctions) below the page's folder are refused before they are followed, also the ones that stay inside. Following a link to another computer would send it the user's credentials.
- Without permission for the internet, the browser is started with a proxy that isn't there and with no name having an address. `allow_internet` starts another browser without that, with an empty profile.
- Every page has a browser and a profile of its own in `%TEMP%\paperview-page-<process>-<id>`, deleted when it closes. After a crash, the next start deletes it.

## Microsoft's files

`win/webview2` holds parts of [Microsoft.Web.WebView2](https://www.nuget.org/packages/Microsoft.Web.WebView2) 1.0.4402.50, under the BSD-style licence in `win/webview2/LICENSE.txt`. Programs that ship this package must include that text.

- `WebView2.h` is cut from the SDK's header to the interfaces `webview_win.c` uses.
- `WebView2LoaderStatic.lib` is the SDK's static loader without its debug data, so there is no `WebView2Loader.dll` to ship.

`trim.py` makes both. Run it again after using another interface in `webview_win.c` or to update the SDK.
