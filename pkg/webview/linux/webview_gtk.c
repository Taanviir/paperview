// Pages for Linux, on WebKitGTK: a library of its own that webview_load.c finds. Its functions are
// those of webview_abi.h with "lib_" before the name.
#define pv_web_available lib_pv_web_available
#define pv_web_open lib_pv_web_open
#define pv_web_start lib_pv_web_start
#define pv_web_close lib_pv_web_close
#define pv_web_end lib_pv_web_end
#define pv_web_begin lib_pv_web_begin
#define pv_web_place lib_pv_web_place
#define pv_web_holes lib_pv_web_holes
#define pv_web_do lib_pv_web_do
#define pv_web_draft lib_pv_web_draft
#define pv_web_find lib_pv_web_find
#define pv_web_run lib_pv_web_run
#define pv_web_answer lib_pv_web_answer
#define pv_web_pdf lib_pv_web_pdf
#define pv_web_state lib_pv_web_state
#define pv_web_text_len lib_pv_web_text_len
#define pv_web_text lib_pv_web_text
#define _GNU_SOURCE
#include "../webview_abi.h"

#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <gdk/gdkkeysyms.h>
#include <gdk/gdkx.h>
#include <gio/gunixinputstream.h>
#include <gtk/gtk.h>
#include <gtk/gtkunixprint.h>
#include <math.h>
#include <poll.h>
#include <stdbool.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
#include <webkit2/webkit2.h>

enum { MAX_HOLES = 16, PAGES = 8, OUT_MAX = 65536, DIALOGS_MAX = 10, SERVED_MAX = 2000, LIVE_MAX = 4096, TEXT_MAX = 256 * 1024 * 1024, LIST_MAX = 256 * 1024 };
// Windows' numbers for the same troubles, which live.blood has the words for.
enum { NO_FILE = 2, MANY = 4, DENIED = 5, CLOSED = 6, NO_MEMORY = 8, NOT_READY = 21, IN_USE = 32, WRONG = 87, FULL = 112, BUSY = 170, FOLDER = 267, NO_WINDOW = 1400, OTHER = 31 };
#define SCHEME "paperview-page"

// What the page, or a script or style of it, was when it was last handed over.
typedef struct { char *path, *hash; } Served;

typedef struct {
    bool used, allowed, ready, loading, visible, focused, up;
    bool changed;       // since it was allowed the internet, which it then lost
    uint32_t gen;
    pv_web_rule rule;
    char *file, *url, *script;
    char *home;         // where the file's folder really is, with a / after it
    char *draft;        // shown in place of the file, as it's being edited
    size_t draft_n;
    GtkWidget *window;
    WebKitWebView *web;
    char *term;
    uint32_t matches, match_at;
    WebKitScriptDialog *dialog;
    uint32_t dialogs;
    int x, y, w, h;
    int32_t holes[MAX_HOLES * 4];
    size_t holes_n;
    double zoom;
    uint32_t fail, fail_code, pdf, pdf_code;
    double tall;        // the page's own height once it has loaded, 1 when that isn't known
    GArray *sites, *links, *files, *keys, *answer;   // UTF-16, as the calls hand them over
    Served *served;
    size_t served_n;
} Page;

static Page pages[PAGES];
static Window parent;
static bool stirred;    // something happened that the app should look at
static int gtk_there;   // 1 yes, 2 no
static double round_by = 12.0;  // the corners of what floats over a page

// The key that's down, and when it was last let go of.
static guint16 held;
static guint32 let_go;

static uint64_t handle_of(const Page *p) { return ((uint64_t)p->gen << 32) | (uint64_t)(p - pages); }
static Page *find_page(uint64_t handle) {
    uint32_t i = (uint32_t)handle;
    return i < PAGES && pages[i].used && pages[i].gen == (uint32_t)(handle >> 32) ? &pages[i] : NULL;
}
#define PAGE(p, handle) Page *p = find_page(handle); if (p == NULL) return CLOSED
#define NEED(ok) do { if (!(ok)) return WRONG; } while (0)

static char *text8(const uint16_t *s, size_t n) {
    while (n > 0u && s[n - 1u] == 0u) n--;
    char *t = g_utf16_to_utf8(s, (glong)n, NULL, NULL, NULL);
    return t != NULL ? t : g_strdup("");
}
static void put(GArray *to, const char *s) {
    glong n = 0;
    g_autofree gunichar2 *w = g_utf8_to_utf16(s, -1, NULL, &n, NULL);
    if (w != NULL && to->len + (guint)n < LIST_MAX) g_array_append_vals(to, w, (guint)n + 1u);
}

static uint32_t ask(const Page *p, uint32_t about, uint32_t flags, const char *url, const char *page, char **out) {
    g_autofree uint16_t *got = out != NULL ? g_new0(uint16_t, OUT_MAX) : NULL;
    glong url_n = 0, page_n = 0;
    g_autofree gunichar2 *u = g_utf8_to_utf16(url != NULL ? url : "", -1, NULL, &url_n, NULL), *f = g_utf8_to_utf16(page, -1, NULL, &page_n, NULL);
    uint16_t none = 0;
    if (out != NULL) *out = NULL;
    if (u == NULL || f == NULL) return PV_STOP;
    uint32_t answer = p->rule(about, flags, u, (size_t)url_n, f, (size_t)page_n, got != NULL ? got : &none, got != NULL ? OUT_MAX : 0u);
    if (out != NULL) { size_t n = 0u; while (n < OUT_MAX && got[n] != 0u) n++; *out = text8(got, n); }
    return answer;
}

static uint32_t number(int e) {
    switch (e) {
        case 0: return 0u;
        case ENOENT: case ENOTDIR: return NO_FILE;
        case EACCES: case EPERM: case ELOOP: case EROFS: return DENIED;
        case EISDIR: return FOLDER;
        case EMFILE: case ENFILE: return MANY;
        case ENOMEM: return NO_MEMORY;
        case EBUSY: case ETXTBSY: return IN_USE;
        case ENOSPC: case EDQUOT: return FULL;
        default: return OTHER;
    }
}

static void fail_page(Page *p, uint32_t kind, uint32_t code) { p->fail = kind; p->fail_code = code; p->loading = false; stirred = true; }

// ---- files ----

// Opens a file of the page for reading, and gives the headers it's sent with. No link on the way to it
// is followed but on the way to the page's own folder, and nothing but a plain file is opened.
static int open_file(const Page *p, const char *path, bool page, char **headers) {
    int fd = -1;
    if (page) fd = open(path, O_RDONLY | O_CLOEXEC | O_NONBLOCK);
    else {
        const char *cut = strrchr(p->file, '/');
        size_t home = (size_t)(cut - p->file) + 1u;
        if (strlen(path) <= home) { errno = EACCES; return -1; }
        g_autofree char *lead = g_strndup(path, home);
        g_auto(GStrv) parts = g_strsplit(path + home, "/", -1);
        fd = open(lead, O_PATH | O_DIRECTORY | O_CLOEXEC);
        for (char **s = parts; *s != NULL && fd >= 0; s++) {
            int next = openat(fd, *s, s[1] != NULL ? O_PATH | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC : O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
            int e = errno;
            close(fd);
            errno = e;
            fd = next;
        }
    }
    if (fd < 0) return -1;
    struct stat st;
    char own[64], real[4200];
    g_snprintf(own, sizeof own, "/proc/self/fd/%d", fd);
    ssize_t n = readlink(own, real, sizeof real - 1u);
    if (n > 0) real[n] = '\0';
    int e = fstat(fd, &st) != 0 ? errno : S_ISDIR(st.st_mode) ? EISDIR : !S_ISREG(st.st_mode) || n <= 0 ? EACCES : 0;
    if (e == 0 && headers != NULL && ask(p, PV_ASK_FILE, page ? 1u : 0u, real, p->home, headers) != PV_PASS) e = EACCES;
    if (e == 0) return fd;
    close(fd);
    errno = e;
    return -1;
}

static char *read_whole(int fd, size_t *n) {
    struct stat st;
    *n = 0u;
    if (fstat(fd, &st) != 0 || st.st_size > TEXT_MAX) return NULL;
    char *text = g_malloc((size_t)st.st_size + 1u);
    while (*n < (size_t)st.st_size) {
        ssize_t got = read(fd, text + *n, (size_t)st.st_size - *n);
        if (got <= 0) break;
        *n += (size_t)got;
    }
    return text;
}

// ---- what the user agreed to ----

static void forget_served(Page *p) {
    for (size_t i = 0u; i < p->served_n; i++) { g_free(p->served[i].path); g_free(p->served[i].hash); }
    g_clear_pointer(&p->served, g_free);
    p->served_n = 0u;
}

// Line endings and the mark at the start don't count, as the editor's differ from the file's.
static char *hash_of(const char *text, size_t n) {
    g_autoptr(GChecksum) c = g_checksum_new(G_CHECKSUM_SHA256);
    size_t i = n >= 3u && memcmp(text, "\xEF\xBB\xBF", 3u) == 0 ? 3u : 0u;
    while (i < n) {
        const char *r = memchr(text + i, '\r', n - i);
        size_t to = r != NULL ? (size_t)(r - text) : n;
        g_checksum_update(c, (const guchar *)text + i, (gssize)(to - i));
        i = to + 1u;
    }
    return g_strdup(g_checksum_get_string(c));
}

// Whether the page may have this while it's allowed the internet. With another text in it, or in its
// scripts or styles, than when the user agreed, it could send off what another file says.
static bool still_agreed(Page *p, const char *path, const char *text, size_t n) {
    char *hash = hash_of(text, n);
    for (size_t i = 0u; i < p->served_n; i++) {
        Served *s = &p->served[i];
        if (strcmp(s->path, path) != 0) continue;
        bool same = strcmp(s->hash, hash) == 0;
        if (p->allowed) { g_free(hash); return same; }
        g_free(s->hash);
        s->hash = hash;
        return true;
    }
    if (p->served_n >= SERVED_MAX) { g_free(hash); return !p->allowed; }
    p->served = g_renew(Served, p->served, p->served_n + 1u);
    p->served[p->served_n++] = (Served){ g_strdup(path), hash };
    return true;
}

// ---- what the page does ----

static Page *page_of(gconstpointer web) {
    for (int i = 0; i < PAGES; i++) if (pages[i].used && web != NULL && pages[i].web == web) return &pages[i];
    return NULL;
}

static void add_site(Page *p, const char *site) {
    size_t n = strlen(site);
    if (n > 0u && n <= 255u && p->sites->len == 0u) { put(p->sites, site); stirred = true; }
}

static void refuse(WebKitURISchemeRequest *r) {
    g_autoptr(GError) e = g_error_new_literal(G_IO_ERROR, G_IO_ERROR_NOT_FOUND, "Blocked");
    webkit_uri_scheme_request_finish_error(r, e);
}

static void on_request(WebKitURISchemeRequest *r, gpointer unused) {
    (void)unused;
    Page *p = page_of(webkit_uri_scheme_request_get_web_view(r));
    if (p == NULL) { refuse(r); return; }
    g_autofree char *out = NULL, *headers = NULL;
    uint32_t answer = ask(p, PV_ASK_REQUEST, p->allowed ? 1u : 0u, webkit_uri_scheme_request_get_uri(r), p->file, &out);
    if (answer != PV_PAGE && answer != PV_FILE) { refuse(r); return; }
    const char *path = answer == PV_PAGE ? p->file : out;
    int fd = open_file(p, path, answer == PV_PAGE, &headers);
    if (fd < 0) { if (answer == PV_PAGE) fail_page(p, PV_FAIL_FILE, number(errno)); refuse(r); return; }
    g_autoptr(GInputStream) body = NULL;
    gint64 length = -1;
    if (answer == PV_PAGE || strstr(headers, "text/javascript") != NULL || strstr(headers, "text/css") != NULL) {
        bool draft = answer == PV_PAGE && p->draft != NULL;
        size_t n = draft ? p->draft_n : 0u;
        char *text = draft ? g_strconcat("\xEF\xBB\xBF", p->draft, NULL) : read_whole(fd, &n);
        close(fd);
        if (draft) n += 3u;
        if (text != NULL && still_agreed(p, path, text, n)) { body = g_memory_input_stream_new_from_data(text, (gssize)n, g_free); length = (gint64)n; }
        else {
            if (text != NULL) { p->allowed = false; p->changed = true; stirred = true; webkit_web_view_stop_loading(p->web); }
            g_free(text);
        }
    } else {
        struct stat st;
        if (fstat(fd, &st) == 0) length = st.st_size;
        body = g_unix_input_stream_new(fd, TRUE);
    }
    if (body == NULL) { refuse(r); return; }
    g_autoptr(WebKitURISchemeResponse) res = webkit_uri_scheme_response_new(body, length);
    SoupMessageHeaders *h = soup_message_headers_new(SOUP_MESSAGE_HEADERS_RESPONSE);
    g_auto(GStrv) lines = g_strsplit(headers, "\r\n", -1);
    for (char **l = lines; *l != NULL; l++) {
        char *colon = strchr(*l, ':');
        if (colon == NULL) continue;
        *colon = '\0';
        soup_message_headers_append(h, *l, g_strchug(colon + 1));
    }
    const char *type = soup_message_headers_get_content_type(h, NULL);
    webkit_uri_scheme_response_set_content_type(res, type != NULL ? type : "application/octet-stream");
    webkit_uri_scheme_response_set_http_headers(res, h);
    webkit_uri_scheme_response_set_status(res, 200u, NULL);
    webkit_uri_scheme_request_finish_with_response(r, res);
}

// Everything the page asks for passes here, also what the proxy that isn't there then stops.
static void on_resource(WebKitWebView *web, WebKitWebResource *res, WebKitURIRequest *r, gpointer unused) {
    (void)res; (void)unused;
    Page *p = page_of(web);
    const char *url = webkit_uri_request_get_uri(r);
    if (p == NULL || url == NULL || g_str_has_prefix(url, SCHEME)) return;
    g_autofree char *out = NULL;
    if (ask(p, PV_ASK_REQUEST, p->allowed ? 1u : 0u, url, p->file, &out) == PV_WANTS_WEB) add_site(p, out);
}

// Keeps a link or file the user went for. Returns whether the page may go there itself.
static bool follow(Page *p, uint32_t about, uint32_t flags, const char *url) {
    g_autofree char *out = NULL;
    uint32_t answer = ask(p, about, flags, url, p->file, &out);
    if (answer == PV_LINK) { put(p->links, out); stirred = true; }
    if (answer == PV_FILE) {
        int fd = open_file(p, out, false, NULL);
        if (fd >= 0) { close(fd); put(p->files, out); stirred = true; }
    }
    return answer == PV_PASS;
}

static gboolean on_policy(WebKitWebView *web, WebKitPolicyDecision *d, WebKitPolicyDecisionType type, gpointer unused) {
    (void)unused;
    Page *p = page_of(web);
    bool pass = false;
    if (p != NULL && type == WEBKIT_POLICY_DECISION_TYPE_RESPONSE) {
        WebKitResponsePolicyDecision *r = WEBKIT_RESPONSE_POLICY_DECISION(d);
        const char *url = webkit_uri_request_get_uri(webkit_response_policy_decision_get_request(r));
        // Nothing is downloaded, and a page can't put another in its own place.
        pass = webkit_response_policy_decision_is_mime_type_supported(r) && (!webkit_response_policy_decision_is_main_frame_main_resource(r) || ask(p, PV_ASK_LEAVE, 0u, url, p->file, NULL) == PV_PASS);
    } else if (p != NULL) {
        WebKitNavigationAction *a = webkit_navigation_policy_decision_get_navigation_action(WEBKIT_NAVIGATION_POLICY_DECISION(d));
        const char *url = webkit_uri_request_get_uri(webkit_navigation_action_get_request(a));
        bool user = webkit_navigation_action_is_user_gesture(a);
        if (type == WEBKIT_POLICY_DECISION_TYPE_NEW_WINDOW_ACTION) (void)follow(p, PV_ASK_LINK, user ? 2u : 0u, url);
        // WebKit doesn't say whether a frame goes there. What the user didn't ask for is taken as one's,
        // and the answer above keeps it out of the page's own place.
        else pass = follow(p, PV_ASK_LEAVE, user ? 2u : 0u, url) || (!user && ask(p, PV_ASK_LEAVE, 1u, url, p->file, NULL) == PV_PASS);
    }
    if (pass) webkit_policy_decision_use(d); else webkit_policy_decision_ignore(d);
    return TRUE;
}

static void on_tall(GObject *web, GAsyncResult *r, gpointer finish) {
    JSCValue *v = ((JSCValue *(*)(WebKitWebView *, GAsyncResult *, GError **))finish)(WEBKIT_WEB_VIEW(web), r, NULL);
    double n = v != NULL ? jsc_value_to_double(v) : 1.0;
    if (v != NULL) g_object_unref(v);
    Page *p = page_of(WEBKIT_WEB_VIEW(web));
    if (p != NULL) p->tall = n >= 1.0 && n < 1.0e7 ? n : 1.0;
    stirred = true;
}

// WebKitGTK before 2.40 has no such call.
static void measure(Page *p) {
    typedef void (*Ask)(WebKitWebView *, const char *, gssize, const char *, const char *, GCancellable *, GAsyncReadyCallback, gpointer);
    Ask ask_page = (Ask)dlsym(RTLD_DEFAULT, "webkit_web_view_evaluate_javascript");
    void *finish = dlsym(RTLD_DEFAULT, "webkit_web_view_evaluate_javascript_finish");
    p->tall = ask_page != NULL && finish != NULL ? 0.0 : 1.0;
    if (p->tall == 0.0) ask_page(p->web, "(b=>!b?1:!b.innerText.trim()&&!b.querySelector('img,svg,canvas,video,iframe,input,button')?2:Math.max(b.offsetHeight,3))(document.body)", -1, NULL, NULL, NULL, on_tall, finish);
}

static void on_answer(GObject *web, GAsyncResult *r, gpointer finish) {
    JSCValue *v = ((JSCValue *(*)(WebKitWebView *, GAsyncResult *, GError **))finish)(WEBKIT_WEB_VIEW(web), r, NULL);
    Page *p = page_of(WEBKIT_WEB_VIEW(web));
    g_autofree char *s = v != NULL ? jsc_value_to_string(v) : NULL;
    if (v != NULL) g_object_unref(v);
    glong n = 0;
    g_autofree gunichar2 *w = s != NULL ? g_utf8_to_utf16(s, -1, NULL, &n, NULL) : NULL;
    if (p == NULL) return;
    g_array_set_size(p->answer, 0u);
    // A space stands for nothing, so that an answer always comes.
    static const gunichar2 none = ' ';
    if (w != NULL && n > 0 && n < LIST_MAX) g_array_append_vals(p->answer, w, (guint)n); else g_array_append_vals(p->answer, &none, 1u);
    stirred = true;
}

uint32_t pv_web_run(uint64_t handle, const uint16_t *script, size_t script_n, uint32_t keep) {
    typedef void (*Ask)(WebKitWebView *, const char *, gssize, const char *, const char *, GCancellable *, GAsyncReadyCallback, gpointer);
    PAGE(p, handle);
    if (p->web == NULL || !p->ready || script_n == 0u || script[script_n - 1u] != 0u) return NOT_READY;
    Ask ask_page = (Ask)dlsym(RTLD_DEFAULT, "webkit_web_view_evaluate_javascript");
    void *finish = dlsym(RTLD_DEFAULT, "webkit_web_view_evaluate_javascript_finish");
    if (ask_page == NULL || finish == NULL) return PV_WEB_UNSUPPORTED;
    g_autofree char *s = g_utf16_to_utf8(script, -1, NULL, NULL, NULL);
    if (s == NULL) return WRONG;
    ask_page(p->web, s, -1, NULL, NULL, NULL, keep ? on_answer : NULL, keep ? finish : NULL);
    return 0u;
}

static void on_load(WebKitWebView *web, WebKitLoadEvent e, gpointer unused) {
    (void)unused;
    Page *p = page_of(web);
    if (p == NULL) return;
    stirred = true;
    if (e == WEBKIT_LOAD_STARTED) { p->loading = true; p->fail = PV_FAIL_NONE; p->dialogs = 0u; }
    if (e == WEBKIT_LOAD_COMMITTED) p->ready = true;
    if (e == WEBKIT_LOAD_FINISHED) { p->loading = false; measure(p); }
}

static gboolean on_load_failed(WebKitWebView *web, WebKitLoadEvent e, const char *url, GError *why, gpointer unused) {
    (void)e; (void)unused;
    Page *p = page_of(web);
    // Going somewhere else and not getting there leaves the page as it was.
    if (p != NULL && ask(p, PV_ASK_LEAVE, 0u, url, p->file, NULL) == PV_PASS && !g_error_matches(why, WEBKIT_NETWORK_ERROR, WEBKIT_NETWORK_ERROR_CANCELLED) && why->domain != WEBKIT_POLICY_ERROR && p->fail == PV_FAIL_NONE) fail_page(p, PV_FAIL_LOAD, (uint32_t)why->code);
    return TRUE;
}

static void on_gone(WebKitWebView *web, WebKitWebProcessTerminationReason why, gpointer unused) { (void)unused; Page *p = page_of(web); if (p != NULL) fail_page(p, PV_FAIL_GONE, (uint32_t)why); }

static void end_dialog(Page *p) {
    if (p->dialog == NULL) return;
    WebKitScriptDialog *d = p->dialog;
    p->dialog = NULL;
    webkit_script_dialog_close(d);
    webkit_script_dialog_unref(d);
}

static gboolean on_dialog(WebKitWebView *web, WebKitScriptDialog *d, gpointer unused) {
    (void)unused;
    Page *p = page_of(web);
    // Leaving is up to the user.
    if (webkit_script_dialog_get_dialog_type(d) == WEBKIT_SCRIPT_DIALOG_BEFORE_UNLOAD_CONFIRM) { webkit_script_dialog_confirm_set_confirmed(d, TRUE); return TRUE; }
    if (p == NULL || p->dialog != NULL || !p->visible || p->dialogs >= DIALOGS_MAX) return TRUE;
    p->dialogs++;
    p->dialog = webkit_script_dialog_ref(d);
    stirred = true;
    return TRUE;
}

static gboolean on_permission(WebKitWebView *web, WebKitPermissionRequest *r, gpointer unused) { (void)web; (void)unused; webkit_permission_request_deny(r); return TRUE; }
static gboolean on_sign_in(WebKitWebView *web, WebKitAuthenticationRequest *r, gpointer unused) { (void)web; (void)unused; webkit_authentication_request_cancel(r); return TRUE; }
static gboolean refuse_print(WebKitWebView *web, WebKitPrintOperation *o, gpointer unused) { (void)web; (void)o; (void)unused; return TRUE; }
static gboolean refuse_menu(WebKitWebView *web, WebKitContextMenu *m, GdkEvent *e, WebKitHitTestResult *h, gpointer unused) { (void)web; (void)m; (void)e; (void)h; (void)unused; return TRUE; }
static gboolean refuse_full(WebKitWebView *web, gpointer unused) { (void)web; (void)unused; return TRUE; }
static void on_download(WebKitWebContext *c, WebKitDownload *d, gpointer unused) { (void)c; (void)unused; webkit_download_cancel(d); }

static void on_counted(WebKitFindController *f, guint n, gpointer web) { (void)f; Page *p = page_of(web); if (p != NULL) { p->matches = n; if (p->match_at > n) p->match_at = n; stirred = true; } }
static void on_not_found(WebKitFindController *f, gpointer web) { on_counted(f, 0u, web); }

// ---- the keyboard and mouse ----

static Display *display(void) { return gdk_x11_get_default_xdisplay(); }

static void give_keys(Page *p, bool to_page) {
    if (!p->up || p->focused == to_page) return;
    p->focused = to_page;
    held = 0u;
    gdk_x11_display_error_trap_push(gdk_display_get_default());
    XSetInputFocus(display(), to_page ? gdk_x11_window_get_xid(gtk_widget_get_window(p->window)) : parent, RevertToParent, CurrentTime);
    gdk_x11_display_error_trap_pop_ignored(gdk_display_get_default());
    if (to_page) gtk_widget_grab_focus(GTK_WIDGET(p->web));
    XFlush(display());
    stirred = true;
}

// Windows' number for a key.
static uint32_t key_number(guint v) {
    v = gdk_keyval_to_upper(v);
    if ((v >= 'A' && v <= 'Z') || (v >= '0' && v <= '9')) return v;
    if (v >= GDK_KEY_F1 && v <= GDK_KEY_F24) return 112u + (v - GDK_KEY_F1);
    if (v >= GDK_KEY_KP_0 && v <= GDK_KEY_KP_9) return 96u + (v - GDK_KEY_KP_0);
    switch (v) {
        case GDK_KEY_BackSpace: return 8u;
        case GDK_KEY_Tab: case GDK_KEY_ISO_Left_Tab: return 9u;
        case GDK_KEY_Return: case GDK_KEY_KP_Enter: return 13u;
        case GDK_KEY_Shift_L: case GDK_KEY_Shift_R: return 16u;
        case GDK_KEY_Control_L: case GDK_KEY_Control_R: return 17u;
        case GDK_KEY_Alt_L: case GDK_KEY_Alt_R: return 18u;
        case GDK_KEY_Super_L: case GDK_KEY_Super_R: return 91u;
        case GDK_KEY_Escape: return 27u;
        case GDK_KEY_space: return 32u;
        case GDK_KEY_Page_Up: return 33u;
        case GDK_KEY_Page_Down: return 34u;
        case GDK_KEY_End: return 35u;
        case GDK_KEY_Home: return 36u;
        case GDK_KEY_Left: return 37u;
        case GDK_KEY_Up: return 38u;
        case GDK_KEY_Right: return 39u;
        case GDK_KEY_Down: return 40u;
        case GDK_KEY_Insert: return 45u;
        case GDK_KEY_Delete: return 46u;
        case GDK_KEY_plus: case GDK_KEY_equal: return 187u;
        case GDK_KEY_comma: return 188u;
        case GDK_KEY_minus: return 189u;
        case GDK_KEY_period: return 190u;
        default: return 0u;
    }
}

// On a keyboard for another script, a shortcut's key is the Latin one at that place.
static uint32_t shortcut_number(const GdkEventKey *e) {
    // From the 1 to the M, by X's numbers.
    static const char at[] = "1234567890\0\0\0\0QWERTYUIOP\0\0\0\0ASDFGHJKL\0\0\0\0\0ZXCVBNM";
    uint32_t key = key_number(e->keyval), k = e->hardware_keycode;
    if (key != 0u || (e->state & (GDK_CONTROL_MASK | GDK_MOD1_MASK)) == 0u || gdk_keyval_to_unicode(e->keyval) == 0u) return key;
    if (k >= 10u && k - 10u < sizeof at - 1u && at[k - 10u] != 0) return (uint32_t)at[k - 10u];
    return k == 59u ? 188u : 0u;
}

static gboolean on_key(GtkWidget *w, GdkEventKey *e, gpointer web) {
    (void)w;
    Page *p = page_of(web);
    if (p == NULL) return FALSE;
    if (!p->focused) {
        // X gives a key to what's under the mouse when that's inside the window with the keyboard.
        XKeyEvent k = { .type = e->type == GDK_KEY_PRESS ? KeyPress : KeyRelease, .display = display(), .window = parent, .root = DefaultRootWindow(display()), .time = e->time, .state = e->state & 0xFFu, .keycode = e->hardware_keycode, .same_screen = True };
        XSendEvent(display(), parent, False, k.type == KeyPress ? KeyPressMask : KeyReleaseMask, (XEvent *)&k);
        XFlush(display());
        return TRUE;
    }
    // Held, a key is let go and pressed again in the same moment.
    if (e->type != GDK_KEY_PRESS) { if (held == e->hardware_keycode) let_go = e->time; return FALSE; }
    bool again = held == e->hardware_keycode && (let_go == 0u || let_go == e->time);
    held = e->hardware_keycode; let_go = 0u;
    uint32_t key = shortcut_number(e), mods = (e->state & GDK_CONTROL_MASK ? 1u : 0u) | (e->state & GDK_SHIFT_MASK ? 2u : 0u) | (e->state & GDK_MOD1_MASK ? 4u : 0u) | (e->state & GDK_MOD4_MASK ? 8u : 0u);
    uint32_t answer = key != 0u ? ask(p, PV_ASK_KEY, key | mods << 16, NULL, p->file, NULL) : 0u;
    if ((answer & 1u) != 0u && p->keys->len < 256u) {
        uint16_t pair[2] = { (uint16_t)key, (uint16_t)(mods | (again ? 16u : 0u)) };
        g_array_append_vals(p->keys, pair, 2u);
        stirred = true;
    }
    return (answer & 2u) != 0u;
}

static gboolean on_press(GtkWidget *w, GdkEventButton *e, gpointer unused) { (void)e; (void)unused; Page *p = page_of(w); if (p != NULL) give_keys(p, true); return FALSE; }

static gboolean on_focus_out(GtkWidget *w, GdkEventFocus *e, gpointer web) { (void)w; (void)e; held = 0u; Page *p = page_of(web); if (p != NULL) { p->focused = false; stirred = true; } return FALSE; }

static gboolean on_wheel(GtkWidget *w, GdkEventScroll *e, gpointer unused) {
    (void)unused;
    // Ctrl and the wheel would only scroll.
    if (page_of(w) == NULL || (e->state & GDK_CONTROL_MASK) == 0) return FALSE;
    return TRUE;
}

// ---- starting and stopping ----

static void stop(Page *p) {
    end_dialog(p);
    if (p->focused) give_keys(p, false);
    WebKitWebView *web = p->web;
    p->web = NULL;
    if (web != NULL) { webkit_web_view_stop_loading(web); webkit_web_view_terminate_web_process(web); }
    if (p->window != NULL) gtk_widget_destroy(p->window);
    if (web != NULL) g_object_unref(web);
    p->window = NULL;
    g_clear_pointer(&p->term, g_free);
    p->matches = p->match_at = 0u;
    g_array_set_size(p->sites, 0u);
    p->up = p->ready = p->loading = p->focused = false;
    p->pdf = PV_PDF_NONE;
    p->fail = PV_FAIL_NONE;
}

// Whether the browser's own processes can be kept to themselves here.
static bool can_box(void) {
    static int can;
    if (can == 0) {
        char *args[] = { "bwrap", "--unshare-all", "--ro-bind", "/", "/", "true", NULL };
        int status = 1;
        can = g_spawn_sync(NULL, args, NULL, G_SPAWN_SEARCH_PATH | G_SPAWN_STDOUT_TO_DEV_NULL | G_SPAWN_STDERR_TO_DEV_NULL, NULL, NULL, NULL, NULL, &status, NULL) && status == 0 ? 1 : 2;
    }
    return can == 1;
}

// A box with round corners, a row at a time where it's round.
static void cut(cairo_region_t *from, int x, int y, int w, int h) {
    const int r = (int)lround(round_by);
    for (int i = 0; i < r && i < h / 2; i++) {
        double up = r - i - 0.5;
        int in = r - (int)lround(sqrt((double)r * r - up * up));
        cairo_rectangle_int_t a = { x + in, y + i, w - 2 * in, 1 }, b = { x + in, y + h - 1 - i, w - 2 * in, 1 };
        cairo_region_subtract_rectangle(from, &a);
        cairo_region_subtract_rectangle(from, &b);
    }
    if (h > 2 * r) { cairo_rectangle_int_t mid = { x, y + r, w, h - 2 * r }; cairo_region_subtract_rectangle(from, &mid); }
}

// Leaves out what floats over the page.
static void cut_holes(Page *p) {
    if (!p->up) return;
    cairo_region_t *shape = NULL;
    if (p->holes_n > 0u) {
        cairo_rectangle_int_t all = { 0, 0, p->w, p->h };
        shape = cairo_region_create_rectangle(&all);
        for (size_t i = 0u; i < p->holes_n; i += 4u) cut(shape, p->holes[i] - p->x, p->holes[i + 1u] - p->y, p->holes[i + 2u], p->holes[i + 3u]);
    }
    gdk_window_shape_combine_region(gtk_widget_get_window(p->window), shape, 0, 0);
    if (shape != NULL) cairo_region_destroy(shape);
    // Where a hole was stays grey until the page is drawn there again.
    gtk_widget_queue_draw(GTK_WIDGET(p->web));
    // What was under the page there is long gone, so Paperview draws it again.
    XClearArea(display(), parent, 0, 0, 0, 0, True);
    XFlush(display());
}

// Puts the page's window inside Paperview's, once there is one.
static void settle(Page *p) {
    if (p->window == NULL || parent == 0 || !p->visible) return;
    GdkWindow *w;
    bool fresh = !p->up;
    gdk_x11_display_error_trap_push(gdk_display_get_default());
    if (fresh) {
        gtk_widget_realize(p->window);
        w = gtk_widget_get_window(p->window);
        XReparentWindow(display(), gdk_x11_window_get_xid(w), parent, p->x, p->y);
        p->up = true;
    }
    w = gtk_widget_get_window(p->window);
    gtk_window_resize(GTK_WINDOW(p->window), MAX(p->w, 1), MAX(p->h, 1));
    gdk_window_move_resize(w, p->x, p->y, MAX(p->w, 1), MAX(p->h, 1));
    gtk_widget_show_all(p->window);
    if (fresh && p->holes_n > 0u) cut_holes(p);
    XFlush(display());
    gdk_x11_display_error_trap_pop_ignored(gdk_display_get_default());
}

static void start(Page *p) {
    stop(p);
    p->loading = true;
    // Nothing is kept: it's all in memory, and each page has a browser of its own.
    g_autoptr(WebKitWebsiteDataManager) data = webkit_website_data_manager_new_ephemeral();
    if (!p->allowed) {
        // Everything goes to a proxy that isn't there, names too. That also stops what isn't asked about.
        WebKitNetworkProxySettings *nowhere = webkit_network_proxy_settings_new("http://127.0.0.1:9", NULL);
        webkit_website_data_manager_set_network_proxy_settings(data, WEBKIT_NETWORK_PROXY_MODE_CUSTOM, nowhere);
        webkit_network_proxy_settings_free(nowhere);
    }
    webkit_website_data_manager_set_tls_errors_policy(data, WEBKIT_TLS_ERRORS_POLICY_FAIL);
    g_autoptr(WebKitWebContext) context = webkit_web_context_new_with_website_data_manager(data);
    webkit_web_context_set_cache_model(context, WEBKIT_CACHE_MODEL_DOCUMENT_VIEWER);
    if (can_box()) webkit_web_context_set_sandbox_enabled(context, TRUE);
    webkit_web_context_register_uri_scheme(context, SCHEME, on_request, NULL, NULL);
    webkit_security_manager_register_uri_scheme_as_secure(webkit_web_context_get_security_manager(context), SCHEME);
    g_signal_connect(context, "download-started", G_CALLBACK(on_download), NULL);

    g_autoptr(WebKitUserContentManager) own = webkit_user_content_manager_new();
    WebKitUserScript *script = webkit_user_script_new(p->script, WEBKIT_USER_CONTENT_INJECT_ALL_FRAMES, WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_START, NULL, NULL);
    webkit_user_content_manager_add_script(own, script);
    webkit_user_script_unref(script);
    g_autoptr(WebKitSettings) set = webkit_settings_new_with_settings(
        "enable-developer-extras", FALSE, "enable-webrtc", FALSE, "enable-page-cache", FALSE,
        "enable-back-forward-navigation-gestures", FALSE, "javascript-can-open-windows-automatically", FALSE, "allow-file-access-from-file-urls", FALSE,
        "allow-universal-access-from-file-urls", FALSE, "allow-top-navigation-to-data-urls", FALSE, "enable-media-stream", FALSE, "print-backgrounds", TRUE, NULL);
    p->web = g_object_ref_sink(g_object_new(WEBKIT_TYPE_WEB_VIEW, "web-context", context, "user-content-manager", own, "settings", set, NULL));
    webkit_web_view_set_zoom_level(p->web, p->zoom);
    g_signal_connect(p->web, "resource-load-started", G_CALLBACK(on_resource), NULL);
    g_signal_connect(p->web, "decide-policy", G_CALLBACK(on_policy), NULL);
    g_signal_connect(p->web, "load-changed", G_CALLBACK(on_load), NULL);
    g_signal_connect(p->web, "load-failed", G_CALLBACK(on_load_failed), NULL);
    g_signal_connect(p->web, "web-process-terminated", G_CALLBACK(on_gone), NULL);
    g_signal_connect(p->web, "script-dialog", G_CALLBACK(on_dialog), NULL);
    g_signal_connect(p->web, "permission-request", G_CALLBACK(on_permission), NULL);
    g_signal_connect(p->web, "authenticate", G_CALLBACK(on_sign_in), NULL);
    g_signal_connect(p->web, "print", G_CALLBACK(refuse_print), NULL);
    g_signal_connect(p->web, "context-menu", G_CALLBACK(refuse_menu), NULL);
    g_signal_connect(p->web, "enter-fullscreen", G_CALLBACK(refuse_full), NULL);
    g_signal_connect(p->web, "button-press-event", G_CALLBACK(on_press), NULL);
    g_signal_connect(p->web, "scroll-event", G_CALLBACK(on_wheel), NULL);
    WebKitFindController *find = webkit_web_view_get_find_controller(p->web);
    g_signal_connect(find, "counted-matches", G_CALLBACK(on_counted), p->web);
    g_signal_connect(find, "failed-to-find-text", G_CALLBACK(on_not_found), p->web);
    gtk_drag_dest_unset(GTK_WIDGET(p->web));

    p->window = gtk_window_new(GTK_WINDOW_POPUP);
    gtk_container_add(GTK_CONTAINER(p->window), GTK_WIDGET(p->web));
    g_signal_connect(p->window, "key-press-event", G_CALLBACK(on_key), p->web);
    g_signal_connect(p->window, "key-release-event", G_CALLBACK(on_key), p->web);
    g_signal_connect(p->window, "focus-out-event", G_CALLBACK(on_focus_out), p->web);
    webkit_web_view_load_uri(p->web, p->url);
    settle(p);
}

// ---- calls ----

uint32_t pv_web_available(void) {
    if (gtk_there == 0) {
        // The window is an X11 one, and GTK's own idea of the language would change how numbers are written.
        gdk_set_allowed_backends("x11");
        gtk_disable_setlocale();
        g_setenv("GDK_SCALE", "1", TRUE);
        gtk_there = gtk_init_check(NULL, NULL) ? 1 : 2;
        if (gtk_there == 1) {
            int dpi = 0;
            g_object_get(gtk_settings_get_default(), "gtk-xft-dpi", &dpi, NULL);
            if (dpi > 96 * 1024) round_by = 12.0 * MIN(dpi / (96.0 * 1024.0), 4.0);
        }
        // The app says how big a page's letters are.
        if (gtk_there == 1) g_object_set(gtk_settings_get_default(), "gtk-xft-dpi", 96 * 1024, NULL);
    }
    return gtk_there == 1 ? 0u : NO_FILE;
}

void lib_pv_web_parent(uint32_t window) {
    if (window == 0u || window == parent) return;
    parent = window;
    for (int i = 0; i < PAGES; i++) if (pages[i].used) settle(&pages[i]);
}

uint32_t pv_web_open(uint64_t window, const uint16_t *file, size_t file_n, const uint16_t *url, size_t url_n, pv_web_rule rule, uint64_t *handle) {
    (void)window;
    NEED(file != NULL && url != NULL && rule != NULL && handle != NULL);
    *handle = 0u;
    if (pv_web_available() != 0u) return PV_WEB_UNSUPPORTED;
    Page *p = NULL;
    for (int i = 0; i < PAGES && p == NULL; i++) if (!pages[i].used) p = &pages[i];
    if (p == NULL) return MANY;
    g_autofree char *path = text8(file, file_n), *dir = g_path_get_dirname(path);
    struct stat st;
    if (stat(path, &st) != 0) return number(errno);
    if (S_ISDIR(st.st_mode)) return FOLDER;
    char *real = realpath(dir, NULL);
    if (real == NULL) return number(errno);
    *p = (Page){ .used = true, .gen = p->gen + 1u, .rule = rule, .zoom = 1.0, .file = g_steal_pointer(&path), .url = text8(url, url_n), .home = strcmp(real, "/") == 0 ? g_strdup("/") : g_strconcat(real, "/", NULL) };
    free(real);
    p->sites = g_array_new(FALSE, FALSE, 2u); p->links = g_array_new(FALSE, FALSE, 2u); p->files = g_array_new(FALSE, FALSE, 2u); p->keys = g_array_new(FALSE, FALSE, 2u); p->answer = g_array_new(FALSE, FALSE, 2u);
    *handle = handle_of(p);
    return 0u;
}

uint32_t pv_web_start(uint64_t handle, uint32_t allowed, const uint16_t *args, size_t args_n, const uint16_t *script, size_t script_n) {
    (void)args; (void)args_n;
    PAGE(p, handle);
    g_free(p->script);
    p->script = text8(script, script_n);
    if (allowed == 0u) forget_served(p);
    p->allowed = allowed != 0u;
    p->changed = false;
    start(p);
    return 0u;
}

uint32_t pv_web_close(uint64_t handle) {
    PAGE(p, handle);
    stop(p);
    g_free(p->file); g_free(p->url); g_free(p->script); g_free(p->home); g_free(p->draft);
    g_array_unref(p->sites); g_array_unref(p->links); g_array_unref(p->files); g_array_unref(p->keys); g_array_unref(p->answer);
    forget_served(p);
    *p = (Page){ .gen = p->gen };
    return 0u;
}

void pv_web_end(void) {
    for (int i = 0; i < PAGES; i++) if (pages[i].used) (void)pv_web_close(handle_of(&pages[i]));
    if (gtk_there == 1) while (g_main_context_iteration(NULL, FALSE)) {}
}

void pv_web_begin(uint64_t handle) { if (find_page(handle) != NULL) while (g_main_context_iteration(NULL, FALSE)) {} }

uint32_t pv_web_place(uint64_t handle, int32_t x, int32_t y, uint32_t w, uint32_t h, uint32_t visible) {
    NEED(w <= 32767u && h <= 32767u);
    PAGE(p, handle);
    p->x = x; p->y = y; p->w = (int)w; p->h = (int)h;
    bool shown = visible != 0u;
    if (!shown && p->visible && p->window != NULL) { if (p->focused) give_keys(p, false); gtk_widget_hide(p->window); XFlush(display()); }
    p->visible = shown;
    settle(p);
    return 0u;
}

uint32_t pv_web_holes(uint64_t handle, const int32_t *at, size_t n) {
    PAGE(p, handle);
    p->holes_n = MIN(n / 4u, MAX_HOLES) * 4u;
    if (p->holes_n > 0u) memcpy(p->holes, at, p->holes_n * sizeof *at);
    cut_holes(p);
    return 0u;
}

uint32_t pv_web_do(uint64_t handle, uint32_t what, double value) {
    PAGE(p, handle);
    if (what == PV_ZOOM) p->zoom = value;
    if (what == PV_RELOAD && (p->web == NULL || p->fail == PV_FAIL_GONE)) { start(p); return 0u; }
    if (p->web == NULL) return 0u;
    switch (what) {
        case PV_RELOAD: p->loading = true; webkit_web_view_load_uri(p->web, p->url); return 0u;
        case PV_ZOOM: webkit_web_view_set_zoom_level(p->web, value); return 0u;
        case PV_BLUR: give_keys(p, false); return 0u;
        case PV_MEASURE: measure(p); return 0u;
        case PV_STOP_FIND:
            g_clear_pointer(&p->term, g_free);
            p->matches = p->match_at = 0u;
            webkit_find_controller_search_finish(webkit_web_view_get_find_controller(p->web));
            return 0u;
        default: return WRONG;
    }
}

// Shows `text` in place of the file, scrolled to where the page was.
uint32_t pv_web_draft(uint64_t handle, const uint8_t *text, size_t n) {
    PAGE(p, handle);
    g_free(p->draft);
    p->draft = g_strndup((const char *)text, n);
    p->draft_n = strlen(p->draft);
    if (p->web == NULL) return 0u;
    p->loading = true;
    webkit_web_view_reload(p->web);
    return 0u;
}

uint32_t pv_web_find(uint64_t handle, const uint16_t *text, size_t text_n, uint32_t forward) {
    PAGE(p, handle);
    if (p->web == NULL || !p->ready) return NOT_READY;
    WebKitFindController *f = webkit_web_view_get_find_controller(p->web);
    g_autofree char *t = text8(text, text_n);
    if (p->term != NULL && strcmp(p->term, t) == 0) {
        if (p->matches == 0u) return 0u;
        p->match_at = forward ? p->match_at % p->matches + 1u : p->match_at > 1u ? p->match_at - 1u : p->matches;
        if (forward) webkit_find_controller_search_next(f); else webkit_find_controller_search_previous(f);
        return 0u;
    }
    g_free(p->term);
    p->term = g_steal_pointer(&t);
    p->matches = 0u;
    p->match_at = 1u;
    guint how = WEBKIT_FIND_OPTIONS_CASE_INSENSITIVE | WEBKIT_FIND_OPTIONS_WRAP_AROUND;
    webkit_find_controller_search(f, p->term, how, 10000u);
    webkit_find_controller_count_matches(f, p->term, how, 10000u);
    return 0u;
}

uint32_t pv_web_answer(uint64_t handle, uint32_t accept, const uint16_t *text, size_t text_n) {
    PAGE(p, handle);
    if (p->dialog == NULL) return 0u;
    WebKitScriptDialogType type = webkit_script_dialog_get_dialog_type(p->dialog);
    g_autofree char *t = text8(text, text_n);
    if (type == WEBKIT_SCRIPT_DIALOG_CONFIRM) webkit_script_dialog_confirm_set_confirmed(p->dialog, accept != 0u);
    if (type == WEBKIT_SCRIPT_DIALOG_PROMPT && accept != 0u) webkit_script_dialog_prompt_set_text(p->dialog, t);
    end_dialog(p);
    return 0u;
}

static void on_pdf_failed(WebKitPrintOperation *o, GError *e, gpointer web) {
    (void)o;
    Page *p = page_of(web);
    if (p == NULL) return;
    p->pdf = PV_PDF_FAILED;
    p->pdf_code = g_error_matches(e, G_IO_ERROR, G_IO_ERROR_PERMISSION_DENIED) ? DENIED : g_error_matches(e, G_IO_ERROR, G_IO_ERROR_NOT_FOUND) ? NO_FILE : OTHER;
    stirred = true;
}
static void on_pdf(WebKitPrintOperation *o, gpointer web) { Page *p = page_of(web); if (p != NULL && p->pdf == PV_PDF_WRITING) p->pdf = PV_PDF_DONE; stirred = true; g_object_unref(o); }

static gboolean is_file_printer(GtkPrinter *it, gpointer out) {
    if (!gtk_printer_is_virtual(it) || !gtk_printer_accepts_pdf(it)) return FALSE;
    *(char **)out = g_strdup(gtk_printer_get_name(it));
    return TRUE;
}

uint32_t pv_web_pdf(uint64_t handle, const uint16_t *path, size_t path_n) {
    PAGE(p, handle);
    if (p->web == NULL || !p->ready) return NOT_READY;
    if (p->pdf == PV_PDF_WRITING) return BUSY;
    g_autofree char *to = text8(path, path_n), *uri = g_filename_to_uri(to, NULL, NULL), *printer = NULL;
    if (uri == NULL) return WRONG;
    gtk_enumerate_printers(is_file_printer, &printer, NULL, TRUE);
    if (printer == NULL) return OTHER;
    g_autoptr(GtkPrintSettings) set = gtk_print_settings_new();
    gtk_print_settings_set_printer(set, printer);
    gtk_print_settings_set(set, GTK_PRINT_SETTINGS_OUTPUT_FILE_FORMAT, "pdf");
    gtk_print_settings_set(set, GTK_PRINT_SETTINGS_OUTPUT_URI, uri);
    // Letter where they use it, A4 elsewhere.
    const char *where = g_getenv("LC_ALL");
    if (where == NULL || *where == '\0') where = g_getenv("LC_PAPER");
    if (where == NULL || *where == '\0') where = g_getenv("LANG");
    bool letter = where != NULL && (strstr(where, "_US") != NULL || strstr(where, "_CA") != NULL || strstr(where, "_MX") != NULL);
    g_autoptr(GtkPageSetup) page = gtk_page_setup_new();
    GtkPaperSize *size = gtk_paper_size_new(letter ? GTK_PAPER_NAME_LETTER : GTK_PAPER_NAME_A4);
    gtk_page_setup_set_paper_size(page, size);
    gtk_paper_size_free(size);
    gtk_page_setup_set_top_margin(page, 10.0, GTK_UNIT_MM); gtk_page_setup_set_bottom_margin(page, 10.0, GTK_UNIT_MM);
    gtk_page_setup_set_left_margin(page, 10.0, GTK_UNIT_MM); gtk_page_setup_set_right_margin(page, 10.0, GTK_UNIT_MM);
    WebKitPrintOperation *o = webkit_print_operation_new(p->web);
    webkit_print_operation_set_print_settings(o, set);
    webkit_print_operation_set_page_setup(o, page);
    g_signal_connect(o, "failed", G_CALLBACK(on_pdf_failed), p->web);
    g_signal_connect(o, "finished", G_CALLBACK(on_pdf), p->web);
    p->pdf = PV_PDF_WRITING;
    p->pdf_code = 0u;
    webkit_print_operation_print(o);
    return 0u;
}

uint32_t pv_web_state(uint64_t handle, double *out, size_t out_n) {
    NEED(out != NULL && out_n == PV_STATE_COUNT);
    PAGE(p, handle);
    memset(out, 0, out_n * sizeof(double));
    out[PV_FAIL] = p->fail;
    out[PV_FAIL_CODE] = p->fail_code;
    out[PV_CHANGED] = p->changed;
    out[PV_PDF] = p->pdf;
    out[PV_PDF_CODE] = p->pdf_code;
    out[PV_TALL] = p->tall;
    out[PV_MATCHES] = p->matches;
    out[PV_MATCH_AT] = p->match_at;
    if (p->web == NULL) return 0u;
    if (p->dialog != NULL) switch (webkit_script_dialog_get_dialog_type(p->dialog)) {
        case WEBKIT_SCRIPT_DIALOG_ALERT: out[PV_DIALOG] = 1.0; break;
        case WEBKIT_SCRIPT_DIALOG_CONFIRM: out[PV_DIALOG] = 2.0; break;
        default: out[PV_DIALOG] = 3.0; break;
    }
    return 0u;
}

static GArray *list_of(const Page *p, uint32_t which) { return which == PV_SITES ? p->sites : which == PV_LINKS ? p->links : which == PV_FILES ? p->files : which == PV_KEYS ? p->keys : which == PV_ANSWER ? p->answer : NULL; }

uint64_t pv_web_text_len(uint64_t handle, uint32_t which) {
    Page *p = find_page(handle);
    if (p == NULL) return 0u;
    GArray *t = list_of(p, which);
    return t != NULL ? t->len : LIVE_MAX;
}

uint64_t pv_web_text(uint64_t handle, uint32_t which, uint16_t *out, size_t out_n) {
    Page *p = find_page(handle);
    if (p == NULL || out == NULL) return 0u;
    GArray *t = list_of(p, which);
    if (t != NULL) {
        size_t n = t->len;
        if (n > out_n) return 0u;
        if (n > 0u) memcpy(out, t->data, n * 2u);
        if (which != PV_SITES) g_array_set_size(t, 0u);
        return n;
    }
    const char *s = NULL;
    if (p->dialog != NULL && which == PV_MESSAGE) s = webkit_script_dialog_get_message(p->dialog);
    if (p->dialog != NULL && which == PV_PROMPT && webkit_script_dialog_get_dialog_type(p->dialog) == WEBKIT_SCRIPT_DIALOG_PROMPT) s = webkit_script_dialog_prompt_get_default_text(p->dialog);
    glong n = 0;
    g_autofree gunichar2 *w = s != NULL ? g_utf8_to_utf16(s, -1, NULL, &n, NULL) : NULL;
    if (w == NULL) return 0u;
    if ((size_t)n > out_n) n = (glong)out_n;
    memcpy(out, w, (size_t)n * 2u);
    return (uint64_t)n;
}

// Waits for the window's own events as poll does, and lets the pages go on meanwhile. Ends early when one
// of them has something to say.
int lib_pv_web_wait(struct pollfd *fds, unsigned long n, int timeout) {
    GMainContext *c = g_main_context_default();
    gint64 until = timeout < 0 ? G_MAXINT64 : g_get_monotonic_time() + (gint64)timeout * 1000;
    if (!g_main_context_acquire(c)) return poll(fds, n, timeout);
    int got = 0;
    for (;;) {
        gint first = 0, wait = -1;
        static GPollFD all[256];
        for (unsigned long i = 0u; i < n; i++) all[i] = (GPollFD){ fds[i].fd, (gushort)fds[i].events, 0 };
        gboolean due = g_main_context_prepare(c, &first);
        gint more = g_main_context_query(c, first, &wait, all + n, (gint)(256u - n));
        if (more > (gint)(256u - n)) more = (gint)(256u - n);
        gint64 left = until == G_MAXINT64 ? -1 : MAX(until - g_get_monotonic_time(), 0) / 1000;
        gint t = due ? 0 : wait < 0 ? (gint)left : left < 0 ? wait : (gint)MIN(left, wait);
        (void)g_poll(all, (guint)(n + (unsigned long)more), t);
        got = 0;
        for (unsigned long i = 0u; i < n; i++) { fds[i].revents = (short)all[i].revents; got += all[i].revents != 0u; }
        if (g_main_context_check(c, first, all + n, more)) g_main_context_dispatch(c);
        if (got > 0 || stirred || (until != G_MAXINT64 && g_get_monotonic_time() >= until)) break;
    }
    stirred = false;
    g_main_context_release(c);
    return got;
}
