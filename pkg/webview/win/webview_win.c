#include <windows.h>
#include <objbase.h>
#include <wincrypt.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>
#include <wchar.h>

#include "webview2/WebView2.h"
#include "../webview_abi.h"

#define PAGES 8u
#define LIST_MAX (256u * 1024u)
#define OUT_MAX 65536u
#define DIALOGS_MAX 10u
#define SERVED_MAX 2000u
#define TEXT_MAX (256 * 1024 * 1024)
#define SCHEME L"paperview-page"
#define FOLDER_PREFIX L"paperview-page-"

#define NEED(ok) do { if (!(ok)) return ERROR_INVALID_PARAMETER; } while (0)
#define RELEASE(p) do { if (p) { IUnknown_Release((IUnknown *)(p)); (p) = NULL; } } while (0)
#define W(s) ((const wchar_t *)(s))

typedef struct { wchar_t *s; size_t n, cap; } Text;

// What the page, or a script or style of it, was when it was last handed over.
typedef struct { wchar_t *path; BYTE hash[32]; } Served;

#define MAX_HOLES 16u
typedef struct {
    bool used, allowed, starting, ready, loading, visible, focused;
    bool changed;       // since it was allowed the internet, which it then lost
    uint32_t gen;
    uint32_t run; // counts the browsers started for it: a hook of an earlier one does nothing
    HWND parent;
    bool moved;         // to the window it's shown in, from the one it waited in
    pv_web_rule rule;
    wchar_t *file, *url, *args, *script;
    wchar_t *home;      // where the file's folder really is
    wchar_t *folder;    // the browser's own
    char *draft;        // shown in place of the file, as it's being edited
    size_t draft_n;
    wchar_t *stopped;   // where the page last wanted to go
    HANDLE process;
    ICoreWebView2Environment *env;
    ICoreWebView2Controller *controller;
    ICoreWebView2_28 *web;
    ICoreWebView2Find *find;
    wchar_t *term;
    wchar_t *pdf_to;
    ICoreWebView2ScriptDialogOpeningEventArgs *dialog;
    ICoreWebView2Deferral *dialog_wait;
    uint32_t dialogs;
    UINT64 navigation;
    RECT bounds, parent_at;
    int32_t holes[MAX_HOLES * 4u];
    size_t holes_n;
    double zoom;
    uint32_t fail, fail_code, pdf, pdf_code;
    double tall;        // the page's own height once it has loaded, 1 when that isn't known
    Text sites, links, files, keys, answer;
    Served *served;
    size_t served_n;
} Page;

static Page g_pages[PAGES];
static DWORD g_thread;
static HWND g_waiting; // where a page is until there's a window for it
static volatile LONG g_reapers;
static LONG g_orphans; // browsers still starting for a page that's gone

// ---- text ----

static bool text_ok(const uint16_t *s, size_t n) { return s != NULL && n > 0u && s[n - 1u] == 0u; }

static void text_add(Text *t, const wchar_t *s, size_t n) {
    if (n > LIST_MAX || t->n > LIST_MAX - n) return;
    if (t->n + n > t->cap) {
        size_t cap = (t->n + n) * 2u;
        wchar_t *next = realloc(t->s, cap * sizeof(wchar_t));
        if (next == NULL) return;
        t->s = next;
        t->cap = cap;
    }
    memcpy(t->s + t->n, s, n * sizeof(wchar_t));
    t->n += n;
}

static void text_free(Text *t) { free(t->s); *t = (Text){ 0 }; }

static void set_text(wchar_t **to, const wchar_t *s) {
    free(*to);
    *to = s != NULL ? _wcsdup(s) : NULL;
}

static uint32_t from_hr(HRESULT hr) {
    if (SUCCEEDED(hr)) return 0u;
    return HRESULT_FACILITY(hr) == FACILITY_WIN32 ? (uint32_t)HRESULT_CODE(hr) : (uint32_t)hr;
}

// ---- pages ----

static uint64_t handle_of(const Page *p) { return ((uint64_t)p->gen << 32) | (uint64_t)(p - g_pages); }

static Page *find_page(uint64_t handle) {
    uint32_t i = (uint32_t)handle;
    if (i >= PAGES || GetCurrentThreadId() != g_thread) return NULL;
    Page *p = &g_pages[i];
    return p->used && p->gen == (uint32_t)(handle >> 32) ? p : NULL;
}

#define PAGE(p, handle) Page *p = find_page(handle); if (p == NULL) return ERROR_INVALID_HANDLE

static uint32_t ask(const Page *p, uint32_t about, uint32_t flags, const wchar_t *url, const wchar_t *page, wchar_t *out) {
    static const wchar_t none[1];
    if (url == NULL) url = none;
    if (out != NULL) out[0] = 0;
    wchar_t unused[1];
    return p->rule(about, flags, (const uint16_t *)url, wcslen(url), (const uint16_t *)page, wcslen(page),
        (uint16_t *)(out != NULL ? out : unused), out != NULL ? OUT_MAX : 0u);
}

static void fail_page(Page *p, uint32_t kind, uint32_t code) {
    p->fail = kind;
    p->fail_code = code;
    p->loading = false;
}

// ---- hooks: every handler WebView2 takes is an object with one method of this shape ----

typedef HRESULT (*HookFn)(Page *p, void *a, void *b);
typedef struct Hook Hook;
typedef struct {
    HRESULT (STDMETHODCALLTYPE *QueryInterface)(Hook *, REFIID, void **);
    ULONG (STDMETHODCALLTYPE *AddRef)(Hook *);
    ULONG (STDMETHODCALLTYPE *Release)(Hook *);
    HRESULT (STDMETHODCALLTYPE *Invoke)(Hook *, void *, void *);
} HookVtbl;
struct Hook {
    const HookVtbl *lpVtbl;
    LONG refs;
    const IID *iid;
    uint64_t page;
    uint32_t run;
    HookFn fn;
    wchar_t *folder; // of the browser it's waiting for
};

static HRESULT on_environment(Page *p, void *a, void *b);
typedef struct { RECT want; HRGN shape; } Hole;

static BOOL CALLBACK cut_hole(HWND w, LPARAM arg) {
    Hole *h = (Hole *)arg;
    wchar_t name[32];
    RECT r;
    if (GetClassNameW(w, name, 32) == 0 || wcsncmp(name, L"Chrome_WidgetWin", 16) != 0 || !GetWindowRect(w, &r)) return TRUE;
    (void)MapWindowPoints(NULL, GetParent(w), (POINT *)&r, 2u);
    if (!EqualRect(&r, &h->want)) return TRUE;
    HRGN own = NULL;
    if (h->shape != NULL) {
        own = CreateRectRgn(0, 0, 0, 0);
        if (own != NULL) (void)CombineRgn(own, h->shape, NULL, RGN_COPY);
    }
    // Windows owns the region from here.
    (void)SetWindowRgn(w, own, TRUE);
    return FALSE;
}

// Leaves out what floats over the page. Before there's a browser to do it to, on_controller does.
static void cut_holes(const Page *p) {
    const int32_t *at = p->holes;
    size_t n = p->holes_n;
    Hole hole = { .want = p->bounds, .shape = NULL };
    // As round as what lies over the page: 12 points.
    int round = MulDiv(24, (int)GetDpiForWindow(p->parent), 96);
    if (n >= 4u) hole.shape = CreateRectRgn(0, 0, p->bounds.right - p->bounds.left, p->bounds.bottom - p->bounds.top);
    for (size_t i = 0u; i + 4u <= n && hole.shape != NULL; i += 4u) {
        int left = at[i] - p->bounds.left, top = at[i + 1u] - p->bounds.top;
        HRGN gone = CreateRoundRectRgn(left, top, left + at[i + 2u] + 1, top + at[i + 3u] + 1, round, round);
        if (gone == NULL) continue;
        (void)CombineRgn(hole.shape, hole.shape, gone, RGN_DIFF);
        (void)DeleteObject(gone);
    }
    (void)EnumChildWindows(p->parent, cut_hole, (LPARAM)&hole);
    if (hole.shape != NULL) (void)DeleteObject(hole.shape);
}

static HRESULT on_controller(Page *p, void *a, void *b);
static void abandon(const Hook *h, void *made);

static ULONG STDMETHODCALLTYPE hook_ref(Hook *h) { return (ULONG)InterlockedIncrement(&h->refs); }
static ULONG STDMETHODCALLTYPE hook_unref(Hook *h) {
    LONG n = InterlockedDecrement(&h->refs);
    if (n == 0) { free(h->folder); free(h); }
    return (ULONG)n;
}
static HRESULT STDMETHODCALLTYPE hook_query(Hook *h, REFIID iid, void **out) {
    *out = NULL;
    if (!IsEqualIID(iid, &IID_IUnknown) && !IsEqualIID(iid, h->iid)) return E_NOINTERFACE;
    *out = h;
    hook_ref(h);
    return S_OK;
}
static HRESULT STDMETHODCALLTYPE hook_invoke(Hook *h, void *a, void *b) {
    Page *p = find_page(h->page);
    if (p != NULL && p->run != h->run) p = NULL;
    if (p == NULL && h->folder != NULL) { abandon(h, b); return S_OK; }
    return h->fn(p, a, b);
}
static const HookVtbl g_hook = { hook_query, hook_ref, hook_unref, hook_invoke };

static Hook *hook(const Page *p, const IID *iid, HookFn fn) {
    Hook *h = malloc(sizeof(Hook));
    if (h != NULL) *h = (Hook){ &g_hook, 1, iid, handle_of(p), p->run, fn, fn == on_environment || fn == on_controller ? _wcsdup(p->folder) : NULL };
    return h;
}

// Calls `call` with `h` standing for a new handler, and says how it went.
#define WITH_HOOK(hr, p, Handler, fn, call) do { \
    Hook *hk = hook(p, &IID_##Handler, fn); \
    Handler *h = (Handler *)hk; \
    (hr) = hk == NULL ? E_OUTOFMEMORY : (call); \
    if (hk != NULL) hook_unref(hk); \
} while (0)

// ---- the browser's options ----

typedef struct Face Face;
typedef struct { LONG refs; const wchar_t *args; Face *faces; } Options;
struct Face { const void *lpVtbl; const IID *iid; Options *own; BOOL value; };
enum { FACES = 7 };

static ULONG STDMETHODCALLTYPE face_ref(Face *f) { return (ULONG)InterlockedIncrement(&f->own->refs); }
static ULONG STDMETHODCALLTYPE face_unref(Face *f) {
    Options *o = f->own;
    LONG n = InterlockedDecrement(&o->refs);
    if (n == 0) {
        free((void *)o->args);
        free(o->faces);
        free(o);
    }
    return (ULONG)n;
}
static HRESULT STDMETHODCALLTYPE face_query(Face *f, REFIID iid, void **out) {
    *out = NULL;
    for (int i = 0; i < FACES - 1; i++) {
        Face *g = &f->own->faces[i];
        if (!IsEqualIID(iid, g->iid) && !(i == 0 && IsEqualIID(iid, &IID_IUnknown))) continue;
        *out = g;
        face_ref(g);
        return S_OK;
    }
    return E_NOINTERFACE;
}

static HRESULT give(const wchar_t *s, LPWSTR *out) {
    size_t bytes = (wcslen(s) + 1u) * sizeof(wchar_t);
    *out = CoTaskMemAlloc(bytes);
    if (*out == NULL) return E_OUTOFMEMORY;
    memcpy(*out, s, bytes);
    return S_OK;
}
static HRESULT STDMETHODCALLTYPE face_get(Face *f, BOOL *out) { *out = f->value; return S_OK; }
static HRESULT STDMETHODCALLTYPE face_set(Face *f, BOOL v) { (void)f; (void)v; return E_NOTIMPL; }
static HRESULT STDMETHODCALLTYPE face_set_text(Face *f, LPCWSTR v) { (void)f; (void)v; return E_NOTIMPL; }
static HRESULT STDMETHODCALLTYPE args_get(Face *f, LPWSTR *out) { return give(f->own->args, out); }
static HRESULT STDMETHODCALLTYPE language_get(Face *f, LPWSTR *out) { (void)f; *out = NULL; return S_OK; }
// The oldest there is: what an older browser lacks is found missing when it's asked for.
static HRESULT STDMETHODCALLTYPE version_get(Face *f, LPWSTR *out) { (void)f; return give(L"86.0.616.0", out); }
static HRESULT STDMETHODCALLTYPE scheme_name(Face *f, LPWSTR *out) { (void)f; return give(SCHEME, out); }
static HRESULT STDMETHODCALLTYPE scheme_origins(Face *f, UINT32 *n, LPWSTR **out) { (void)f; *n = 0; *out = NULL; return S_OK; }
static HRESULT STDMETHODCALLTYPE scheme_set_origins(Face *f, UINT32 n, LPCWSTR *v) { (void)f; (void)n; (void)v; return E_NOTIMPL; }
static HRESULT STDMETHODCALLTYPE schemes_get(Face *f, UINT32 *n, ICoreWebView2CustomSchemeRegistration ***out) {
    *n = 0;
    *out = CoTaskMemAlloc(sizeof(void *));
    if (*out == NULL) return E_OUTOFMEMORY;
    Face *scheme = &f->own->faces[FACES - 1];
    face_ref(scheme);
    (*out)[0] = (ICoreWebView2CustomSchemeRegistration *)scheme;
    *n = 1;
    return S_OK;
}
static HRESULT STDMETHODCALLTYPE schemes_set(Face *f, UINT32 n, ICoreWebView2CustomSchemeRegistration **v) { (void)f; (void)n; (void)v; return E_NOTIMPL; }
static HRESULT STDMETHODCALLTYPE scheme_query(Face *f, REFIID iid, void **out) {
    *out = NULL;
    if (!IsEqualIID(iid, f->iid) && !IsEqualIID(iid, &IID_IUnknown)) return E_NOINTERFACE;
    *out = f;
    face_ref(f);
    return S_OK;
}

static const void *const g_base[] = { face_query, face_ref, face_unref, args_get, face_set_text, language_get, face_set_text, version_get, face_set_text, face_get, face_set };
static const void *const g_flag[] = { face_query, face_ref, face_unref, face_get, face_set };
static const void *const g_schemes[] = { face_query, face_ref, face_unref, schemes_get, schemes_set };
static const void *const g_scheme[] = { scheme_query, face_ref, face_unref, scheme_name, face_get, face_set, scheme_origins, scheme_set_origins, face_get, face_set };
static_assert(sizeof(g_base) == sizeof(ICoreWebView2EnvironmentOptionsVtbl));
static_assert(sizeof(g_schemes) == sizeof(ICoreWebView2EnvironmentOptions4Vtbl));
static_assert(sizeof(g_scheme) == sizeof(ICoreWebView2CustomSchemeRegistrationVtbl));

static Face *options(const wchar_t *args) {
    Options *o = calloc(1, sizeof(Options));
    Face *f = calloc(FACES, sizeof(Face));
    wchar_t *own = _wcsdup(args);
    if (o == NULL || f == NULL || own == NULL) {
        free(o);
        free(f);
        free(own);
        return NULL;
    }
    *o = (Options){ 1, own, f };
    f[0] = (Face){ g_base, &IID_ICoreWebView2EnvironmentOptions, o, FALSE };    // no single sign-on
    f[1] = (Face){ g_flag, &IID_ICoreWebView2EnvironmentOptions2, o, TRUE };    // the folder is ours alone
    f[2] = (Face){ g_flag, &IID_ICoreWebView2EnvironmentOptions3, o, TRUE };    // no crash reports to Microsoft
    f[3] = (Face){ g_schemes, &IID_ICoreWebView2EnvironmentOptions4, o, FALSE };
    f[4] = (Face){ g_flag, &IID_ICoreWebView2EnvironmentOptions5, o, FALSE };   // no tracking lists to fetch
    f[5] = (Face){ g_flag, &IID_ICoreWebView2EnvironmentOptions6, o, FALSE };   // no extensions
    f[6] = (Face){ g_scheme, &IID_ICoreWebView2CustomSchemeRegistration, o, TRUE }; // secure, with a site in it
    return f;
}

// ---- the browser's folder ----

static void delete_tree(wchar_t *path, size_t n, int depth) {
    if (n + 262u > 32767u || depth > 40) return;
    memcpy(path + n, L"\\*", 3u * sizeof(wchar_t));
    WIN32_FIND_DATAW d;
    HANDLE all = FindFirstFileExW(path, FindExInfoBasic, &d, FindExSearchNameMatch, NULL, 0u);
    if (all != INVALID_HANDLE_VALUE) {
        do {
            if (wcscmp(d.cFileName, L".") == 0 || wcscmp(d.cFileName, L"..") == 0) continue;
            size_t len = wcslen(d.cFileName);
            path[n] = L'\\';
            memcpy(path + n + 1u, d.cFileName, (len + 1u) * sizeof(wchar_t));
            if (d.dwFileAttributes & FILE_ATTRIBUTE_READONLY) (void)SetFileAttributesW(path, FILE_ATTRIBUTE_NORMAL);
            if (!(d.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY)) (void)DeleteFileW(path);
            else if (d.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) (void)RemoveDirectoryW(path);
            else delete_tree(path, n + 1u + len, depth + 1);
        } while (FindNextFileW(all, &d));
        FindClose(all);
    }
    path[n] = 0;
    (void)RemoveDirectoryW(path);
}

typedef struct { HANDLE process; wchar_t path[32768]; } Reaper;

// The browser holds on to its files until some time after its last page closes.
static DWORD WINAPI reap(void *arg) {
    Reaper *r = arg;
    if (r->process != NULL) {
        (void)WaitForSingleObject(r->process, 15000u);
        CloseHandle(r->process);
    }
    for (int i = 0; i < 60; i++) {
        delete_tree(r->path, wcslen(r->path), 0);
        if (GetFileAttributesW(r->path) == INVALID_FILE_ATTRIBUTES) break;
        Sleep(100u);
    }
    free(r);
    (void)InterlockedDecrement(&g_reapers);
    return 0u;
}

// Takes over `process`.
static void drop_folder(const wchar_t *folder, HANDLE process) {
    Reaper *r = malloc(sizeof(Reaper));
    HANDLE t = NULL;
    if (r != NULL && swprintf_s(r->path, 32768u, L"\\\\?\\%s", folder) > 0) {
        r->process = process;
        (void)InterlockedIncrement(&g_reapers);
        t = CreateThread(NULL, 0u, reap, r, 0u, NULL);
        if (t == NULL) (void)InterlockedDecrement(&g_reapers);
    }
    if (t != NULL) { CloseHandle(t); return; }
    free(r);
    if (process != NULL) CloseHandle(process);
}

static bool temp_path(wchar_t out[MAX_PATH + 1]) {
    DWORD n = GetTempPathW(MAX_PATH + 1, out);
    return n > 0u && n <= MAX_PATH;
}

// Folders a Paperview that crashed left behind.
static void sweep(void) {
    wchar_t temp[MAX_PATH + 1], path[2 * MAX_PATH];
    if (!temp_path(temp) || swprintf_s(path, 2 * MAX_PATH, L"%s%s*", temp, FOLDER_PREFIX) < 0) return;
    WIN32_FIND_DATAW d;
    HANDLE all = FindFirstFileW(path, &d);
    if (all == INVALID_HANDLE_VALUE) return;
    do {
        if (!(d.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) || (d.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT)) continue;
        wchar_t *end = NULL;
        DWORD pid = wcstoul(d.cFileName + wcslen(FOLDER_PREFIX), &end, 10);
        if (pid == 0u || end == NULL || *end != L'-') continue;
        HANDLE running = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
        DWORD why = GetLastError();
        if (running != NULL) { CloseHandle(running); continue; }
        if (why == ERROR_INVALID_PARAMETER && swprintf_s(path, 2 * MAX_PATH, L"%s%s", temp, d.cFileName) > 0) drop_folder(path, NULL);
    } while (FindNextFileW(all, &d));
    FindClose(all);
}

static uint32_t make_folder(wchar_t **out) {
    wchar_t temp[MAX_PATH + 1], path[2 * MAX_PATH];
    GUID id;
    if (!temp_path(temp)) return ERROR_PATH_NOT_FOUND;
    if (FAILED(CoCreateGuid(&id))) return ERROR_GEN_FAILURE;
    if (swprintf_s(path, 2 * MAX_PATH, L"%s%s%lu-%08lx%04x%04x", temp, FOLDER_PREFIX, GetCurrentProcessId(), id.Data1, id.Data2, id.Data3) < 0) return ERROR_FILENAME_EXCED_RANGE;
    if (!CreateDirectoryW(path, NULL)) return GetLastError();
    set_text(out, path);
    return *out != NULL ? 0u : ERROR_NOT_ENOUGH_MEMORY;
}

// ---- files ----

// Streams the very file that was checked: opening it again by name could find another.
typedef struct { IStreamVtbl *lpVtbl; LONG refs; HANDLE file; } FileStream;

static ULONG STDMETHODCALLTYPE fs_ref(IStream *s) { return (ULONG)InterlockedIncrement(&((FileStream *)s)->refs); }
static ULONG STDMETHODCALLTYPE fs_unref(IStream *s) {
    FileStream *f = (FileStream *)s;
    LONG n = InterlockedDecrement(&f->refs);
    if (n == 0) { CloseHandle(f->file); free(f); }
    return (ULONG)n;
}
static HRESULT STDMETHODCALLTYPE fs_query(IStream *s, REFIID iid, void **out) {
    *out = NULL;
    if (!IsEqualIID(iid, &IID_IUnknown) && !IsEqualIID(iid, &IID_ISequentialStream) && !IsEqualIID(iid, &IID_IStream) && !IsEqualIID(iid, &IID_IAgileObject)) return E_NOINTERFACE;
    *out = s;
    fs_ref(s);
    return S_OK;
}
static HRESULT STDMETHODCALLTYPE fs_read(IStream *s, void *to, ULONG n, ULONG *got) {
    DWORD done = 0u;
    BOOL ok = ReadFile(((FileStream *)s)->file, to, n, &done, NULL);
    if (got != NULL) *got = done;
    return !ok ? HRESULT_FROM_WIN32(GetLastError()) : done < n ? S_FALSE : S_OK;
}
static HRESULT STDMETHODCALLTYPE fs_seek(IStream *s, LARGE_INTEGER by, DWORD from, ULARGE_INTEGER *at) {
    LARGE_INTEGER now;
    if (from > FILE_END) return STG_E_INVALIDFUNCTION;
    if (!SetFilePointerEx(((FileStream *)s)->file, by, &now, from)) return HRESULT_FROM_WIN32(GetLastError());
    if (at != NULL) at->QuadPart = (ULONGLONG)now.QuadPart;
    return S_OK;
}
static HRESULT STDMETHODCALLTYPE fs_stat(IStream *s, STATSTG *st, DWORD how) {
    LARGE_INTEGER size;
    (void)how;
    if (!GetFileSizeEx(((FileStream *)s)->file, &size)) return HRESULT_FROM_WIN32(GetLastError());
    *st = (STATSTG){ .type = STGTY_STREAM, .cbSize.QuadPart = (ULONGLONG)size.QuadPart };
    return S_OK;
}
static HRESULT STDMETHODCALLTYPE fs_write(IStream *s, const void *b, ULONG n, ULONG *done) { (void)s; (void)b; (void)n; (void)done; return STG_E_ACCESSDENIED; }
static HRESULT STDMETHODCALLTYPE fs_size(IStream *s, ULARGE_INTEGER n) { (void)s; (void)n; return STG_E_ACCESSDENIED; }
static HRESULT STDMETHODCALLTYPE fs_copy(IStream *s, IStream *to, ULARGE_INTEGER n, ULARGE_INTEGER *r, ULARGE_INTEGER *w) { (void)s; (void)to; (void)n; (void)r; (void)w; return E_NOTIMPL; }
static HRESULT STDMETHODCALLTYPE fs_commit(IStream *s, DWORD f) { (void)s; (void)f; return S_OK; }
static HRESULT STDMETHODCALLTYPE fs_revert(IStream *s) { (void)s; return E_NOTIMPL; }
static HRESULT STDMETHODCALLTYPE fs_lock(IStream *s, ULARGE_INTEGER a, ULARGE_INTEGER n, DWORD t) { (void)s; (void)a; (void)n; (void)t; return STG_E_INVALIDFUNCTION; }
static HRESULT STDMETHODCALLTYPE fs_clone(IStream *s, IStream **out) { (void)s; *out = NULL; return E_NOTIMPL; }
static IStreamVtbl g_stream = { fs_query, fs_ref, fs_unref, fs_read, fs_write, fs_seek, fs_size, fs_copy, fs_commit, fs_revert, fs_lock, fs_lock, fs_stat, fs_clone };

static IStream *stream_of(HANDLE file) {
    FileStream *f = malloc(sizeof(FileStream));
    if (f != NULL) *f = (FileStream){ &g_stream, 1, file };
    return (IStream *)f;
}

static bool real_path(HANDLE h, wchar_t *out) {
    DWORD n = GetFinalPathNameByHandleW(h, out, OUT_MAX, FILE_NAME_NORMALIZED | VOLUME_NAME_DOS);
    if (n == 0u) n = GetFinalPathNameByHandleW(h, out, OUT_MAX, FILE_NAME_OPENED | VOLUME_NAME_DOS);
    return n > 0u && n < OUT_MAX;
}

static bool leads_away(const wchar_t *path) {
    HANDLE h = CreateFileW(path, FILE_READ_ATTRIBUTES, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT, NULL);
    if (h == INVALID_HANDLE_VALUE) return true;
    FILE_ATTRIBUTE_TAG_INFO t = { 0 };
    BOOL ok = GetFileInformationByHandleEx(h, FileAttributeTagInfo, &t, sizeof(t));
    CloseHandle(h);
    // 0x80000023 to 26 are WSL's sockets, pipes and devices, which can keep whoever opens them waiting.
    return !ok || ((t.FileAttributes & FILE_ATTRIBUTE_REPARSE_POINT)
        && (IsReparseTagNameSurrogate(t.ReparseTag) || (t.ReparseTag >= 0x80000023u && t.ReparseTag <= 0x80000026u)));
}

// Opens a file of the page for reading and fills in its headers. A link on the way to it is refused
// before it's followed: one to another computer would send that computer the user's credentials.
static HANDLE open_file(const Page *p, wchar_t *path, bool page, wchar_t *headers) {
    if (!page) {
        const wchar_t *name = wcsrchr(p->file, L'\\');
        size_t home = name != NULL ? (size_t)(name - p->file) + 1u : 0u;
        if (wcslen(path) <= home) return INVALID_HANDLE_VALUE;
        for (wchar_t *s = path + home;; s++) {
            if (*s != L'\\' && *s != 0) continue;
            wchar_t was = *s;
            *s = 0;
            bool away = leads_away(path);
            *s = was;
            if (away) { SetLastError(ERROR_ACCESS_DENIED); return INVALID_HANDLE_VALUE; }
            if (was == 0) break;
        }
    }
    HANDLE h = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_EXISTING, FILE_FLAG_SEQUENTIAL_SCAN | SECURITY_SQOS_PRESENT | SECURITY_ANONYMOUS, NULL);
    if (h == INVALID_HANDLE_VALUE) return h;
    wchar_t *real = malloc(OUT_MAX * sizeof(wchar_t));
    bool ok = real != NULL && GetFileType(h) == FILE_TYPE_DISK && real_path(h, real)
        && (headers == NULL || ask(p, PV_ASK_FILE, page ? 1u : 0u, real, p->home, headers) == PV_PASS);
    free(real);
    if (ok) return h;
    CloseHandle(h);
    SetLastError(ERROR_ACCESS_DENIED);
    return INVALID_HANDLE_VALUE;
}

static IStream *stream_of_bytes(const char *lead, size_t lead_n, const char *text, size_t n) {
    HGLOBAL g = GlobalAlloc(GMEM_MOVEABLE, lead_n + n + 1u);
    char *to = g != NULL ? GlobalLock(g) : NULL;
    IStream *s = NULL;
    if (to == NULL) { if (g != NULL) GlobalFree(g); return NULL; }
    memcpy(to, lead, lead_n);
    if (n > 0u) memcpy(to + lead_n, text, n);
    GlobalUnlock(g);
    if (FAILED(CreateStreamOnHGlobal(g, TRUE, &s))) { GlobalFree(g); return NULL; }
    ULARGE_INTEGER whole = { .QuadPart = lead_n + n };
    (void)s->lpVtbl->SetSize(s, whole);
    return s;
}

// ---- what the user agreed to ----

static void forget_served(Page *p) {
    for (size_t i = 0u; i < p->served_n; i++) free(p->served[i].path);
    free(p->served);
    p->served = NULL;
    p->served_n = 0u;
}

// Line endings and the mark at the start don't count, as the editor's differ from the file's.
static bool hash_of(const char *text, size_t n, BYTE hash[32]) {
    char *own = malloc(n + 1u);
    if (own == NULL) return false;
    size_t k = 0u;
    for (size_t i = n >= 3u && memcmp(text, "\xEF\xBB\xBF", 3u) == 0 ? 3u : 0u; i < n; i++) if (text[i] != '\r') own[k++] = text[i];
    DWORD size = 32u;
    bool ok = k <= MAXDWORD && CryptHashCertificate2(L"SHA256", 0u, NULL, (const BYTE *)own, (DWORD)k, hash, &size) && size == 32u;
    free(own);
    return ok;
}

// Whether the page may have this while it's allowed the internet. With another text in it, or in its
// scripts or styles, than when the user agreed, it could send off what another file says.
static bool still_agreed(Page *p, const wchar_t *path, const char *text, size_t n) {
    BYTE hash[32];
    if (!hash_of(text, n, hash)) return !p->allowed;
    Served *old = NULL;
    for (size_t i = 0u; i < p->served_n && old == NULL; i++) if (_wcsicmp(p->served[i].path, path) == 0) old = &p->served[i];
    if (old != NULL) {
        bool same = memcmp(old->hash, hash, 32u) == 0;
        if (p->allowed) return same;
        memcpy(old->hash, hash, 32u);
        return true;
    }
    Served *more = p->served_n < SERVED_MAX ? realloc(p->served, (p->served_n + 1u) * sizeof(Served)) : NULL;
    if (more == NULL) return !p->allowed;
    p->served = more;
    Served *s = &more[p->served_n];
    s->path = _wcsdup(path);
    if (s->path == NULL) return !p->allowed;
    memcpy(s->hash, hash, 32u);
    p->served_n++;
    return true;
}

static char *read_whole(HANDLE f, size_t *n) {
    LARGE_INTEGER size;
    if (!GetFileSizeEx(f, &size) || size.QuadPart > TEXT_MAX) return NULL;
    char *text = malloc((size_t)size.QuadPart + 1u);
    DWORD got = 0u;
    *n = 0u;
    while (text != NULL && *n < (size_t)size.QuadPart && ReadFile(f, text + *n, (DWORD)((size_t)size.QuadPart - *n), &got, NULL) && got > 0u) *n += got;
    return text;
}

// ---- what the page does ----

static void add_site(Page *p, const wchar_t *site) {
    size_t n = wcslen(site);
    if (n > 0u && n <= 255u && p->sites.n == 0u) text_add(&p->sites, site, n + 1u);
}

static HRESULT on_request(Page *p, void *sender, void *b) {
    ICoreWebView2WebResourceRequestedEventArgs *args = b;
    ICoreWebView2WebResourceRequest *req = NULL;
    ICoreWebView2WebResourceResponse *res = NULL;
    IStream *body = NULL;
    LPWSTR url = NULL;
    (void)sender;
    if (p == NULL) return E_ABORT;
    wchar_t *out = malloc(OUT_MAX * sizeof(wchar_t)), *headers = malloc(OUT_MAX * sizeof(wchar_t));
    uint32_t answer = PV_STOP;
    if (out != NULL && headers != NULL && SUCCEEDED(ICoreWebView2WebResourceRequestedEventArgs_get_Request(args, &req)) && SUCCEEDED(ICoreWebView2WebResourceRequest_get_Uri(req, &url)))
        answer = ask(p, PV_ASK_REQUEST, p->allowed ? 1u : 0u, url, p->file, out);
    // A link the user followed is asked for here too, after `leave` stopped it. The page itself didn't want it.
    if (answer == PV_WANTS_WEB && !(p->stopped != NULL && wcscmp(p->stopped, url) == 0)) add_site(p, out);
    if (answer == PV_PAGE || answer == PV_FILE) {
        HANDLE f = open_file(p, answer == PV_PAGE ? p->file : out, answer == PV_PAGE, headers);
        if (f == INVALID_HANDLE_VALUE) { if (answer == PV_PAGE) fail_page(p, PV_FAIL_FILE, GetLastError()); }
        else if (answer == PV_PAGE || wcsstr(headers, L"text/javascript") != NULL || wcsstr(headers, L"text/css") != NULL) {
            bool draft = answer == PV_PAGE && p->draft != NULL;
            size_t n = draft ? p->draft_n : 0u;
            char *text = draft ? p->draft : read_whole(f, &n);
            CloseHandle(f);
            if (text != NULL && still_agreed(p, answer == PV_PAGE ? p->file : out, text, n)) body = stream_of_bytes("\xEF\xBB\xBF", draft ? 3u : 0u, text, n);
            else if (text != NULL) { p->allowed = false; p->changed = true; }
            if (!draft) free(text);
        }
        else if ((body = stream_of(f)) == NULL) CloseHandle(f);
    }
    HRESULT hr = S_OK;
    if (answer != PV_PASS) {
        hr = body != NULL ? ICoreWebView2Environment_CreateWebResourceResponse(p->env, body, 200, L"OK", headers, &res)
                          : ICoreWebView2Environment_CreateWebResourceResponse(p->env, NULL, answer == PV_WANTS_WEB ? 403 : 404, L"Blocked", L"Cache-Control: no-store", &res);
        if (SUCCEEDED(hr)) hr = ICoreWebView2WebResourceRequestedEventArgs_put_Response(args, res);
        // Without an answer of ours the request would go out.
        if (FAILED(hr) || p->changed) (void)ICoreWebView2_28_Stop(p->web);
    }
    RELEASE(res);
    RELEASE(body);
    RELEASE(req);
    CoTaskMemFree(url);
    free(out);
    free(headers);
    return hr;
}

// Keeps a link or file the user went for. Returns whether the page may go there itself.
static bool follow(Page *p, uint32_t about, uint32_t flags, const wchar_t *url) {
    wchar_t *out = malloc(OUT_MAX * sizeof(wchar_t));
    if (out == NULL) return false;
    uint32_t answer = ask(p, about, flags, url, p->file, out);
    if (answer == PV_LINK) text_add(&p->links, out, wcslen(out) + 1u);
    if (answer == PV_FILE) {
        HANDLE f = open_file(p, out, false, NULL);
        if (f != INVALID_HANDLE_VALUE) {
            CloseHandle(f);
            text_add(&p->files, out, wcslen(out) + 1u);
        }
    }
    free(out);
    return answer == PV_PASS;
}

static HRESULT leave(Page *p, ICoreWebView2NavigationStartingEventArgs *args, uint32_t frame) {
    LPWSTR url = NULL;
    BOOL user = FALSE;
    bool pass = false;
    if (p != NULL && SUCCEEDED(ICoreWebView2NavigationStartingEventArgs_get_Uri(args, &url))) {
        (void)ICoreWebView2NavigationStartingEventArgs_get_IsUserInitiated(args, &user);
        pass = follow(p, PV_ASK_LEAVE, frame | (user ? 2u : 0u), url);
        if (!frame && !pass) set_text(&p->stopped, url);
    }
    CoTaskMemFree(url);
    if (!pass) return ICoreWebView2NavigationStartingEventArgs_put_Cancel(args, TRUE);
    if (!frame) {
        (void)ICoreWebView2NavigationStartingEventArgs_get_NavigationId(args, &p->navigation);
        p->loading = true;
        p->fail = PV_FAIL_NONE;
        p->dialogs = 0u;
    }
    return S_OK;
}
static HRESULT on_leave(Page *p, void *s, void *args) { (void)s; return leave(p, args, 0u); }
static HRESULT on_frame_leave(Page *p, void *s, void *args) { (void)s; return leave(p, args, 1u); }

static HRESULT on_content(Page *p, void *s, void *args) {
    (void)s; (void)args;
    if (p != NULL) p->ready = true;
    return S_OK;
}

static HRESULT on_tall(Page *p, void *a, void *b) {
    if (p == NULL) return S_OK;
    const wchar_t *said = SUCCEEDED((HRESULT)(intptr_t)a) && b != NULL ? wcsstr((const wchar_t *)b, L"\"value\":") : NULL;
    double n = said != NULL ? wcstod(said + 8, NULL) : 1.0;
    p->tall = n >= 1.0 && n < 1.0e7 ? n : 1.0;
    return S_OK;
}

// Its height, or 2 for one with nothing to see.
static void measure(Page *p) {
    HRESULT hr;
    WITH_HOOK(hr, p, ICoreWebView2CallDevToolsProtocolMethodCompletedHandler, on_tall, ICoreWebView2_28_CallDevToolsProtocolMethod(p->web, L"Runtime.evaluate", L"{\"expression\":\"(b=>!b?1:!b.innerText.trim()&&!b.querySelector('img,svg,canvas,video,iframe,input,button')?2:Math.max(b.offsetHeight,3))(document.body)\",\"returnByValue\":true}", h));
    p->tall = SUCCEEDED(hr) ? 0.0 : 1.0;
}

static HRESULT on_answer(Page *p, void *a, void *b) {
    if (p == NULL) return S_OK;
    const wchar_t *said = SUCCEEDED((HRESULT)(intptr_t)a) && b != NULL ? (const wchar_t *)b : L" ";
    p->answer.n = 0u;
    size_t n = wcslen(said);
    if (n > LIST_MAX) { said = L" "; n = 1u; }
    text_add(&p->answer, said, n);
    return S_OK;
}
static HRESULT on_done(Page *p, void *a, void *b) { (void)p; (void)a; (void)b; return S_OK; }

uint32_t pv_web_run(uint64_t handle, const uint16_t *script, size_t script_n, uint32_t keep) {
    NEED(text_ok(script, script_n));
    PAGE(p, handle);
    if (p->web == NULL || !p->ready) return ERROR_NOT_READY;
    HRESULT hr;
    WITH_HOOK(hr, p, ICoreWebView2CallDevToolsProtocolMethodCompletedHandler, keep ? on_answer : on_done, ICoreWebView2_28_CallDevToolsProtocolMethod(p->web, L"Runtime.evaluate", W(script), h));
    return from_hr(hr);
}

static HRESULT on_loaded(Page *p, void *s, void *b) {
    ICoreWebView2NavigationCompletedEventArgs *args = b;
    UINT64 id = 0u;
    BOOL ok = FALSE;
    COREWEBVIEW2_WEB_ERROR_STATUS why = COREWEBVIEW2_WEB_ERROR_STATUS_UNKNOWN;
    (void)s;
    if (p == NULL) return S_OK;
    (void)ICoreWebView2NavigationCompletedEventArgs_get_NavigationId(args, &id);
    if (id != p->navigation) return S_OK;
    (void)ICoreWebView2NavigationCompletedEventArgs_get_IsSuccess(args, &ok);
    (void)ICoreWebView2NavigationCompletedEventArgs_get_WebErrorStatus(args, &why);
    p->loading = false;
    p->tall = 1.0;
    if (ok) measure(p);
    if (!ok && why != COREWEBVIEW2_WEB_ERROR_STATUS_OPERATION_CANCELED && p->fail == PV_FAIL_NONE) fail_page(p, PV_FAIL_LOAD, (uint32_t)why);
    return S_OK;
}

static HRESULT on_new_window(Page *p, void *s, void *b) {
    ICoreWebView2NewWindowRequestedEventArgs *args = b;
    LPWSTR url = NULL;
    BOOL user = FALSE;
    (void)s;
    HRESULT hr = ICoreWebView2NewWindowRequestedEventArgs_put_Handled(args, TRUE);
    if (p != NULL && SUCCEEDED(ICoreWebView2NewWindowRequestedEventArgs_get_Uri(args, &url))) {
        (void)ICoreWebView2NewWindowRequestedEventArgs_get_IsUserInitiated(args, &user);
        (void)follow(p, PV_ASK_LINK, user ? 2u : 0u, url);
    }
    CoTaskMemFree(url);
    return hr;
}

static HRESULT on_permission(Page *p, void *s, void *b) {
    ICoreWebView2PermissionRequestedEventArgs3 *args = NULL;
    (void)p; (void)s;
    if (SUCCEEDED(IUnknown_QueryInterface((IUnknown *)b, &IID_ICoreWebView2PermissionRequestedEventArgs3, (void **)&args))) {
        (void)ICoreWebView2PermissionRequestedEventArgs3_put_SavesInProfile(args, FALSE);
        (void)ICoreWebView2PermissionRequestedEventArgs3_put_Handled(args, TRUE);
        RELEASE(args);
    }
    return ICoreWebView2PermissionRequestedEventArgs_put_State((ICoreWebView2PermissionRequestedEventArgs *)b, COREWEBVIEW2_PERMISSION_STATE_DENY);
}

static HRESULT on_download(Page *p, void *s, void *args) {
    (void)p; (void)s;
    (void)ICoreWebView2DownloadStartingEventArgs_put_Handled((ICoreWebView2DownloadStartingEventArgs *)args, TRUE);
    return ICoreWebView2DownloadStartingEventArgs_put_Cancel((ICoreWebView2DownloadStartingEventArgs *)args, TRUE);
}
static HRESULT on_save_as(Page *p, void *s, void *args) { (void)p; (void)s; return ICoreWebView2SaveAsUIShowingEventArgs_put_Cancel((ICoreWebView2SaveAsUIShowingEventArgs *)args, TRUE); }
static HRESULT on_capture(Page *p, void *s, void *args) { (void)p; (void)s; return ICoreWebView2ScreenCaptureStartingEventArgs_put_Cancel((ICoreWebView2ScreenCaptureStartingEventArgs *)args, TRUE); }
static HRESULT on_sign_in(Page *p, void *s, void *args) { (void)p; (void)s; return ICoreWebView2BasicAuthenticationRequestedEventArgs_put_Cancel((ICoreWebView2BasicAuthenticationRequestedEventArgs *)args, TRUE); }
static HRESULT on_certificate(Page *p, void *s, void *args) { (void)p; (void)s; return ICoreWebView2ClientCertificateRequestedEventArgs_put_Cancel((ICoreWebView2ClientCertificateRequestedEventArgs *)args, TRUE); }
static HRESULT on_other_app(Page *p, void *s, void *args) { (void)p; (void)s; return ICoreWebView2LaunchingExternalUriSchemeEventArgs_put_Cancel((ICoreWebView2LaunchingExternalUriSchemeEventArgs *)args, TRUE); }

static void end_dialog(Page *p) {
    if (p->dialog_wait != NULL) (void)ICoreWebView2Deferral_Complete(p->dialog_wait);
    RELEASE(p->dialog_wait);
    RELEASE(p->dialog);
}

static HRESULT on_dialog(Page *p, void *s, void *b) {
    ICoreWebView2ScriptDialogOpeningEventArgs *args = b;
    COREWEBVIEW2_SCRIPT_DIALOG_KIND kind = COREWEBVIEW2_SCRIPT_DIALOG_KIND_ALERT;
    (void)s;
    if (p == NULL || FAILED(ICoreWebView2ScriptDialogOpeningEventArgs_get_Kind(args, &kind))) return S_OK;
    // Leaving is up to the user.
    if (kind == COREWEBVIEW2_SCRIPT_DIALOG_KIND_BEFOREUNLOAD) return ICoreWebView2ScriptDialogOpeningEventArgs_Accept(args);
    if (p->dialog != NULL || !p->visible || p->dialogs >= DIALOGS_MAX) return S_OK;
    if (FAILED(ICoreWebView2ScriptDialogOpeningEventArgs_GetDeferral(args, &p->dialog_wait))) return S_OK;
    p->dialogs++;
    p->dialog = args;
    (void)ICoreWebView2ScriptDialogOpeningEventArgs_AddRef(args);
    return S_OK;
}

static HRESULT on_gone(Page *p, void *s, void *b) {
    COREWEBVIEW2_PROCESS_FAILED_KIND kind = COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED;
    (void)s;
    if (p == NULL) return S_OK;
    (void)ICoreWebView2ProcessFailedEventArgs_get_ProcessFailedKind((ICoreWebView2ProcessFailedEventArgs *)b, &kind);
    // The browser starts its helpers again by itself.
    if (kind == COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED || kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED || kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE)
        fail_page(p, PV_FAIL_GONE, (uint32_t)kind);
    return S_OK;
}

static HRESULT on_key(Page *p, void *s, void *b) {
    ICoreWebView2AcceleratorKeyPressedEventArgs *args = b;
    COREWEBVIEW2_KEY_EVENT_KIND kind;
    COREWEBVIEW2_PHYSICAL_KEY_STATUS how = { 0 };
    UINT key = 0u;
    (void)s;
    if (p == NULL || FAILED(ICoreWebView2AcceleratorKeyPressedEventArgs_get_KeyEventKind(args, &kind))) return S_OK;
    if (kind != COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN && kind != COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN) return S_OK;
    (void)ICoreWebView2AcceleratorKeyPressedEventArgs_get_VirtualKey(args, &key);
    (void)ICoreWebView2AcceleratorKeyPressedEventArgs_get_PhysicalKeyStatus(args, &how);
    uint32_t mods = (GetKeyState(VK_CONTROL) < 0 ? 1u : 0u) | (GetKeyState(VK_SHIFT) < 0 ? 2u : 0u) | (GetKeyState(VK_MENU) < 0 ? 4u : 0u)
        | (GetKeyState(VK_LWIN) < 0 || GetKeyState(VK_RWIN) < 0 ? 8u : 0u);
    uint32_t answer = ask(p, PV_ASK_KEY, (key & 0xFFFFu) | mods << 16, NULL, p->file, NULL);
    if (answer & 1u) {
        wchar_t pair[2] = { (wchar_t)key, (wchar_t)(mods | (how.WasKeyDown ? 16u : 0u)) };
        if (p->keys.n < 256u) text_add(&p->keys, pair, 2u);
    }
    return answer & 2u ? ICoreWebView2AcceleratorKeyPressedEventArgs_put_Handled(args, TRUE) : S_OK;
}

static HRESULT on_focus(Page *p, void *s, void *b) { (void)s; (void)b; if (p != NULL) p->focused = true; return S_OK; }
static HRESULT on_blur(Page *p, void *s, void *b) { (void)s; (void)b; if (p != NULL) p->focused = false; return S_OK; }
static HRESULT on_tab_out(Page *p, void *s, void *args) {
    (void)s;
    if (p != NULL) (void)SetFocus(p->parent);
    return ICoreWebView2MoveFocusRequestedEventArgs_put_Handled((ICoreWebView2MoveFocusRequestedEventArgs *)args, TRUE);
}
static HRESULT on_zoom(Page *p, void *s, void *b) {
    (void)b;
    if (p != NULL) (void)ICoreWebView2Controller_get_ZoomFactor((ICoreWebView2Controller *)s, &p->zoom);
    return S_OK;
}

// ---- starting and stopping ----

static void stop(Page *p) {
    p->run++;
    end_dialog(p);
    if (p->focused && IsWindow(p->parent)) (void)SetFocus(p->parent);
    RELEASE(p->find);
    if (p->controller != NULL) (void)ICoreWebView2Controller_Close(p->controller);
    RELEASE(p->web);
    RELEASE(p->controller);
    RELEASE(p->env);
    if (p->starting) g_orphans++;
    else if (p->folder != NULL) drop_folder(p->folder, p->process);
    p->starting = false;
    p->process = NULL;
    set_text(&p->folder, NULL);
    set_text(&p->term, NULL);
    set_text(&p->stopped, NULL);
    text_free(&p->sites);
    p->ready = p->loading = p->focused = false;
    p->pdf = PV_PDF_NONE;
    p->fail = PV_FAIL_NONE;
}

// The page closed before its browser was up. The browser is only now known, so its folder goes now.
static void abandon(const Hook *h, void *made) {
    UINT32 pid = 0u;
    if (made != NULL && h->fn == on_controller) {
        ICoreWebView2 *web = NULL;
        if (SUCCEEDED(ICoreWebView2Controller_get_CoreWebView2((ICoreWebView2Controller *)made, &web))) (void)ICoreWebView2_get_BrowserProcessId(web, &pid);
        RELEASE(web);
        (void)ICoreWebView2Controller_Close((ICoreWebView2Controller *)made);
    } else if (made != NULL) {
        ICoreWebView2Environment8 *env = NULL;
        ICoreWebView2ProcessInfoCollection *all = NULL;
        ICoreWebView2ProcessInfo *first = NULL;
        INT32 id = 0;
        if (SUCCEEDED(IUnknown_QueryInterface((IUnknown *)made, &IID_ICoreWebView2Environment8, (void **)&env))
            && SUCCEEDED(ICoreWebView2Environment8_GetProcessInfos(env, &all)) && SUCCEEDED(ICoreWebView2ProcessInfoCollection_GetValueAtIndex(all, 0u, &first))
            && SUCCEEDED(ICoreWebView2ProcessInfo_get_ProcessId(first, &id))) pid = (UINT32)id;
        RELEASE(first);
        RELEASE(all);
        RELEASE(env);
    }
    g_orphans--;
    drop_folder(h->folder, pid != 0u ? OpenProcess(SYNCHRONIZE, FALSE, pid) : NULL);
}

static HRESULT set_up(Page *p) {
    ICoreWebView2Settings *base = NULL;
    ICoreWebView2Settings9 *st = NULL;
    ICoreWebView2Controller4 *c = NULL;
    HRESULT hr = ICoreWebView2_28_get_Settings(p->web, &base);
    if (SUCCEEDED(hr)) hr = IUnknown_QueryInterface((IUnknown *)base, &IID_ICoreWebView2Settings9, (void **)&st);
#define SET(name, v) if (SUCCEEDED(hr)) hr = ICoreWebView2Settings9_put_##name(st, v)
    SET(IsWebMessageEnabled, FALSE);
    SET(AreHostObjectsAllowed, FALSE);
    SET(AreDevToolsEnabled, FALSE);
    SET(AreDefaultScriptDialogsEnabled, FALSE);
    SET(AreDefaultContextMenusEnabled, FALSE);
    SET(IsStatusBarEnabled, FALSE);
    SET(IsBuiltInErrorPageEnabled, FALSE);
    SET(AreBrowserAcceleratorKeysEnabled, FALSE);
    SET(IsPasswordAutosaveEnabled, FALSE);
    SET(IsGeneralAutofillEnabled, FALSE);
    SET(IsSwipeNavigationEnabled, FALSE);
    if (SUCCEEDED(hr)) hr = st->lpVtbl->put_IsZoomControlEnabled(st, FALSE);
    SET(IsReputationCheckingRequired, FALSE);
    SET(IsNonClientRegionSupportEnabled, FALSE);
#undef SET
    RELEASE(st);
    RELEASE(base);
    if (SUCCEEDED(hr)) hr = IUnknown_QueryInterface((IUnknown *)p->controller, &IID_ICoreWebView2Controller4, (void **)&c);
    if (SUCCEEDED(hr)) hr = ICoreWebView2Controller4_put_AllowExternalDrop(c, FALSE);
    RELEASE(c);

    EventRegistrationToken t;
#define ON(Event, Args, fn) if (SUCCEEDED(hr)) WITH_HOOK(hr, p, ICoreWebView2##Args##EventHandler, fn, ICoreWebView2_28_add_##Event(p->web, h, &t))
    ON(WebResourceRequested, WebResourceRequested, on_request);
    if (SUCCEEDED(hr)) hr = ICoreWebView2_28_AddWebResourceRequestedFilterWithRequestSourceKinds(p->web, L"*", COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL, COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_ALL);
    ON(NavigationStarting, NavigationStarting, on_leave);
    ON(FrameNavigationStarting, NavigationStarting, on_frame_leave);
    ON(ContentLoading, ContentLoading, on_content);
    ON(NavigationCompleted, NavigationCompleted, on_loaded);
    ON(NewWindowRequested, NewWindowRequested, on_new_window);
    ON(PermissionRequested, PermissionRequested, on_permission);
    ON(DownloadStarting, DownloadStarting, on_download);
    ON(SaveAsUIShowing, SaveAsUIShowing, on_save_as);
    ON(ScreenCaptureStarting, ScreenCaptureStarting, on_capture);
    ON(BasicAuthenticationRequested, BasicAuthenticationRequested, on_sign_in);
    ON(ClientCertificateRequested, ClientCertificateRequested, on_certificate);
    ON(LaunchingExternalUriScheme, LaunchingExternalUriScheme, on_other_app);
    ON(ScriptDialogOpening, ScriptDialogOpening, on_dialog);
    ON(ProcessFailed, ProcessFailed, on_gone);
#undef ON
#define ON(Event, Args, fn) if (SUCCEEDED(hr)) WITH_HOOK(hr, p, ICoreWebView2##Args##EventHandler, fn, ICoreWebView2Controller_add_##Event(p->controller, h, &t))
    ON(AcceleratorKeyPressed, AcceleratorKeyPressed, on_key);
    ON(GotFocus, FocusChanged, on_focus);
    ON(LostFocus, FocusChanged, on_blur);
    ON(MoveFocusRequested, MoveFocusRequested, on_tab_out);
    ON(ZoomFactorChanged, ZoomFactorChanged, on_zoom);
#undef ON
    return hr;
}

static HRESULT on_script(Page *p, void *a, void *b) {
    HRESULT hr = (HRESULT)(intptr_t)a;
    (void)b;
    if (p == NULL) return S_OK;
    if (SUCCEEDED(hr)) hr = ICoreWebView2_28_Navigate(p->web, p->url);
    if (FAILED(hr)) fail_page(p, PV_FAIL_START, from_hr(hr));
    return S_OK;
}

static HRESULT on_controller(Page *p, void *a, void *b) {
    HRESULT hr = (HRESULT)(intptr_t)a;
    ICoreWebView2Controller *c = b;
    if (p == NULL) return S_OK;
    p->starting = false;
    if (SUCCEEDED(hr) && c == NULL) hr = E_FAIL;
    ICoreWebView2 *web = NULL;
    if (SUCCEEDED(hr)) {
        p->controller = c;
        (void)ICoreWebView2Controller_AddRef(c);
        hr = ICoreWebView2Controller_get_CoreWebView2(c, &web);
    }
    UINT32 pid = 0u;
    if (SUCCEEDED(hr) && SUCCEEDED(ICoreWebView2_get_BrowserProcessId(web, &pid))) p->process = OpenProcess(SYNCHRONIZE, FALSE, pid);
    if (SUCCEEDED(hr)) hr = IUnknown_QueryInterface((IUnknown *)web, &IID_ICoreWebView2_28, (void **)&p->web);
    RELEASE(web);
    if (SUCCEEDED(hr)) hr = set_up(p);
    if (SUCCEEDED(hr) && p->moved) hr = c->lpVtbl->put_ParentWindow(c, p->parent);
    if (SUCCEEDED(hr)) hr = ICoreWebView2Controller_put_Bounds(c, p->bounds);
    if (SUCCEEDED(hr)) hr = ICoreWebView2Controller_put_ZoomFactor(c, p->zoom);
    if (SUCCEEDED(hr)) hr = ICoreWebView2Controller_put_IsVisible(c, p->visible);
    if (SUCCEEDED(hr)) WITH_HOOK(hr, p, ICoreWebView2AddScriptToExecuteOnDocumentCreatedCompletedHandler, on_script, ICoreWebView2_28_AddScriptToExecuteOnDocumentCreated(p->web, p->script, h));
    if (SUCCEEDED(hr)) cut_holes(p);
    if (FAILED(hr)) {
        stop(p);
        fail_page(p, PV_FAIL_START, from_hr(hr));
    }
    return S_OK;
}

static HRESULT on_environment(Page *p, void *a, void *b) {
    HRESULT hr = (HRESULT)(intptr_t)a;
    ICoreWebView2Environment10 *env = NULL;
    ICoreWebView2ControllerOptions *opts = NULL;
    if (p == NULL) return S_OK;
    if (SUCCEEDED(hr) && b == NULL) hr = E_FAIL;
    if (SUCCEEDED(hr)) {
        p->env = b;
        (void)ICoreWebView2Environment_AddRef(p->env);
        hr = IUnknown_QueryInterface((IUnknown *)b, &IID_ICoreWebView2Environment10, (void **)&env);
    }
    if (SUCCEEDED(hr)) hr = ICoreWebView2Environment10_CreateCoreWebView2ControllerOptions(env, &opts);
    if (SUCCEEDED(hr)) hr = ICoreWebView2ControllerOptions_put_IsInPrivateModeEnabled(opts, TRUE);
    if (SUCCEEDED(hr)) WITH_HOOK(hr, p, ICoreWebView2CreateCoreWebView2ControllerCompletedHandler, on_controller, ICoreWebView2Environment10_CreateCoreWebView2ControllerWithOptions(env, p->parent, opts, h));
    RELEASE(opts);
    RELEASE(env);
    if (FAILED(hr)) {
        p->starting = false;
        stop(p);
        fail_page(p, PV_FAIL_START, from_hr(hr));
    }
    return S_OK;
}

static uint32_t start(Page *p) {
    stop(p);
    p->loading = true;
    uint32_t e = make_folder(&p->folder);
    Face *o = e == 0u ? options(p->args) : NULL;
    if (e == 0u && o == NULL) e = ERROR_NOT_ENOUGH_MEMORY;
    if (e != 0u) { fail_page(p, PV_FAIL_START, e); return e; }
    HRESULT hr;
    p->starting = true;
    WITH_HOOK(hr, p, ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler, on_environment, CreateCoreWebView2EnvironmentWithOptions(NULL, p->folder, (ICoreWebView2EnvironmentOptions *)o, h));
    face_unref(o);
    if (FAILED(hr)) {
        p->starting = false;
        stop(p);
        fail_page(p, PV_FAIL_START, from_hr(hr));
    }
    return from_hr(hr);
}

// ---- the window ----

static bool ours(HWND w) {
    DWORD pid = 0u;
    return IsWindow(w) && GetWindowThreadProcessId(w, &pid) == GetCurrentThreadId() && pid == GetCurrentProcessId();
}

static BOOL CALLBACK find_ui(HWND w, LPARAM out) {
    wchar_t cls[32];
    if (!ours(w) || GetClassNameW(w, cls, 32) == 0 || wcscmp(cls, L"BloodUiWindowClass") != 0) return TRUE;
    HWND *found = (HWND *)out;
    if (*found == NULL || IsWindowVisible(w)) *found = w;
    return !IsWindowVisible(w);
}

static HWND window_of(uint64_t wanted) {
    // An HWND fits in 32 bits. ui's own window handles don't, and stand for its window here.
    if (wanted != 0u && wanted <= UINT32_MAX) return ours((HWND)(uintptr_t)wanted) ? (HWND)(uintptr_t)wanted : NULL;
    HWND found = NULL;
    (void)EnumWindows(find_ui, (LPARAM)&found);
    return found;
}

// ---- calls ----

uint32_t pv_web_available(void) {
    LPWSTR version = NULL;
    HRESULT hr = GetAvailableCoreWebView2BrowserVersionString(NULL, &version);
    bool there = SUCCEEDED(hr) && version != NULL && version[0] != 0;
    CoTaskMemFree(version);
    return there ? 0u : ERROR_FILE_NOT_FOUND;
}

uint32_t pv_web_open(uint64_t window, const uint16_t *file, size_t file_n, const uint16_t *url, size_t url_n, pv_web_rule rule, uint64_t *handle) {
    NEED(text_ok(file, file_n) && text_ok(url, url_n) && rule && handle);
    *handle = 0u;
    // Before there's a window, the page starts in a hidden one. `pv_web_place` moves it to the one that comes.
    HWND parent = window_of(window);
    if (parent == NULL && window == 0u) parent = g_waiting = CreateWindowExW(WS_EX_TOOLWINDOW, L"Static", NULL, WS_POPUP, 0, 0, 800, 600, NULL, NULL, GetModuleHandleW(NULL), NULL);
    if (parent == NULL) return ERROR_INVALID_WINDOW_HANDLE;
    HRESULT hr = CoInitializeEx(NULL, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
    if (FAILED(hr)) return from_hr(hr);
    if (g_thread == 0u) { g_thread = GetCurrentThreadId(); sweep(); }
    if (g_thread != GetCurrentThreadId()) return ERROR_INVALID_WINDOW_HANDLE;
    Page *p = NULL;
    for (uint32_t i = 0; i < PAGES && p == NULL; i++) if (!g_pages[i].used) p = &g_pages[i];
    if (p == NULL) return ERROR_TOO_MANY_OPEN_FILES;

    const wchar_t *name = wcsrchr(W(file), L'\\');
    wchar_t *home = _wcsdup(W(file)), *real = malloc(OUT_MAX * sizeof(wchar_t));
    uint32_t e = name == NULL ? ERROR_BAD_PATHNAME : home == NULL || real == NULL ? ERROR_NOT_ENOUGH_MEMORY : 0u;
    DWORD attrs = e == 0u ? GetFileAttributesW(W(file)) : 0u;
    if (e == 0u && attrs == INVALID_FILE_ATTRIBUTES) e = GetLastError();
    else if (e == 0u && (attrs & FILE_ATTRIBUTE_DIRECTORY)) e = ERROR_DIRECTORY;
    if (e == 0u) {
        home[name - W(file) + 1] = 0;
        HANDLE h = CreateFileW(home, FILE_READ_ATTRIBUTES, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS, NULL);
        if (h == INVALID_HANDLE_VALUE) e = GetLastError();
        else {
            if (!real_path(h, real)) e = ERROR_BAD_PATHNAME;
            CloseHandle(h);
        }
    }
    if (e == 0u) {
        *p = (Page){ .used = true, .gen = p->gen + 1u, .parent = parent, .rule = rule, .zoom = 1.0 };
        set_text(&p->file, W(file));
        set_text(&p->url, W(url));
        set_text(&p->home, real);
        if (p->file == NULL || p->url == NULL || p->home == NULL) { e = ERROR_NOT_ENOUGH_MEMORY; (void)pv_web_close(handle_of(p)); }
        else *handle = handle_of(p);
    }
    free(home);
    free(real);
    return e;
}

uint32_t pv_web_start(uint64_t handle, uint32_t allowed, const uint16_t *args, size_t args_n, const uint16_t *script, size_t script_n) {
    NEED(text_ok(args, args_n) && text_ok(script, script_n));
    PAGE(p, handle);
    set_text(&p->args, W(args));
    set_text(&p->script, W(script));
    if (p->args == NULL || p->script == NULL) return ERROR_NOT_ENOUGH_MEMORY;
    if (allowed == 0u) forget_served(p);
    p->allowed = allowed != 0u;
    p->changed = false;
    return start(p);
}

uint32_t pv_web_close(uint64_t handle) {
    PAGE(p, handle);
    stop(p);
    wchar_t **owned[] = { &p->file, &p->url, &p->args, &p->script, &p->home, &p->pdf_to };
    for (size_t i = 0; i < ARRAYSIZE(owned); i++) set_text(owned[i], NULL);
    text_free(&p->links);
    text_free(&p->files);
    text_free(&p->keys);
    text_free(&p->answer);
    forget_served(p);
    free(p->draft);
    p->draft = NULL;
    p->used = false;
    return 0u;
}

void pv_web_end(void) {
    for (uint32_t i = 0; i < PAGES; i++) if (g_pages[i].used) (void)pv_web_close(handle_of(&g_pages[i]));
    for (int i = 0; i < 200 && (g_reapers > 0 || g_orphans > 0); i++) {
        MSG m;
        while (PeekMessageW(&m, NULL, 0u, 0u, PM_REMOVE)) DispatchMessageW(&m);
        Sleep(20u);
    }
}

// Lets the browser get going, for a page opened before there's a window. It's asked to start once
// Windows has answered a first question, which takes a few turns of the message loop.
void pv_web_begin(uint64_t handle) {
    Page *p = find_page(handle);
    ULONGLONG until = GetTickCount64() + 60u;
    while (p != NULL && p->starting && p->env == NULL && GetTickCount64() < until) {
        MSG m;
        (void)MsgWaitForMultipleObjects(0u, NULL, FALSE, 5u, QS_ALLINPUT);
        while (PeekMessageW(&m, NULL, 0u, 0u, PM_REMOVE)) DispatchMessageW(&m);
    }
}

uint32_t pv_web_place(uint64_t handle, int32_t x, int32_t y, uint32_t w, uint32_t h, uint32_t visible) {
    NEED(w <= 32767u && h <= 32767u && x >= -65536 && x <= 65536 && y >= -65536 && y <= 65536);
    PAGE(p, handle);
    RECT r = { x, y, x + (LONG)w, y + (LONG)h };
    bool moved = !EqualRect(&r, &p->bounds), shown = p->visible != (visible != 0u);
    p->bounds = r;
    p->visible = visible != 0u;
    if (p->parent == g_waiting && g_waiting != NULL) {
        HWND w = window_of(0u);
        if (w != NULL) {
            p->parent = w;
            p->moved = true;
            if (p->controller != NULL) (void)p->controller->lpVtbl->put_ParentWindow(p->controller, w);
            moved = shown = true;
        }
    }
    if (p->controller == NULL || p->web == NULL) return 0u;
    HRESULT hr = moved ? ICoreWebView2Controller_put_Bounds(p->controller, r) : S_OK;
    if (shown && !p->visible && p->focused) (void)SetFocus(p->parent);
    if (SUCCEEDED(hr) && shown) hr = ICoreWebView2Controller_put_IsVisible(p->controller, p->visible);
    return from_hr(hr);
}

uint32_t pv_web_holes(uint64_t handle, const int32_t *at, size_t n) {
    PAGE(p, handle);
    p->holes_n = n < MAX_HOLES * 4u ? n : MAX_HOLES * 4u;
    if (p->holes_n > 0u) memcpy(p->holes, at, p->holes_n * sizeof *at);
    cut_holes(p);
    return 0u;
}

uint32_t pv_web_do(uint64_t handle, uint32_t what, double value) {
    PAGE(p, handle);
    if (what == PV_ZOOM) p->zoom = value;
    if (what == PV_RELOAD && (p->web == NULL || p->fail == PV_FAIL_GONE)) return p->loading ? 0u : start(p);
    if (what == PV_BLUR) { if (p->focused) (void)SetFocus(p->parent); return 0u; }
    if (p->web == NULL) return 0u;
    switch (what) {
        case PV_RELOAD:
            p->loading = true;
            return from_hr(ICoreWebView2_28_Navigate(p->web, p->url));
        case PV_ZOOM: return from_hr(ICoreWebView2Controller_put_ZoomFactor(p->controller, value));
        case PV_MEASURE: measure(p); return 0u;
        case PV_STOP_FIND:
            set_text(&p->term, NULL);
            return p->find != NULL ? from_hr(ICoreWebView2Find_Stop(p->find)) : 0u;
        default: return ERROR_INVALID_PARAMETER;
    }
}

static HRESULT on_found(Page *p, void *a, void *b) { (void)p; (void)a; (void)b; return S_OK; }

// Shows `text` in place of the file, scrolled to where the page was.
uint32_t pv_web_draft(uint64_t handle, const uint8_t *text, size_t n) {
    PAGE(p, handle);
    char *own = malloc(n + 1u);
    if (own == NULL) return ERROR_NOT_ENOUGH_MEMORY;
    if (n > 0u) memcpy(own, text, n);
    free(p->draft);
    p->draft = own;
    p->draft_n = n;
    if (p->web == NULL) return 0u;
    p->loading = true;
    return from_hr(p->web->lpVtbl->Reload(p->web));
}

uint32_t pv_web_find(uint64_t handle, const uint16_t *text, size_t text_n, uint32_t forward) {
    NEED(text_ok(text, text_n));
    PAGE(p, handle);
    if (p->web == NULL || !p->ready) return ERROR_NOT_READY;
    if (p->find != NULL && p->term != NULL && wcscmp(p->term, W(text)) == 0) return from_hr(forward ? ICoreWebView2Find_FindNext(p->find) : ICoreWebView2Find_FindPrevious(p->find));
    ICoreWebView2Environment15 *env = NULL;
    ICoreWebView2FindOptions *o = NULL;
    HRESULT hr = p->find != NULL ? ICoreWebView2Find_Stop(p->find) : ICoreWebView2_28_get_Find(p->web, &p->find);
    if (SUCCEEDED(hr)) hr = IUnknown_QueryInterface((IUnknown *)p->env, &IID_ICoreWebView2Environment15, (void **)&env);
    if (SUCCEEDED(hr)) hr = ICoreWebView2Environment15_CreateFindOptions(env, &o);
    if (SUCCEEDED(hr)) hr = ICoreWebView2FindOptions_put_FindTerm(o, W(text));
    if (SUCCEEDED(hr)) hr = ICoreWebView2FindOptions_put_SuppressDefaultFindDialog(o, TRUE);
    if (SUCCEEDED(hr)) hr = ICoreWebView2FindOptions_put_ShouldHighlightAllMatches(o, TRUE);
    if (SUCCEEDED(hr)) WITH_HOOK(hr, p, ICoreWebView2FindStartCompletedHandler, on_found, ICoreWebView2Find_Start(p->find, o, h));
    if (SUCCEEDED(hr)) set_text(&p->term, W(text));
    RELEASE(o);
    RELEASE(env);
    return from_hr(hr);
}

uint32_t pv_web_answer(uint64_t handle, uint32_t accept, const uint16_t *text, size_t text_n) {
    NEED(text_ok(text, text_n));
    PAGE(p, handle);
    if (p->dialog == NULL) return 0u;
    if (accept) {
        (void)ICoreWebView2ScriptDialogOpeningEventArgs_put_ResultText(p->dialog, W(text));
        (void)ICoreWebView2ScriptDialogOpeningEventArgs_Accept(p->dialog);
    }
    end_dialog(p);
    return 0u;
}

static uint32_t write_pdf(const wchar_t *path, const wchar_t *json) {
    const wchar_t *from = json != NULL ? wcsstr(json, L"\"data\":\"") : NULL;
    if (from == NULL) return ERROR_INVALID_DATA;
    from += 8;
    const wchar_t *to = wcschr(from, L'"');
    DWORD n = 0u, done = 0u;
    if (to == NULL || to - from > INT32_MAX || !CryptStringToBinaryW(from, (DWORD)(to - from), CRYPT_STRING_BASE64, NULL, &n, NULL, NULL)) return ERROR_INVALID_DATA;
    BYTE *pdf = malloc(n);
    if (pdf == NULL) return ERROR_NOT_ENOUGH_MEMORY;
    uint32_t e = CryptStringToBinaryW(from, (DWORD)(to - from), CRYPT_STRING_BASE64, pdf, &n, NULL, NULL) ? 0u : ERROR_INVALID_DATA;
    HANDLE f = e == 0u ? CreateFileW(path, GENERIC_WRITE, 0u, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL) : INVALID_HANDLE_VALUE;
    if (e == 0u && f == INVALID_HANDLE_VALUE) e = GetLastError();
    if (f != INVALID_HANDLE_VALUE) {
        if (!WriteFile(f, pdf, n, &done, NULL) || done != n) e = GetLastError() != 0u ? GetLastError() : ERROR_WRITE_FAULT;
        CloseHandle(f);
        if (e != 0u) (void)DeleteFileW(path);
    }
    free(pdf);
    return e;
}

static HRESULT on_pdf(Page *p, void *a, void *b) {
    if (p == NULL) return S_OK;
    HRESULT hr = (HRESULT)(intptr_t)a;
    p->pdf_code = SUCCEEDED(hr) ? write_pdf(p->pdf_to, b) : from_hr(hr);
    p->pdf = p->pdf_code == 0u ? PV_PDF_DONE : PV_PDF_FAILED;
    return S_OK;
}

// Not PrintToPdf, which prints on Letter whatever size the page asks for.
uint32_t pv_web_pdf(uint64_t handle, const uint16_t *path, size_t path_n) {
    NEED(text_ok(path, path_n));
    PAGE(p, handle);
    if (p->web == NULL || !p->ready) return ERROR_NOT_READY;
    if (p->pdf == PV_PDF_WRITING) return ERROR_BUSY;
    set_text(&p->pdf_to, W(path));
    if (p->pdf_to == NULL) return ERROR_NOT_ENOUGH_MEMORY;
    HRESULT hr;
    WITH_HOOK(hr, p, ICoreWebView2CallDevToolsProtocolMethodCompletedHandler, on_pdf, ICoreWebView2_28_CallDevToolsProtocolMethod(p->web, L"Page.printToPDF", L"{\"printBackground\":true,\"preferCSSPageSize\":true}", h));
    if (SUCCEEDED(hr)) p->pdf = PV_PDF_WRITING;
    return from_hr(hr);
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
    if (p->web == NULL) return 0u;
    INT32 n = 0, at = 0;
    if (p->find != NULL && p->term != NULL) {
        (void)ICoreWebView2Find_get_MatchCount(p->find, &n);
        (void)ICoreWebView2Find_get_ActiveMatchIndex(p->find, &at);
        out[PV_MATCHES] = n;
        out[PV_MATCH_AT] = at;
    }
    COREWEBVIEW2_SCRIPT_DIALOG_KIND kind;
    if (p->dialog != NULL && SUCCEEDED(ICoreWebView2ScriptDialogOpeningEventArgs_get_Kind(p->dialog, &kind))) out[PV_DIALOG] = 1.0 + kind;
    RECT now;
    if (GetWindowRect(p->parent, &now) && !EqualRect(&now, &p->parent_at)) {
        p->parent_at = now;
        (void)ICoreWebView2Controller_NotifyParentWindowPositionChanged(p->controller);
    }
    return 0u;
}

static Text *list_of(Page *p, uint32_t which) {
    return which == PV_SITES ? &p->sites : which == PV_LINKS ? &p->links : which == PV_FILES ? &p->files : which == PV_KEYS ? &p->keys : which == PV_ANSWER ? &p->answer : NULL;
}

static LPWSTR live_text(Page *p, uint32_t which) {
    LPWSTR s = NULL;
    if (p->web == NULL) return NULL;
    if (which == PV_MESSAGE && p->dialog != NULL) (void)ICoreWebView2ScriptDialogOpeningEventArgs_get_Message(p->dialog, &s);
    if (which == PV_PROMPT && p->dialog != NULL) (void)ICoreWebView2ScriptDialogOpeningEventArgs_get_DefaultText(p->dialog, &s);
    return s;
}

// A question can be as long as the page likes; this much of it is plenty.
#define LIVE_MAX 4096u

uint64_t pv_web_text_len(uint64_t handle, uint32_t which) {
    Page *p = find_page(handle);
    if (p == NULL) return 0u;
    Text *t = list_of(p, which);
    return t != NULL ? t->n : LIVE_MAX;
}

uint64_t pv_web_text(uint64_t handle, uint32_t which, uint16_t *out, size_t out_n) {
    Page *p = find_page(handle);
    if (p == NULL || out == NULL) return 0u;
    Text *t = list_of(p, which);
    if (t != NULL) {
        size_t n = t->n;
        if (n > out_n) return 0u;
        if (n > 0u) memcpy(out, t->s, n * sizeof(wchar_t));
        if (which != PV_SITES) t->n = 0u;
        return n;
    }
    LPWSTR s = live_text(p, which);
    size_t n = s != NULL ? wcsnlen(s, out_n) : 0u;
    if (n > 0u) memcpy(out, s, n * sizeof(wchar_t));
    CoTaskMemFree(s);
    return n;
}
