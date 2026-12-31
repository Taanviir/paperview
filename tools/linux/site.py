# The part of site-picture.sh that shows the page.
import os, sys
import gi
gi.require_version("Gtk", "3.0"); gi.require_version("WebKit2", "4.1")
from gi.repository import GLib, Gtk, WebKit2
e = os.environ
Gtk.Settings.get_default().set_property("gtk-application-prefer-dark-theme", bool(e.get("DARK")))
size = int(e.get("WIDTH", 1280)), int(e.get("HEIGHT", 900))
w = Gtk.OffscreenWindow(); v = WebKit2.WebView(); v.set_size_request(*size); w.add(v); w.show_all()
v.get_settings().set_allow_file_access_from_file_urls(True)
if e.get("AGENT"): v.get_settings().set_user_agent(e["AGENT"])
v.get_settings().set_enable_write_console_messages_to_stdout(True)
steps = sys.argv[1:]

def next_step():
    if not steps: Gtk.main_quit(); return False
    kind, _, rest = steps.pop(0).partition(":")
    if kind == "wait": GLib.timeout_add(int(rest), next_step)
    elif kind == "js":
        def ran(view, result):
            try: view.evaluate_javascript_finish(result)
            except GLib.Error as x: print("NOT OK", rest[:80], x.message)
            GLib.timeout_add(700, next_step)
        v.evaluate_javascript(rest + ";0", -1, None, None, None, ran)
    else:
        def take():
            w.get_pixbuf().savev(f'{e["ROOT"]}/.work/shots/{e["OUT"]}-{rest}.png', "png", [], []); GLib.timeout_add(200, next_step)
        # The first picture asks for a paint, and the second has it.
        w.get_pixbuf(); w.queue_draw(); GLib.timeout_add(1300, take)
    return False

v.connect("load-changed", lambda _, now: now == WebKit2.LoadEvent.FINISHED and GLib.timeout_add(900, next_step))
v.load_uri(f'file://{e["WORK"]}/{e.get("PAGE", "index.html")}')
GLib.timeout_add_seconds(80, Gtk.main_quit)
Gtk.main()
