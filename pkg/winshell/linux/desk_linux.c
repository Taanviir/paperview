// What Paperview asks of a Linux desktop: portals for dialogs and printing, GLib for files, and XCB for
// what the toolkit leaves out of its window.
#define _GNU_SOURCE
#include "../desk_abi.h"

#include <errno.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>

#if __has_include(<xcb/xcb.h>) && __has_include(<gio/gio.h>) && __has_include(<fontconfig/fontconfig.h>) && __has_include(<gdk-pixbuf/gdk-pixbuf.h>)
#include <fcntl.h>
#include <fontconfig/fontconfig.h>
#include <ftw.h>
#include <gdk-pixbuf/gdk-pixbuf.h>
#include <gio/gio.h>
#include <gio/gunixfdlist.h>
#include <poll.h>
#include <pthread.h>
#include <signal.h>
#include <stdio.h>
#include <sys/file.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <sys/un.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>
#include <xcb/xcb.h>

// Links a library only where its headers were found.
#define NEEDS(lib) __asm__(".section .deplibs,\"MS\",%0x6fff4c04,1\n.asciz \"" lib "\"\n.previous")
NEEDS("glib-2.0"); NEEDS("gobject-2.0"); NEEDS("gio-2.0"); NEEDS("gdk_pixbuf-2.0"); NEEDS("fontconfig"); NEEDS("xcb");

#ifndef RENAME_NOREPLACE
#define RENAME_NOREPLACE 1
#endif
#define PORTAL "org.freedesktop.portal.Desktop"
#define PORTAL_PATH "/org/freedesktop/portal/desktop"
#define QUEUE 32

typedef struct { char *s; size_t n, cap; } Buf;

static void put(Buf *b, const void *s, size_t n) {
    if (b->n + n + 1u > b->cap) {
        size_t cap = (b->n + n + 1u) * 2u;
        char *next = realloc(b->s, cap);
        if (next == NULL) return;
        b->s = next;
        b->cap = cap;
    }
    if (n > 0u) memcpy(b->s + b->n, s, n);
    b->n += n;
}
static void put_text(Buf *b, const char *s) { put(b, s, strlen(s) + 1u); }
static void drop(Buf *b) { free(b->s); *b = (Buf){ 0 }; }

static _Thread_local Buf t_answer;
static pthread_mutex_t g_lock = PTHREAD_MUTEX_INITIALIZER;

uint64_t pv_lx_answer(uint8_t *out, size_t cap) {
    size_t n = t_answer.n;
    if (cap >= n && n > 0u && out != NULL) { memcpy(out, t_answer.s, n); drop(&t_answer); }
    return n;
}

static char *text(const uint8_t *s, size_t n) {
    char *t = malloc(n + 1u);
    if (t != NULL) { if (n > 0u) memcpy(t, s, n); t[n] = 0; }
    return t;
}

uint32_t pv_lx_window(void);

// ---- dialogs ----

static struct { int state; Buf answer; } g_ask;
// `over` is the window the dialog belongs to.
typedef struct { uint32_t what, many; char *title, *folder, *name, *exts, over[24]; } Ask;
typedef struct { GMainLoop *loop; GVariant *got; uint32_t how; } Reply;

static void on_reply(GDBusConnection *c, const char *from, const char *path, const char *face, const char *name, GVariant *v, void *arg) {
    (void)c; (void)from; (void)path; (void)face; (void)name;
    Reply *r = arg;
    g_variant_get(v, "(u@a{sv})", &r->how, &r->got);
    g_main_loop_quit(r->loop);
}

// Asks a portal and waits for its answer, which comes by a signal. NULL when it was cancelled or there's none;
// `how` is then 1 or 2.
static GVariant *portal(GDBusConnection *c, GMainContext *ctx, const char *face, const char *method, GVariant *args, GUnixFDList *fds, uint32_t *how) {
    Reply r = { .loop = g_main_loop_new(ctx, FALSE), .how = 2u };
    guint sub = g_dbus_connection_signal_subscribe(c, PORTAL, "org.freedesktop.portal.Request", "Response", NULL, NULL, G_DBUS_SIGNAL_FLAGS_NONE, on_reply, &r, NULL);
    GVariant *h = g_dbus_connection_call_with_unix_fd_list_sync(c, PORTAL, PORTAL_PATH, face, method, args, G_VARIANT_TYPE("(o)"), G_DBUS_CALL_FLAGS_NONE, 30000, fds, NULL, NULL, NULL);
    if (h != NULL) { g_variant_unref(h); g_main_loop_run(r.loop); }
    g_dbus_connection_signal_unsubscribe(c, sub);
    g_main_loop_unref(r.loop);
    *how = r.how;
    if (r.how != 0u && r.got != NULL) { g_variant_unref(r.got); r.got = NULL; }
    return r.got;
}

static GVariant *file_answer(const Ask *a, GDBusConnection *c, GMainContext *ctx, uint32_t *how) {
    GVariantBuilder o;
    g_variant_builder_init(&o, G_VARIANT_TYPE_VARDICT);
    if (a->folder[0] != 0) g_variant_builder_add(&o, "{sv}", "current_folder", g_variant_new_bytestring(a->folder));
    if (a->what == 2u) g_variant_builder_add(&o, "{sv}", "current_name", g_variant_new_string(a->name));
    if (a->what == 1u) g_variant_builder_add(&o, "{sv}", "directory", g_variant_new_boolean(TRUE));
    if (a->many) g_variant_builder_add(&o, "{sv}", "multiple", g_variant_new_boolean(TRUE));
    if (a->exts[0] != 0) {
        GVariantBuilder f;
        g_variant_builder_init(&f, G_VARIANT_TYPE("a(us)"));
        g_auto(GStrv) all = g_strsplit(a->exts, " ", -1);
        g_autoptr(GString) label = g_string_new(NULL);
        for (char **e = all; *e != NULL; e++) { g_autofree char *glob = g_strdup_printf("*.%s", *e); g_variant_builder_add(&f, "(us)", 0u, glob); g_string_append_printf(label, "%s*.%s", e == all ? "" : " ", *e); }
        g_variant_builder_add(&o, "{sv}", "filters", g_variant_new_array(G_VARIANT_TYPE("(sa(us))"), (GVariant *[]){ g_variant_new("(sa(us))", label->str, &f) }, 1));
    }
    return portal(c, ctx, "org.freedesktop.portal.FileChooser", a->what == 2u ? "SaveFile" : "OpenFile", g_variant_new("(ssa{sv})", a->over, a->title, &o), NULL, how);
}

// Prints a PDF: the portal shows its dialog, then takes the file.
static GVariant *print_answer(const Ask *a, GDBusConnection *c, GMainContext *ctx, uint32_t *how) {
    GVariantBuilder none, page, o;
    g_variant_builder_init(&none, G_VARIANT_TYPE_VARDICT);
    g_variant_builder_init(&page, G_VARIANT_TYPE_VARDICT);
    g_variant_builder_init(&o, G_VARIANT_TYPE_VARDICT);
    g_autoptr(GVariant) ready = portal(c, ctx, "org.freedesktop.portal.Print", "PreparePrint", g_variant_new("(ssa{sv}a{sv}a{sv})", a->over, a->title, &none, &page, &o), NULL, how);
    if (ready == NULL) return NULL;
    uint32_t token = 0u;
    (void)g_variant_lookup(ready, "token", "u", &token);
    int fd = open(a->name, O_RDONLY | O_CLOEXEC);
    if (fd < 0) { *how = 2u; return NULL; }
    g_autoptr(GUnixFDList) fds = g_unix_fd_list_new_from_array(&fd, 1);
    g_variant_builder_init(&o, G_VARIANT_TYPE_VARDICT);
    g_variant_builder_add(&o, "{sv}", "token", g_variant_new_uint32(token));
    return portal(c, ctx, "org.freedesktop.portal.Print", "Print", g_variant_new("(ssha{sv})", a->over, a->title, 0, &o), fds, how);
}

static void *ask_thread(void *arg) {
    Ask *a = arg;
    GMainContext *ctx = g_main_context_new();
    g_main_context_push_thread_default(ctx);
    g_autofree char *at = g_dbus_address_get_for_bus_sync(G_BUS_TYPE_SESSION, NULL, NULL);
    GDBusConnection *c = at != NULL ? g_dbus_connection_new_for_address_sync(at, G_DBUS_CONNECTION_FLAGS_AUTHENTICATION_CLIENT | G_DBUS_CONNECTION_FLAGS_MESSAGE_BUS_CONNECTION, NULL, NULL, NULL) : NULL;
    uint32_t how = 2u;
    Buf out = { 0 };
    GVariant *got = c == NULL ? NULL : a->what == 3u ? print_answer(a, c, ctx, &how) : file_answer(a, c, ctx, &how);
    if (got != NULL) {
        g_autofree const char **uris = NULL;
        if (g_variant_lookup(got, "uris", "^a&s", &uris)) for (const char **u = uris; *u != NULL; u++) { g_autofree char *p = g_filename_from_uri(*u, NULL, NULL); if (p != NULL) put_text(&out, p); }
        g_variant_unref(got);
    }
    if (c != NULL) { g_dbus_connection_close_sync(c, NULL, NULL); g_object_unref(c); }
    g_main_context_pop_thread_default(ctx);
    g_main_context_unref(ctx);
    pthread_mutex_lock(&g_lock);
    drop(&g_ask.answer);
    g_ask.answer = out;
    g_ask.state = how == 0u ? 2 : how == 1u ? 3 : 4;
    pthread_mutex_unlock(&g_lock);
    free(a->title); free(a->folder); free(a->name); free(a->exts); free(a);
    return NULL;
}

int32_t pv_lx_ask(uint32_t what, const uint8_t *title, size_t title_n, const uint8_t *folder, size_t folder_n, const uint8_t *name, size_t name_n, const uint8_t *exts, size_t exts_n, uint32_t many) {
    pthread_mutex_lock(&g_lock);
    bool busy = g_ask.state == 1;
    if (!busy) g_ask.state = 1;
    pthread_mutex_unlock(&g_lock);
    if (busy) return EBUSY;
    Ask *a = malloc(sizeof *a);
    pthread_t t;
    if (a == NULL) { g_ask.state = 0; return ENOMEM; }
    *a = (Ask){ what, many, text(title, title_n), text(folder, folder_n), text(name, name_n), text(exts, exts_n), "" };
    if (pv_lx_window() != 0u) snprintf(a->over, sizeof a->over, "x11:%x", pv_lx_window());
    if (pthread_create(&t, NULL, ask_thread, a) != 0) { g_ask.state = 0; return EAGAIN; }
    pthread_detach(t);
    return 0;
}

int32_t pv_lx_asked(void) {
    pthread_mutex_lock(&g_lock);
    int state = g_ask.state;
    if (state >= 2) { drop(&t_answer); t_answer = g_ask.answer; g_ask.answer = (Buf){ 0 }; g_ask.state = 0; }
    pthread_mutex_unlock(&g_lock);
    return state;
}

int32_t pv_lx_dark(void) {
    g_autoptr(GDBusConnection) c = g_bus_get_sync(G_BUS_TYPE_SESSION, NULL, NULL);
    if (c == NULL) return -1;
    g_autoptr(GVariant) r = g_dbus_connection_call_sync(c, PORTAL, PORTAL_PATH, "org.freedesktop.portal.Settings", "Read", g_variant_new("(ss)", "org.freedesktop.appearance", "color-scheme"), G_VARIANT_TYPE("(v)"), G_DBUS_CALL_FLAGS_NONE, 1500, NULL, NULL);
    if (r == NULL) return -1;
    g_autoptr(GVariant) v = NULL;
    g_variant_get(r, "(v)", &v);
    while (g_variant_is_of_type(v, G_VARIANT_TYPE_VARIANT)) { GVariant *in = g_variant_get_variant(v); g_variant_unref(v); v = in; }
    return g_variant_is_of_type(v, G_VARIANT_TYPE_UINT32) && g_variant_get_uint32(v) == 1u ? 1 : 0;
}

// ---- files ----

static int32_t code_of(GError *e) {
    if (e == NULL) return 0;
    int32_t c = e->domain != G_IO_ERROR ? EIO : e->code == G_IO_ERROR_NOT_FOUND ? ENOENT : e->code == G_IO_ERROR_EXISTS ? EEXIST : e->code == G_IO_ERROR_PERMISSION_DENIED ? EACCES : e->code == G_IO_ERROR_NO_SPACE ? ENOSPC : e->code == G_IO_ERROR_NOT_SUPPORTED ? ENOTSUP : EIO;
    g_error_free(e);
    return c;
}

// Opens an address, or a file in its usual app. A program or a launcher isn't started.
int32_t pv_lx_open(const uint8_t *s, size_t n, uint32_t is_path) {
    g_autofree char *t = g_strndup((const char *)s, n);
    GError *e = NULL;
    g_autofree char *uri = is_path ? g_filename_to_uri(t, NULL, NULL) : g_strdup(t);
    if (uri == NULL) return EINVAL;
    if (is_path) {
        struct stat st;
        g_autofree char *kind = NULL;
        if (stat(t, &st) != 0) return errno;
        if (S_ISREG(st.st_mode)) {
            kind = g_content_type_guess(t, NULL, 0u, NULL);
            if (g_str_has_suffix(t, ".desktop") || g_str_has_suffix(t, ".AppImage") || (g_content_type_can_be_executable(kind) && ((st.st_mode & 0111) != 0 || !g_content_type_is_a(kind, "text/plain")))) return EPERM;
        }
    }
    if (g_app_info_launch_default_for_uri(uri, NULL, &e)) return 0;
    return code_of(e);
}

int32_t pv_lx_reveal(const uint8_t *s, size_t n) {
    g_autofree char *t = g_strndup((const char *)s, n);
    g_autofree char *uri = g_filename_to_uri(t, NULL, NULL);
    g_autoptr(GDBusConnection) c = g_bus_get_sync(G_BUS_TYPE_SESSION, NULL, NULL);
    if (uri == NULL || access(t, F_OK) != 0) return ENOENT;
    if (c != NULL) {
        const char *all[] = { uri, NULL };
        g_autoptr(GVariant) r = g_dbus_connection_call_sync(c, "org.freedesktop.FileManager1", "/org/freedesktop/FileManager1", "org.freedesktop.FileManager1", "ShowItems", g_variant_new("(^ass)", all, ""), NULL, G_DBUS_CALL_FLAGS_NONE, 5000, NULL, NULL);
        if (r != NULL) return 0;
    }
    g_autofree char *dir = g_path_get_dirname(t);
    return pv_lx_open((const uint8_t *)dir, strlen(dir), 1u);
}

int32_t pv_lx_trash(const uint8_t *s, size_t n) {
    g_autofree char *t = g_strndup((const char *)s, n);
    g_autoptr(GFile) f = g_file_new_for_path(t);
    GError *e = NULL;
    (void)g_file_trash(f, NULL, &e);
    return code_of(e);
}

static int erase_one(const char *p, const struct stat *st, int how, struct FTW *at) { (void)st; (void)at; return how == FTW_DP ? rmdir(p) : unlink(p); }

int32_t pv_lx_erase(const uint8_t *s, size_t n) {
    g_autofree char *t = g_strndup((const char *)s, n);
    if (t[0] != '/' || t[1] == 0) return EPERM;
    // Never through a link, nor onto another disk that happens to hang below.
    return nftw(t, erase_one, 32, FTW_DEPTH | FTW_PHYS | FTW_MOUNT) == 0 ? 0 : errno == 0 ? EIO : errno;
}

int32_t pv_lx_make_folder(const uint8_t *s, size_t n) { g_autofree char *t = g_strndup((const char *)s, n); return mkdir(t, 0777) == 0 ? 0 : errno; }

int32_t pv_lx_move(const uint8_t *from, size_t from_n, const uint8_t *to, size_t to_n) {
    g_autofree char *a = g_strndup((const char *)from, from_n), *b = g_strndup((const char *)to, to_n);
    struct stat st;
    if (syscall(SYS_renameat2, AT_FDCWD, a, AT_FDCWD, b, RENAME_NOREPLACE) == 0) return 0;
    if (errno == EINVAL || errno == ENOSYS) {
        // Some disks can't promise not to replace. Then it's looked at first.
        if (lstat(b, &st) == 0) return EEXIST;
        if (rename(a, b) == 0) return 0;
    }
    if (errno != EXDEV) return errno;
    if (lstat(a, &st) != 0) return errno;
    if (S_ISDIR(st.st_mode)) return EXDEV;
    g_autoptr(GFile) x = g_file_new_for_path(a);
    g_autoptr(GFile) y = g_file_new_for_path(b);
    GError *e = NULL;
    if (!g_file_copy(x, y, G_FILE_COPY_NOFOLLOW_SYMLINKS | G_FILE_COPY_ALL_METADATA, NULL, NULL, NULL, &e)) return code_of(e);
    return unlink(a) == 0 ? 0 : ENOTEMPTY;
}

// 0 Documents, 1 Downloads, 2 Desktop, 3 Pictures, 4 Videos, 5 the home folder.
int32_t pv_lx_folder(uint32_t which) {
    static const GUserDirectory all[] = { G_USER_DIRECTORY_DOCUMENTS, G_USER_DIRECTORY_DOWNLOAD, G_USER_DIRECTORY_DESKTOP, G_USER_DIRECTORY_PICTURES, G_USER_DIRECTORY_VIDEOS };
    const char *d = which < 5u ? g_get_user_special_dir(all[which]) : g_get_home_dir();
    drop(&t_answer);
    if (d == NULL) return ENOENT;
    put_text(&t_answer, d);
    return 0;
}

int32_t pv_lx_fonts(void) {
    FcPattern *any = FcPatternCreate();
    FcObjectSet *want = FcObjectSetBuild(FC_FILE, NULL);
    FcFontSet *all = any != NULL && want != NULL ? FcFontList(NULL, any, want) : NULL;
    drop(&t_answer);
    g_autoptr(GHashTable) seen = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL);
    for (int i = 0; all != NULL && i < all->nfont; i++) {
        FcChar8 *file = NULL;
        if (FcPatternGetString(all->fonts[i], FC_FILE, 0, &file) == FcResultMatch && g_hash_table_add(seen, g_strdup((const char *)file))) put_text(&t_answer, (const char *)file);
    }
    if (all != NULL) FcFontSetDestroy(all);
    if (want != NULL) FcObjectSetDestroy(want);
    if (any != NULL) FcPatternDestroy(any);
    return 0;
}

int32_t pv_lx_program(void) {
    char p[4096];
    // In an AppImage the program is in a folder that goes when it ends.
    const char *image = getenv("APPIMAGE");
    ssize_t n = image != NULL ? -1 : readlink("/proc/self/exe", p, sizeof p - 1u);
    drop(&t_answer);
    if (image != NULL) { put_text(&t_answer, image); return 0; }
    if (n <= 0) return errno;
    p[n] = 0;
    put_text(&t_answer, p);
    return 0;
}

int32_t pv_lx_recent(const uint8_t *s, size_t n) {
    g_autofree char *t = g_strndup((const char *)s, n);
    g_autofree char *uri = g_filename_to_uri(t, NULL, NULL), *kind = g_content_type_guess(t, NULL, 0u, NULL), *mime = g_content_type_get_mime_type(kind);
    g_autofree char *list = g_build_filename(g_get_user_data_dir(), "recently-used.xbel", NULL);
    GBookmarkFile *b = g_bookmark_file_new();
    if (uri == NULL) return EINVAL;
    // One that can't be read is somebody else's to mend.
    bool ok = !g_file_test(list, G_FILE_TEST_EXISTS) || g_bookmark_file_load_from_file(b, list, NULL);
    if (ok) {
        g_bookmark_file_set_mime_type(b, uri, mime != NULL ? mime : "application/octet-stream");
        g_bookmark_file_add_application(b, uri, "Paperview Blood", "paperview-blood %u");
        ok = g_bookmark_file_to_file(b, list, NULL);
    }
    g_bookmark_file_free(b);
    return ok ? 0 : EIO;
}

// ---- programs ----

typedef struct { GSubprocess *p; uint32_t ms; pthread_mutex_t m; pthread_cond_t c; bool done; } Watch;
static void *watch(void *arg) {
    Watch *w = arg;
    struct timespec t;
    clock_gettime(CLOCK_REALTIME, &t);
    t.tv_sec += w->ms / 1000u;
    t.tv_nsec += (long)(w->ms % 1000u) * 1000000L;
    if (t.tv_nsec >= 1000000000L) { t.tv_sec++; t.tv_nsec -= 1000000000L; }
    pthread_mutex_lock(&w->m);
    while (!w->done) if (pthread_cond_timedwait(&w->c, &w->m, &t) == ETIMEDOUT) { g_subprocess_force_exit(w->p); break; }
    pthread_mutex_unlock(&w->m);
    return NULL;
}

int32_t pv_lx_run(const uint8_t *args, size_t n, const uint8_t *input, size_t input_n, uint32_t wait_ms, uint32_t *status) {
    g_autoptr(GPtrArray) all = g_ptr_array_new_with_free_func(g_free);
    if (n == 0u || args[n - 1u] != 0u) return EINVAL;
    for (size_t at = 0u; at < n; at += strlen((const char *)args + at) + 1u) g_ptr_array_add(all, g_strdup((const char *)args + at));
    g_ptr_array_add(all, NULL);
    GError *e = NULL;
    g_autoptr(GSubprocess) p = g_subprocess_newv((const char *const *)all->pdata, G_SUBPROCESS_FLAGS_STDIN_PIPE | G_SUBPROCESS_FLAGS_STDOUT_PIPE | G_SUBPROCESS_FLAGS_STDERR_SILENCE, &e);
    if (p == NULL) { bool gone = e->domain == G_SPAWN_ERROR && e->code == G_SPAWN_ERROR_NOENT; g_error_free(e); return gone ? ENOENT : EIO; }
    Watch w = { .p = p, .ms = wait_ms, .m = PTHREAD_MUTEX_INITIALIZER, .c = PTHREAD_COND_INITIALIZER };
    pthread_t t;
    bool watched = pthread_create(&t, NULL, watch, &w) == 0;
    g_autoptr(GBytes) in = g_bytes_new(input, input_n);
    GBytes *out = NULL;
    bool ok = g_subprocess_communicate(p, in, NULL, &out, NULL, NULL);
    pthread_mutex_lock(&w.m); w.done = true; pthread_cond_signal(&w.c); pthread_mutex_unlock(&w.m);
    if (watched) pthread_join(t, NULL);
    drop(&t_answer);
    if (out != NULL) { gsize size = 0u; const void *b = g_bytes_get_data(out, &size); put(&t_answer, b, size); g_bytes_unref(out); }
    if (!ok || !g_subprocess_get_if_exited(p)) return ETIMEDOUT;
    *status = (uint32_t)g_subprocess_get_exit_status(p);
    return 0;
}

uint64_t pv_lx_letters(const uint8_t *in, size_t n, uint32_t page, uint8_t *out, size_t cap) {
    char name[32];
    (void)snprintf(name, sizeof name, page == 50220u ? "ISO-2022-JP" : page == 20932u ? "EUC-JP" : page == 20866u ? "KOI8-R" : page == 21866u ? "KOI8-U" : page == 54936u ? "GB18030" : page == 10000u ? "MACINTOSH" : page >= 28591u && page <= 28606u ? "ISO-8859-%u" : "CP%u", page >= 28591u && page <= 28606u ? page - 28590u : page);
    gsize got = 0u;
    g_autofree char *t = g_convert_with_fallback((const char *)in, (gssize)n, "UTF-8", name, "?", NULL, &got, NULL);
    if (t == NULL) return 0u;
    if (cap >= got && out != NULL) memcpy(out, t, got);
    return got;
}

int32_t pv_lx_picture_size(const uint8_t *s, size_t n, uint32_t *w, uint32_t *h) {
    g_autofree char *t = g_strndup((const char *)s, n);
    int x = 0, y = 0;
    if (gdk_pixbuf_get_file_info(t, &x, &y) == NULL || x <= 0 || y <= 0) return ENOTSUP;
    *w = (uint32_t)x; *h = (uint32_t)y;
    return 0;
}

int32_t pv_lx_picture(const uint8_t *s, size_t n, uint32_t across, uint32_t *w, uint32_t *h) {
    g_autofree char *t = g_strndup((const char *)s, n);
    g_autoptr(GdkPixbuf) p = across > 0u ? gdk_pixbuf_new_from_file_at_scale(t, (int)across, -1, TRUE, NULL) : gdk_pixbuf_new_from_file(t, NULL);
    drop(&t_answer);
    if (p == NULL) return ENOTSUP;
    int x = gdk_pixbuf_get_width(p), y = gdk_pixbuf_get_height(p), row = gdk_pixbuf_get_rowstride(p), k = gdk_pixbuf_get_n_channels(p);
    const guchar *px = gdk_pixbuf_read_pixels(p);
    uint8_t *out = malloc((size_t)x * (size_t)y * 4u);
    if (out == NULL) return ENOMEM;
    for (int j = 0; j < y; j++) for (int i = 0; i < x; i++) { const guchar *a = px + (size_t)j * (size_t)row + (size_t)i * (size_t)k; uint8_t *b = out + ((size_t)j * (size_t)x + (size_t)i) * 4u; b[0] = a[0]; b[1] = a[1]; b[2] = a[2]; b[3] = k == 4 ? a[3] : 255u; }
    put(&t_answer, out, (size_t)x * (size_t)y * 4u);
    free(out);
    *w = (uint32_t)x; *h = (uint32_t)y;
    return 0;
}

// ---- one Paperview at a time ----

static Buf g_messages;
static void *listen_thread(void *arg) {
    int fd = (int)(intptr_t)arg;
    for (;;) {
        int c = accept4(fd, NULL, NULL, SOCK_CLOEXEC);
        if (c < 0) { if (errno == EINTR) continue; return NULL; }
        struct ucred who;
        socklen_t size = sizeof who;
        struct timeval most = { .tv_sec = 2 };
        (void)setsockopt(c, SOL_SOCKET, SO_RCVTIMEO, &most, sizeof most);
        Buf b = { 0 };
        char part[4096];
        ssize_t n;
        if (getsockopt(c, SOL_SOCKET, SO_PEERCRED, &who, &size) == 0 && who.uid == getuid()) {
            while (b.n < 1048576u && (n = read(c, part, sizeof part)) > 0) put(&b, part, (size_t)n);
            if (b.n > 0u && b.s[b.n - 1u] == 0) { pthread_mutex_lock(&g_lock); put(&g_messages, b.s, b.n); pthread_mutex_unlock(&g_lock); (void)!write(c, "k", 1u); }
        }
        drop(&b);
        close(c);
    }
}

int32_t pv_lx_single(const uint8_t *name, size_t name_n, const uint8_t *args, size_t args_n, uint32_t *first) {
    struct sockaddr_un a = { .sun_family = AF_UNIX };
    // Without a file, so none is left behind. The number keeps one user's apart from another's.
    int len = snprintf(a.sun_path + 1, sizeof a.sun_path - 1u, "%.*s-%u", (int)name_n, (const char *)name, (unsigned)getuid());
    socklen_t size = (socklen_t)(offsetof(struct sockaddr_un, sun_path) + 1u + (size_t)len);
    *first = 0u;
    for (int i = 0; i < 40; i++) {
        int fd = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0);
        if (fd < 0) return errno;
        if (bind(fd, (struct sockaddr *)&a, size) == 0 && listen(fd, 8) == 0) {
            pthread_t t;
            if (pthread_create(&t, NULL, listen_thread, (void *)(intptr_t)fd) != 0) { close(fd); return EAGAIN; }
            pthread_detach(t);
            *first = 1u;
            return 0;
        }
        if (connect(fd, (struct sockaddr *)&a, size) == 0) {
            char ok = 0;
            // With nothing to open, the other one still comes forward.
            const uint8_t *s = args_n > 0u ? args : (const uint8_t *)"";
            size_t n = args_n > 0u ? args_n : 1u;
            bool sent = write(fd, s, n) == (ssize_t)n && shutdown(fd, SHUT_WR) == 0 && read(fd, &ok, 1u) == 1;
            close(fd);
            if (sent) return 0;
        } else close(fd);
        usleep(50000);
    }
    return ETIMEDOUT;
}

static void come_forward(void);
int32_t pv_lx_messages(void) {
    pthread_mutex_lock(&g_lock);
    drop(&t_answer);
    t_answer = g_messages;
    g_messages = (Buf){ 0 };
    pthread_mutex_unlock(&g_lock);
    if (t_answer.n > 0u) come_forward();
    return 0;
}

static int g_fetch;
static void *fetch_thread(void *arg) {
    char **a = arg;
    const char *curl[] = { "curl", "-fsSL", "--proto", "=https", "--proto-redir", "=https", "-o", a[1], "--", a[0], NULL };
    const char *wget[] = { "wget", "-q", "--https-only", "-O", a[1], "--", a[0], NULL };
    bool ok = false, tried = false;
    for (int i = 0; i < 2 && !tried; i++) {
        g_autoptr(GSubprocess) p = g_subprocess_newv(i == 0 ? curl : wget, G_SUBPROCESS_FLAGS_STDOUT_SILENCE | G_SUBPROCESS_FLAGS_STDERR_SILENCE, NULL);
        if (p != NULL) { tried = true; ok = g_subprocess_wait_check(p, NULL, NULL); }
    }
    __atomic_store_n(&g_fetch, ok ? 2 : 3, __ATOMIC_RELEASE);
    free(a[0]); free(a[1]); free(a);
    return NULL;
}
int32_t pv_lx_fetch(const uint8_t *url, size_t url_n, const uint8_t *path, size_t path_n) {
    char **a = malloc(2u * sizeof *a);
    pthread_t t;
    if (a == NULL) return ENOMEM;
    if (__atomic_load_n(&g_fetch, __ATOMIC_ACQUIRE) == 1) { free(a); return EBUSY; }
    a[0] = text(url, url_n); a[1] = text(path, path_n);
    g_fetch = 1;
    if (pthread_create(&t, NULL, fetch_thread, a) != 0) { g_fetch = 3; return EAGAIN; }
    pthread_detach(t);
    return 0;
}
int32_t pv_lx_fetched(void) { int s = __atomic_load_n(&g_fetch, __ATOMIC_ACQUIRE); if (s >= 2) g_fetch = 0; return s; }

// ---- when it crashes ----

static struct { char log[1024], name[128], open[4096], exe[4096]; uint32_t before; bool on, hidden; } g_guard;
static _Thread_local char t_on[4096];
static void keep(char *to, size_t cap, const uint8_t *s, size_t n) { if (n >= cap) n = 0u; if (n > 0u) memcpy(to, s, n); to[n] = 0; }

// Only what's allowed in a signal: writing, forking and starting.
static void line(int fd, const char *a, const char *b) { (void)!write(fd, a, strlen(a)); (void)!write(fd, b, strlen(b)); (void)!write(fd, "\n", 1u); }
static void digits(char *to, uint64_t n) { char t[24]; int k = 0; do { t[k++] = (char)('0' + n % 10u); n /= 10u; } while (n > 0u); while (k > 0) *to++ = t[--k]; *to = 0; }
static void on_crash(int sig) {
    static volatile sig_atomic_t once;
    if (once) _exit(1);
    once = 1;
    char number[24], when[24], times[24], pid[24];
    digits(number, (uint64_t)sig); digits(when, (uint64_t)time(NULL)); digits(times, (uint64_t)g_guard.before + 1u); digits(pid, (uint64_t)getpid());
    int fd = open(g_guard.log, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0600);
    if (fd >= 0) { line(fd, g_guard.name, " stopped"); line(fd, "  signal ", number); line(fd, "  seconds since 1970 ", when); line(fd, "  open: ", g_guard.open); line(fd, "  busy with: ", t_on); close(fd); }
    // The new copy would keep this signal blocked, and end without a word the next time.
    if (!g_guard.hidden && fork() == 0) { sigset_t none; (void)sigemptyset(&none); (void)sigprocmask(SIG_SETMASK, &none, NULL); (void)setsid(); execl(g_guard.exe, g_guard.exe, "--after", pid, times, g_guard.open, t_on, (char *)NULL); _exit(1); }
    signal(sig, SIG_DFL);
    raise(sig);
}

int32_t pv_lx_guard(const uint8_t *log, size_t log_n, const uint8_t *name, size_t name_n, uint32_t before) {
    static uint8_t stack[65536];
    keep(g_guard.log, sizeof g_guard.log, log, log_n);
    keep(g_guard.name, sizeof g_guard.name, name, name_n);
    if (pv_lx_program() == 0 && t_answer.n < sizeof g_guard.exe) memcpy(g_guard.exe, t_answer.s, t_answer.n);
    drop(&t_answer);
    g_guard.before = before;
    g_autofree char *dir = g_path_get_dirname(g_guard.log);
    (void)g_mkdir_with_parents(dir, 0700);
    stack_t st = { .ss_sp = stack, .ss_size = sizeof stack };
    (void)sigaltstack(&st, NULL);
    struct sigaction a = { .sa_handler = on_crash, .sa_flags = SA_ONSTACK };
    for (int i = 0; i < 5; i++) (void)sigaction((int[]){ SIGSEGV, SIGABRT, SIGILL, SIGBUS, SIGFPE }[i], &a, NULL);
    return 0;
}
void pv_lx_guard_open(const uint8_t *s, size_t n) { keep(g_guard.open, sizeof g_guard.open, s, n); }
void pv_lx_guard_on(const uint8_t *s, size_t n) { keep(t_on, sizeof t_on, s, n); }
void pv_lx_wait_end(uint32_t pid) { for (int i = 0; i < 100 && kill((pid_t)pid, 0) == 0; i++) usleep(30000); }

// ---- the window ----

// The toolkit's own clipboard, which knows both X11 and Wayland.
extern uint64_t blood_ui_clipboard_read(uint64_t host, uint8_t *out, uint64_t cap);
extern uint64_t blood_ui_clipboard_write(uint64_t host, const uint8_t *text, uint64_t len);

static struct {
    uint64_t host; char *way; bool moving;
    xcb_connection_t *c;
    xcb_window_t w, root;
    int32_t bar[16];
    size_t bar_n;
    bool arrows, max, full, active, dropping;
    int hot, held, edge;
    int32_t presses[QUEUE][3];
    uint32_t presses_n;
    Buf drops;
    xcb_window_t from;          // where a drag comes from
    bool from_files;
    int16_t at_x, at_y;
    xcb_timestamp_t last;       // the last press, for telling a double one
    int16_t last_x, last_y;
    uint16_t width, height;
} g;
static xcb_atom_t A_state, A_max_v, A_max_h, A_full, A_active, A_moveresize, A_change, A_protocols, A_delete, A_motif, A_icon, A_aware, A_enter, A_position, A_status, A_leave, A_drop, A_finished, A_selection, A_copy, A_uris, A_types, A_mine;

static xcb_atom_t atom(const char *name) { xcb_intern_atom_reply_t *r = xcb_intern_atom_reply(g.c, xcb_intern_atom(g.c, 0u, (uint16_t)strlen(name), name), NULL); xcb_atom_t a = r != NULL ? r->atom : XCB_ATOM_NONE; free(r); return a; }

static void tell(xcb_window_t to, xcb_window_t about, xcb_atom_t what, uint32_t a, uint32_t b, uint32_t c, uint32_t d, uint32_t e, uint32_t mask) {
    xcb_client_message_event_t m = { .response_type = XCB_CLIENT_MESSAGE, .format = 32, .window = about, .type = what, .data.data32 = { a, b, c, d, e } };
    xcb_send_event(g.c, 0u, to, mask, (const char *)&m);
}
static void tell_wm(xcb_atom_t what, uint32_t a, uint32_t b, uint32_t c, uint32_t d, uint32_t e) { tell(g.root, g.w, what, a, b, c, d, e, XCB_EVENT_MASK_SUBSTRUCTURE_REDIRECT | XCB_EVENT_MASK_SUBSTRUCTURE_NOTIFY); xcb_flush(g.c); }

static void press(int kind, int x, int y) {
    if (g.presses_n >= QUEUE) return;
    g.presses[g.presses_n][0] = kind; g.presses[g.presses_n][1] = x; g.presses[g.presses_n][2] = y;
    g.presses_n++;
}

static void read_state(void) {
    xcb_get_property_reply_t *r = xcb_get_property_reply(g.c, xcb_get_property(g.c, 0u, g.w, A_state, XCB_ATOM_ATOM, 0u, 32u), NULL);
    bool v = false, h = false;
    g.full = false;
    if (r != NULL) {
        const xcb_atom_t *all = xcb_get_property_value(r);
        int n = xcb_get_property_value_length(r) / 4;
        for (int i = 0; i < n; i++) { v = v || all[i] == A_max_v; h = h || all[i] == A_max_h; g.full = g.full || all[i] == A_full; }
    }
    g.max = v && h;
    free(r);
}

// Our own bar stands in for the desktop's.
static void no_title(void) { uint32_t hints[5] = { 2u, 0u, g.bar_n > 0u ? 0u : 1u, 0u, 0u }; xcb_change_property(g.c, XCB_PROP_MODE_REPLACE, g.w, A_motif, A_motif, 32u, 5u, hints); }

static void meet(xcb_connection_t *c, xcb_window_t w, xcb_window_t root) {
    g.c = c; g.w = w; g.root = root; g.active = true;
    A_state = atom("_NET_WM_STATE"); A_max_v = atom("_NET_WM_STATE_MAXIMIZED_VERT"); A_max_h = atom("_NET_WM_STATE_MAXIMIZED_HORZ"); A_full = atom("_NET_WM_STATE_FULLSCREEN");
    A_active = atom("_NET_ACTIVE_WINDOW"); A_moveresize = atom("_NET_WM_MOVERESIZE"); A_change = atom("WM_CHANGE_STATE"); A_protocols = atom("WM_PROTOCOLS"); A_delete = atom("WM_DELETE_WINDOW");
    A_motif = atom("_MOTIF_WM_HINTS"); A_icon = atom("_NET_WM_ICON"); A_aware = atom("XdndAware"); A_enter = atom("XdndEnter"); A_position = atom("XdndPosition"); A_status = atom("XdndStatus"); A_leave = atom("XdndLeave");
    A_drop = atom("XdndDrop"); A_finished = atom("XdndFinished"); A_selection = atom("XdndSelection"); A_copy = atom("XdndActionCopy"); A_uris = atom("text/uri-list"); A_types = atom("XdndTypeList"); A_mine = atom("PAPERVIEW_DROP");
    if (g.bar_n > 0u) no_title();
    if (g.dropping) { uint32_t v = 5u; xcb_change_property(g.c, XCB_PROP_MODE_REPLACE, g.w, A_aware, XCB_ATOM_ATOM, 32u, 1u, &v); }
    xcb_get_geometry_reply_t *r = xcb_get_geometry_reply(c, xcb_get_geometry(c, w), NULL);
    if (r != NULL) { g.width = r->width; g.height = r->height; }
    free(r);
    read_state();
    xcb_flush(c);
}

// Which edge of the window a point is on, as _NET_WM_MOVERESIZE numbers them, or -1.
static int edge_at(int x, int y) {
    if (g.max || g.full || g.bar_n == 0u) return -1;
    int s = g.bar[0] / 7, l = x < s, r = x >= g.width - s, t = y < s / 2, b = y >= g.height - s, wide = 2 * s;
    if ((l && y < wide) || (t && x < wide)) return 0;
    if ((r && y < wide / 2) || (t && x >= g.width - wide / 2)) return 2;
    if ((r && y >= g.height - wide) || (b && x >= g.width - wide)) return 4;
    if ((l && y >= g.height - wide) || (b && x < wide)) return 6;
    return t ? 1 : r ? 3 : b ? 5 : l ? 7 : -1;
}

// 1 to 3 for the window's own buttons, 0 for the bar's empty parts, -1 for everything else.
static int bar_at(int x, int y) {
    if (g.bar_n == 0u || g.full || y < 0 || y >= g.bar[0] || x < 0 || x >= g.width) return -1;
    int one = g.bar[0] * 46 / 43, right = g.width - x;
    if (right <= 3 * one) return right <= one ? 3 : right <= 2 * one ? 2 : 1;
    for (size_t i = 1u; i + 1u < g.bar_n; i += 2u) if (x >= g.bar[i] && x < g.bar[i + 1u]) return -1;
    return 0;
}

static void grab(int how, const xcb_button_press_event_t *b) {
    xcb_ungrab_pointer(g.c, b->time);
    tell_wm(A_moveresize, (uint32_t)b->root_x, (uint32_t)b->root_y, (uint32_t)how, 1u, 1u);
}
static void toggle_max(void) { tell_wm(A_state, 2u, A_max_v, A_max_h, 1u, 0u); }

// The desktop's cursors for the edges, from the font every X server has.
static void edge_cursor(int e) {
    static const uint16_t all[8] = { 134, 138, 136, 96, 14, 16, 12, 70 };
    if (e == g.edge) return;
    g.edge = e;
    xcb_cursor_t cur = XCB_CURSOR_NONE;
    if (e >= 0) {
        xcb_font_t f = xcb_generate_id(g.c);
        cur = xcb_generate_id(g.c);
        xcb_open_font(g.c, f, 6u, "cursor");
        xcb_create_glyph_cursor(g.c, cur, f, f, all[e], (uint16_t)(all[e] + 1u), 0u, 0u, 0u, 65535u, 65535u, 65535u);
        xcb_close_font(g.c, f);
    }
    xcb_change_window_attributes(g.c, g.w, XCB_CW_CURSOR, &cur);
    if (cur != XCB_CURSOR_NONE) xcb_free_cursor(g.c, cur);
    xcb_flush(g.c);
}

static bool on_button(const xcb_button_press_event_t *b, bool down) {
    int x = b->event_x, y = b->event_y, d = b->detail;
    if (d == 1) {
        int e = down ? edge_at(x, y) : -1, at = bar_at(x, y);
        if (!down) {
            int was = g.held;
            if (g.moving) { g.moving = false; return true; }
            g.held = 0;
            if (was == 0) return false;
            if (was == at) {
                if (at == 1) tell_wm(A_change, 3u, 0u, 0u, 0u, 0u);
                else if (at == 2) toggle_max();
                else { tell(g.w, g.w, A_protocols, A_delete, b->time, 0u, 0u, 0u, 0u); xcb_flush(g.c); }
            }
            return true;
        }
        if (e >= 0) { grab(e, b); return true; }
        if (at > 0) { g.held = at; return true; }
        if (at == 0) {
            bool twice = b->time - g.last < 400u && abs(x - g.last_x) < 5 && abs(y - g.last_y) < 5;
            g.last = twice ? 0u : b->time; g.last_x = b->event_x; g.last_y = b->event_y;
            // The window moves only once the mouse does, or the second press would never come.
            g.moving = !twice;
            if (twice) toggle_max();
            return true;
        }
        return false;
    }
    if (!down) return d != 4 && d != 5;
    if (d == 3) press(1, x, y);
    else if (d == 8) press(2, x, y);
    else if (d == 9) press(3, x, y);
    return d != 4 && d != 5;
}

static void add_uris(Buf *to, const char *s, size_t n) {
    g_autofree char *t = g_strndup(s, n);
    g_auto(GStrv) all = g_uri_list_extract_uris(t);
    for (char **u = all; u != NULL && *u != NULL; u++) { g_autofree char *p = g_filename_from_uri(*u, NULL, NULL); if (p != NULL) put_text(to, p); }
}

static bool offers_files(const xcb_client_message_event_t *m) {
    for (int i = 2; i < 5; i++) if (m->data.data32[i] == A_uris) return true;
    if ((m->data.data32[1] & 1u) == 0u) return false;
    xcb_get_property_reply_t *r = xcb_get_property_reply(g.c, xcb_get_property(g.c, 0u, m->data.data32[0], A_types, XCB_ATOM_ATOM, 0u, 256u), NULL);
    bool found = false;
    if (r != NULL) { const xcb_atom_t *all = xcb_get_property_value(r); for (int i = 0; i < xcb_get_property_value_length(r) / 4; i++) found = found || all[i] == A_uris; }
    free(r);
    return found;
}

// Told of each event before the toolkit. True when it's dealt with.
bool pv_lx_event(xcb_connection_t *c, xcb_window_t w, xcb_window_t root, xcb_generic_event_t *ev) {
    if (g.w != w || g.c != c) meet(c, w, root);
    uint8_t type = ev->response_type & 0x7Fu;
    if (type == XCB_KEY_PRESS) {
        xcb_key_press_event_t *k = (xcb_key_press_event_t *)ev;
        // 113 and 114 are the left and right arrows of every keyboard Linux knows, and 135 the menu key.
        if (g.arrows && (k->detail == 113u || k->detail == 114u)) k->detail = (xcb_keycode_t)(227u - k->detail);
        if (k->detail == 135u) { press(4, k->event_x, k->event_y); return true; }
        return false;
    }
    if (type == XCB_BUTTON_PRESS || type == XCB_BUTTON_RELEASE) return on_button((const xcb_button_press_event_t *)ev, type == XCB_BUTTON_PRESS);
    if (type == XCB_MOTION_NOTIFY) {
        const xcb_motion_notify_event_t *m = (const xcb_motion_notify_event_t *)ev;
        if (g.moving) {
            if (abs(m->event_x - g.last_x) + abs(m->event_y - g.last_y) > 4) {
                g.moving = false;
                xcb_button_press_event_t b = { .time = m->time, .root_x = m->root_x, .root_y = m->root_y };
                grab(8, &b);
            }
            return true;
        }
        bool free_hand = (m->state & XCB_BUTTON_MASK_1) == 0u;
        int at = bar_at(m->event_x, m->event_y), e = free_hand ? edge_at(m->event_x, m->event_y) : -1;
        g.hot = at > 0 && e < 0 && (free_hand || g.held == at) ? at : 0;
        edge_cursor(e);
        return g.held != 0;
    }
    if (type == XCB_LEAVE_NOTIFY) { g.hot = 0; return false; }
    if (type == XCB_FOCUS_IN || type == XCB_FOCUS_OUT) { const xcb_focus_in_event_t *f = (const xcb_focus_in_event_t *)ev; if (f->mode == XCB_NOTIFY_MODE_NORMAL && f->detail != XCB_NOTIFY_DETAIL_POINTER && f->detail != XCB_NOTIFY_DETAIL_INFERIOR) g.active = type == XCB_FOCUS_IN; return false; }
    if (type == XCB_CONFIGURE_NOTIFY) { const xcb_configure_notify_event_t *n = (const xcb_configure_notify_event_t *)ev; if (n->window == w) { g.width = n->width; g.height = n->height; } return false; }
    if (type == XCB_PROPERTY_NOTIFY) { const xcb_property_notify_event_t *p = (const xcb_property_notify_event_t *)ev; if (p->window == w && p->atom == A_state) read_state(); return false; }
    if (type == XCB_SELECTION_NOTIFY) {
        const xcb_selection_notify_event_t *s = (const xcb_selection_notify_event_t *)ev;
        if (s->selection != A_selection) return false;
        if (s->property != XCB_ATOM_NONE) {
            xcb_get_property_reply_t *r = xcb_get_property_reply(g.c, xcb_get_property(g.c, 1u, g.w, A_mine, XCB_GET_PROPERTY_TYPE_ANY, 0u, 1048576u), NULL);
            if (r != NULL) add_uris(&g.drops, xcb_get_property_value(r), (size_t)xcb_get_property_value_length(r));
            free(r);
        }
        tell(g.from, g.from, A_finished, g.w, g.drops.n > 0u ? 1u : 0u, A_copy, 0u, 0u, 0u);
        xcb_flush(g.c);
        if (g.drops.n > 0u) press(5, g.at_x, g.at_y);
        return true;
    }
    if (type != XCB_CLIENT_MESSAGE) return false;
    const xcb_client_message_event_t *m = (const xcb_client_message_event_t *)ev;
    if (m->type == A_enter) { g.from = m->data.data32[0]; g.from_files = offers_files(m); return true; }
    if (m->type == A_leave) { g.from = XCB_NONE; return true; }
    if (m->type == A_position) {
        xcb_translate_coordinates_reply_t *r = xcb_translate_coordinates_reply(g.c, xcb_translate_coordinates(g.c, g.root, g.w, (int16_t)(m->data.data32[2] >> 16), (int16_t)(m->data.data32[2] & 0xffffu)), NULL);
        if (r != NULL) { g.at_x = r->dst_x; g.at_y = r->dst_y; }
        free(r);
        tell(m->data.data32[0], m->data.data32[0], A_status, g.w, g.from_files ? 3u : 0u, 0u, 0u, g.from_files ? A_copy : 0u, 0u);
        xcb_flush(g.c);
        return true;
    }
    if (m->type == A_drop) {
        if (g.from_files) xcb_convert_selection(g.c, g.w, A_selection, A_uris, A_mine, m->data.data32[2]);
        else tell(g.from, g.from, A_finished, g.w, 0u, 0u, 0u, 0u, 0u);
        xcb_flush(g.c);
        return true;
    }
    return false;
}

// The window, for the page inside it.
uint32_t pv_lx_window(void) { return g.w; }

// The same for a press on Wayland, where the toolkit passes on only the left button.
void pv_lx_button(uint32_t button, double x, double y) { if (button >= 0x111u && button <= 0x114u && button != 0x112u) press(button == 0x111u ? 1 : button == 0x113u ? 2 : 3, (int)x, (int)y); }

static void come_forward(void) { if (g.w != 0u) { xcb_map_window(g.c, g.w); tell_wm(A_active, 2u, XCB_CURRENT_TIME, 0u, 0u, 0u); } }

int32_t pv_lx_drops(uint64_t host) {
    g.host = host;
    g.dropping = true;
    if (g.way != NULL) setenv("WAYLAND_DISPLAY", g.way, 1);
    if (g.w != 0u) { uint32_t v = 5u; xcb_change_property(g.c, XCB_PROP_MODE_REPLACE, g.w, A_aware, XCB_ATOM_ATOM, 32u, 1u, &v); xcb_flush(g.c); }
    return 0;
}
int32_t pv_lx_take_drops(void) { drop(&t_answer); t_answer = g.drops; g.drops = (Buf){ 0 }; return 0; }

uint32_t pv_lx_presses(int32_t *out, size_t n) {
    uint32_t k = g.presses_n;
    if (out == NULL || n < (size_t)k * 3u) return 0u;
    if (k > 0u) memcpy(out, g.presses, (size_t)k * 3u * sizeof(int32_t));
    g.presses_n = 0u;
    return k;
}

int32_t pv_lx_bar(const int32_t *bar, size_t n) {
    if (n > 16u) return EINVAL;
    memcpy(g.bar, bar, n * sizeof *bar);
    bool fresh = g.bar_n == 0u;
    g.bar_n = n;
    // The bar, dragging files and the window's place need X11, which Wayland desktops have too. What's
    // started from here still gets to know about Wayland.
    const char *way = getenv("WAYLAND_DISPLAY"), *x = getenv("DISPLAY");
    if (fresh && way != NULL && x != NULL && *x != '\0') { free(g.way); g.way = strdup(way); unsetenv("WAYLAND_DISPLAY"); }
    if (g.w != 0u && fresh) { no_title(); xcb_flush(g.c); }
    return 0;
}

int32_t pv_lx_frame(int32_t *out, size_t n) {
    if (n < 5u) return EINVAL;
    // Before the first event, and on Wayland, the desktop has the buttons.
    out[0] = g.max; out[1] = g.full || g.w == 0u; out[2] = g.hot; out[3] = g.held; out[4] = g.w == 0u || g.active;
    return 0;
}

void pv_lx_arrows(uint32_t on) { g.arrows = on != 0u; }
void pv_lx_hide(void) { g_guard.hidden = true; if (g.w != 0u) { xcb_unmap_window(g.c, g.w); xcb_flush(g.c); } }

int32_t pv_lx_place_get(int32_t *out, size_t n) {
    if (n < 5u) return EINVAL;
    if (g.w == 0u) return -1;
    xcb_get_geometry_reply_t *r = xcb_get_geometry_reply(g.c, xcb_get_geometry(g.c, g.w), NULL);
    xcb_translate_coordinates_reply_t *t = xcb_translate_coordinates_reply(g.c, xcb_translate_coordinates(g.c, g.w, g.root, 0, 0), NULL);
    bool ok = r != NULL && t != NULL;
    if (ok) { out[0] = t->dst_x; out[1] = t->dst_y; out[2] = r->width; out[3] = r->height; out[4] = g.max; }
    free(r); free(t);
    return ok ? 0 : EIO;
}

int32_t pv_lx_place_set(const int32_t *p, size_t n) {
    if (n < 5u || p[2] < 200 || p[3] < 150 || p[2] > 20000 || p[3] > 20000) return EINVAL;
    if (g.w == 0u) return -1;
    xcb_get_geometry_reply_t *s = xcb_get_geometry_reply(g.c, xcb_get_geometry(g.c, g.root), NULL);
    bool seen = s != NULL && p[0] > -p[2] / 2 && p[1] > -40 && p[0] < s->width - 80 && p[1] < s->height - 60;
    free(s);
    if (!seen) return EINVAL;
    uint32_t v[4] = { (uint32_t)p[0], (uint32_t)p[1], (uint32_t)p[2], (uint32_t)p[3] };
    xcb_configure_window(g.c, g.w, XCB_CONFIG_WINDOW_X | XCB_CONFIG_WINDOW_Y | XCB_CONFIG_WINDOW_WIDTH | XCB_CONFIG_WINDOW_HEIGHT, v);
    if (p[4] != 0 && !g.max) toggle_max();
    xcb_flush(g.c);
    return 0;
}

int32_t pv_lx_icon(const uint8_t *rgba, size_t n, uint32_t side) {
    if (side == 0u || side > 256u || n != (size_t)side * side * 4u) return EINVAL;
    if (g.w == 0u) return -1;
    uint32_t *all = malloc(((size_t)side * side + 2u) * 4u);
    if (all == NULL) return ENOMEM;
    all[0] = all[1] = side;
    for (size_t i = 0u; i < (size_t)side * side; i++) all[i + 2u] = (uint32_t)rgba[i * 4u + 3u] << 24 | (uint32_t)rgba[i * 4u] << 16 | (uint32_t)rgba[i * 4u + 1u] << 8 | rgba[i * 4u + 2u];
    xcb_change_property(g.c, XCB_PROP_MODE_REPLACE, g.w, A_icon, XCB_ATOM_CARDINAL, 32u, side * side + 2u, all);
    xcb_flush(g.c);
    free(all);
    return 0;
}

// ---- the clipboard ----

int32_t pv_lx_clip_read(void) {
    drop(&t_answer);
    if (g.host == 0u) return -1;
    size_t cap = 16u * 1024u * 1024u;
    uint8_t *b = malloc(cap);
    if (b == NULL) return ENOMEM;
    uint64_t n = blood_ui_clipboard_read(g.host, b, cap);
    put(&t_answer, b, n <= cap ? (size_t)n : 0u);
    free(b);
    return 0;
}
int32_t pv_lx_clip_text(const uint8_t *s, size_t n) { return g.host == 0u ? -1 : blood_ui_clipboard_write(g.host, s, n) != 0u ? 0 : EIO; }

// Pictures and files are held by a connection of their own, which hands them out for as long as they're the
// clipboard's. Anything larger than one message goes in parts.
static struct { char kind[64]; uint8_t *data; size_t n; xcb_connection_t *c; xcb_window_t w; int wake[2]; bool up, fresh; } g_clip = { .wake = { -1, -1 } };
typedef struct { xcb_window_t to; xcb_atom_t prop, kind; size_t at; uint8_t *data; size_t n; } Sending;

static void *clip_thread(void *arg) {
    (void)arg;
    xcb_connection_t *c = g_clip.c;
    const char *names[] = { "CLIPBOARD", "TARGETS", "INCR", "" };
    xcb_atom_t a[4], kind = XCB_ATOM_NONE;
    for (int i = 0; i < 3; i++) { xcb_intern_atom_reply_t *r = xcb_intern_atom_reply(c, xcb_intern_atom(c, 0u, (uint16_t)strlen(names[i]), names[i]), NULL); a[i] = r != NULL ? r->atom : 0u; free(r); }
    Sending out[8] = { 0 };
    uint8_t *data = NULL;
    size_t n = 0u;
    const size_t part = 262144u;
    for (;;) {
        struct pollfd p[2] = { { .fd = xcb_get_file_descriptor(c), .events = POLLIN }, { .fd = g_clip.wake[0], .events = POLLIN } };
        (void)poll(p, 2u, -1);
        if (xcb_connection_has_error(c)) return NULL;
        if (p[1].revents & POLLIN) {
            char b[8];
            (void)!read(g_clip.wake[0], b, sizeof b);
            pthread_mutex_lock(&g_lock);
            if (g_clip.fresh) {
                free(data);
                data = g_clip.data; n = g_clip.n; g_clip.data = NULL; g_clip.fresh = false;
                xcb_intern_atom_reply_t *r = xcb_intern_atom_reply(c, xcb_intern_atom(c, 0u, (uint16_t)strlen(g_clip.kind), g_clip.kind), NULL);
                kind = r != NULL ? r->atom : 0u;
                free(r);
                xcb_set_selection_owner(c, g_clip.w, a[0], XCB_CURRENT_TIME);
                xcb_flush(c);
            }
            pthread_mutex_unlock(&g_lock);
        }
        xcb_generic_event_t *ev;
        while ((ev = xcb_poll_for_event(c)) != NULL) {
            uint8_t type = ev->response_type & 0x7Fu;
            if (type == XCB_SELECTION_REQUEST) {
                const xcb_selection_request_event_t *q = (const xcb_selection_request_event_t *)ev;
                xcb_selection_notify_event_t say = { .response_type = XCB_SELECTION_NOTIFY, .time = q->time, .requestor = q->requestor, .selection = q->selection, .target = q->target, .property = q->property != XCB_ATOM_NONE ? q->property : q->target };
                if (q->target == a[1]) { xcb_atom_t t[2] = { a[1], kind }; xcb_change_property(c, XCB_PROP_MODE_REPLACE, q->requestor, say.property, XCB_ATOM_ATOM, 32u, 2u, t); }
                else if (q->target == kind && data != NULL && n <= part) xcb_change_property(c, XCB_PROP_MODE_REPLACE, q->requestor, say.property, kind, 8u, (uint32_t)n, data);
                else if (q->target == kind && data != NULL) {
                    int k = 0;
                    while (k < 7 && out[k].data != NULL) k++;
                    free(out[k].data);
                    out[k] = (Sending){ q->requestor, say.property, kind, 0u, malloc(n), n };
                    if (out[k].data != NULL) memcpy(out[k].data, data, n);
                    uint32_t mask = XCB_EVENT_MASK_PROPERTY_CHANGE, size = (uint32_t)n;
                    xcb_change_window_attributes(c, q->requestor, XCB_CW_EVENT_MASK, &mask);
                    xcb_change_property(c, XCB_PROP_MODE_REPLACE, q->requestor, say.property, a[2], 32u, 1u, &size);
                } else say.property = XCB_ATOM_NONE;
                xcb_send_event(c, 0u, q->requestor, 0u, (const char *)&say);
            } else if (type == XCB_PROPERTY_NOTIFY) {
                const xcb_property_notify_event_t *q = (const xcb_property_notify_event_t *)ev;
                for (int k = 0; k < 8 && q->state == XCB_PROPERTY_DELETE; k++) {
                    Sending *s = &out[k];
                    if (s->data == NULL || s->to != q->window || s->prop != q->atom) continue;
                    size_t now = s->n - s->at < part ? s->n - s->at : part;
                    xcb_change_property(c, XCB_PROP_MODE_REPLACE, s->to, s->prop, s->kind, 8u, (uint32_t)now, s->data + s->at);
                    s->at += now;
                    // An empty part says that was all.
                    if (now == 0u) { free(s->data); s->data = NULL; }
                }
            } else if (type == XCB_SELECTION_CLEAR) { free(data); data = NULL; n = 0u; }
            free(ev);
        }
        xcb_flush(c);
    }
}

int32_t pv_lx_clip_data(const uint8_t *kind, size_t kind_n, const uint8_t *data, size_t n) {
    if (kind_n >= sizeof g_clip.kind) return EINVAL;
    if (getenv("DISPLAY") == NULL) return -1;
    if (!g_clip.up) {
        g_clip.c = xcb_connect(NULL, NULL);
        if (xcb_connection_has_error(g_clip.c) || pipe2(g_clip.wake, O_CLOEXEC | O_NONBLOCK) != 0) return -1;
        xcb_screen_t *s = xcb_setup_roots_iterator(xcb_get_setup(g_clip.c)).data;
        g_clip.w = xcb_generate_id(g_clip.c);
        xcb_create_window(g_clip.c, XCB_COPY_FROM_PARENT, g_clip.w, s->root, 0, 0, 1u, 1u, 0u, XCB_WINDOW_CLASS_INPUT_ONLY, s->root_visual, 0u, NULL);
        pthread_t t;
        if (pthread_create(&t, NULL, clip_thread, NULL) != 0) return EAGAIN;
        pthread_detach(t);
        g_clip.up = true;
    }
    uint8_t *own = malloc(n > 0u ? n : 1u);
    if (own == NULL) return ENOMEM;
    if (n > 0u) memcpy(own, data, n);
    pthread_mutex_lock(&g_lock);
    free(g_clip.data);
    g_clip.data = own; g_clip.n = n; g_clip.fresh = true;
    keep(g_clip.kind, sizeof g_clip.kind, kind, kind_n);
    pthread_mutex_unlock(&g_lock);
    return write(g_clip.wake[1], "x", 1u) == 1 ? 0 : EIO;
}

// ---- dragging files out ----

static xcb_window_t aware_under(xcb_window_t at, int16_t x, int16_t y) {
    xcb_window_t found = XCB_NONE;
    for (int i = 0; i < 12 && at != XCB_NONE; i++) {
        xcb_get_property_reply_t *r = xcb_get_property_reply(g.c, xcb_get_property(g.c, 0u, at, A_aware, XCB_GET_PROPERTY_TYPE_ANY, 0u, 1u), NULL);
        bool yes = r != NULL && xcb_get_property_value_length(r) >= 4;
        free(r);
        if (yes) { found = at; break; }
        xcb_translate_coordinates_reply_t *t = xcb_translate_coordinates_reply(g.c, xcb_translate_coordinates(g.c, g.root, at, x, y), NULL);
        at = t != NULL ? t->child : XCB_NONE;
        free(t);
    }
    return found;
}

// Follows the pointer until the button is let go of. 1 when another window took the files.
int32_t pv_lx_drag(const uint8_t *paths, size_t n) {
    if (g.w == 0u || n == 0u) return -1;
    Buf list = { 0 };
    for (size_t at = 0u; at < n; at += strlen((const char *)paths + at) + 1u) { g_autofree char *u = g_filename_to_uri((const char *)paths + at, NULL, NULL); if (u != NULL) { put(&list, u, strlen(u)); put(&list, "\r\n", 2u); } }
    xcb_set_selection_owner(g.c, g.w, A_selection, XCB_CURRENT_TIME);
    xcb_grab_pointer_reply_t *gr = xcb_grab_pointer_reply(g.c, xcb_grab_pointer(g.c, 0u, g.w, XCB_EVENT_MASK_BUTTON_RELEASE | XCB_EVENT_MASK_POINTER_MOTION, XCB_GRAB_MODE_ASYNC, XCB_GRAB_MODE_ASYNC, XCB_NONE, XCB_CURSOR_NONE, XCB_CURRENT_TIME), NULL);
    bool held = gr != NULL && gr->status == XCB_GRAB_STATUS_SUCCESS, dropped = false, takes = false;
    free(gr);
    xcb_window_t over = XCB_NONE;
    int32_t taken = 0;
    time_t end = 0;
    while (held || dropped) {
        struct pollfd p = { .fd = xcb_get_file_descriptor(g.c), .events = POLLIN };
        xcb_flush(g.c);
        if (poll(&p, 1u, 200) < 0 || xcb_connection_has_error(g.c)) break;
        if (dropped && time(NULL) > end) break;
        xcb_generic_event_t *ev;
        while ((ev = xcb_poll_for_event(g.c)) != NULL) {
            uint8_t type = ev->response_type & 0x7Fu;
            if (type == XCB_MOTION_NOTIFY && held) {
                const xcb_motion_notify_event_t *m = (const xcb_motion_notify_event_t *)ev;
                xcb_window_t now = aware_under(g.root, m->root_x, m->root_y);
                if (now != over) {
                    if (over != XCB_NONE) tell(over, over, A_leave, g.w, 0u, 0u, 0u, 0u, 0u);
                    over = now; takes = false;
                    if (over != XCB_NONE) tell(over, over, A_enter, g.w, 5u << 24, A_uris, 0u, 0u, 0u);
                }
                if (over != XCB_NONE) tell(over, over, A_position, g.w, 0u, (uint32_t)(uint16_t)m->root_x << 16 | (uint16_t)m->root_y, m->time, A_copy, 0u);
            } else if (type == XCB_BUTTON_RELEASE && held) {
                const xcb_button_release_event_t *b = (const xcb_button_release_event_t *)ev;
                xcb_ungrab_pointer(g.c, b->time);
                held = false;
                if (over != XCB_NONE && takes) { tell(over, over, A_drop, g.w, 0u, b->time, 0u, 0u, 0u); dropped = true; end = time(NULL) + 5; }
                else if (over != XCB_NONE) tell(over, over, A_leave, g.w, 0u, 0u, 0u, 0u, 0u);
            } else if (type == XCB_SELECTION_REQUEST && ((const xcb_selection_request_event_t *)ev)->selection == A_selection) {
                const xcb_selection_request_event_t *q = (const xcb_selection_request_event_t *)ev;
                xcb_selection_notify_event_t say = { .response_type = XCB_SELECTION_NOTIFY, .time = q->time, .requestor = q->requestor, .selection = q->selection, .target = q->target, .property = q->target == A_uris ? q->property : XCB_ATOM_NONE };
                if (q->target == A_uris) xcb_change_property(g.c, XCB_PROP_MODE_REPLACE, q->requestor, q->property, A_uris, 8u, (uint32_t)list.n, list.s);
                xcb_send_event(g.c, 0u, q->requestor, 0u, (const char *)&say);
            } else if (type == XCB_SELECTION_NOTIFY) {
                // The files were let go of over this window.
                (void)pv_lx_event(g.c, g.w, g.root, ev);
            } else if (type == XCB_CLIENT_MESSAGE) {
                const xcb_client_message_event_t *m = (const xcb_client_message_event_t *)ev;
                if (m->type == A_status && m->data.data32[0] == over) takes = (m->data.data32[1] & 1u) != 0u;
                else if (m->type == A_finished) { taken = 1; dropped = false; }
                else (void)pv_lx_event(g.c, g.w, g.root, ev);
            }
            free(ev);
        }
    }
    drop(&list);
    // The toolkit still thinks the button is down.
    press(8, 0, 0);
    return taken;
}

#else
#include "../desk_stub.inc"
#endif
