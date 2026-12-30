// The pipe between Paperview and what agents start, both ends of it, and the dot on the taskbar.
#include <windows.h>
#include <bcrypt.h>
#include <objbase.h>
#include <sddl.h>
#include <shobjidl.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <wchar.h>

#include "../shell_abi.h"

#define W(s) ((const wchar_t *)(s))
#define NEED(ok) do { if (!(ok)) return ERROR_INVALID_PARAMETER; } while (0)
#define CHUNK 65536u
#define CLIENTS_MAX 16u
#define KEY_WAIT 3000u
#define KEY_MAX 128u
#define ASK_MAX (4u * 1024u * 1024u)
#define WAITING_MAX (16u * 1024u * 1024u)
#define ANSWER_MAX (64u * 1024u * 1024u)
static const wchar_t PIPES[] = L"\\\\.\\pipe\\";
#define PIPE_NAME_MAX 200u

static bool pipe_ok(const uint16_t *s, size_t n) {
    return s != NULL && n > 10u && n <= PIPE_NAME_MAX && s[n - 1u] == 0u && wcsncmp(W(s), PIPES, 9u) == 0;
}

static uint32_t last_error(void) {
    DWORD e = GetLastError();
    return e != 0u ? e : ERROR_GEN_FAILURE;
}

typedef struct { uint8_t *s; size_t n, cap; } Buf;

static bool buf_add(Buf *b, const uint8_t *s, size_t n, size_t max) {
    if (n > max || b->n > max - n) return false;
    if (b->n + n > b->cap) {
        size_t cap = b->cap ? b->cap : 4096u;
        while (cap < b->n + n) cap *= 2u;
        uint8_t *more = realloc(b->s, cap);
        if (more == NULL) return false;
        b->s = more;
        b->cap = cap;
    }
    if (n > 0u) memcpy(b->s + b->n, s, n);
    b->n += n;
    return true;
}

static void buf_free(Buf *b) {
    free(b->s);
    *b = (Buf){ 0 };
}

// The line that was taken last, on this thread.
static thread_local Buf g_line;

uint32_t pv_shell_agents_line(uint8_t *out, size_t n) {
    NEED(n == g_line.n && (out != NULL || n == 0u));
    if (n > 0u) memcpy(out, g_line.s, n);
    buf_free(&g_line);
    return 0u;
}

// ---- the open Paperview's end: a thread that lets clients in, and one for each of them ----

typedef struct Client { struct Client *next; uint64_t id; HANDLE pipe, wake; Buf out; bool cut; } Client;
typedef struct Line { struct Line *next; uint64_t id; size_t n; uint8_t s[]; } Line;

static SRWLOCK g_lock = SRWLOCK_INIT;  // over all of these
static CONDITION_VARIABLE g_left = CONDITION_VARIABLE_INIT;
static Client *g_clients;
static uint32_t g_client_n;
static uint64_t g_last_id;
static Line *g_first, **g_end = &g_first;
static size_t g_waiting;
// These only change while no thread runs.
static HANDLE g_stop, g_listener;
static wchar_t g_pipe[PIPE_NAME_MAX];
static char g_hello[KEY_MAX + 16u];
static size_t g_hello_n;

uint32_t pv_shell_random(uint8_t *out, size_t n) {
    NEED(out != NULL && n <= 1024u);
    return BCryptGenRandom(NULL, out, (ULONG)n, BCRYPT_USE_SYSTEM_PREFERRED_RNG) == 0 ? 0u : ERROR_GEN_FAILURE;
}

// Only for this user, and not from another computer.
static HANDLE pipe_make(bool first) {
    HANDLE token = NULL;
    union { TOKEN_USER user; uint8_t room[256]; } who;
    DWORD n = 0u;
    if (!OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &token)) return INVALID_HANDLE_VALUE;
    bool ok = GetTokenInformation(token, TokenUser, &who, sizeof who, &n);
    CloseHandle(token);
    wchar_t *sid = NULL;
    if (!ok || !ConvertSidToStringSidW(who.user.User.Sid, &sid)) return INVALID_HANDLE_VALUE;
    wchar_t rule[256];
    int written = swprintf_s(rule, 256u, L"D:P(A;;GA;;;%ls)", sid);
    LocalFree(sid);
    SECURITY_ATTRIBUTES only = { .nLength = sizeof only };
    if (written < 0 || !ConvertStringSecurityDescriptorToSecurityDescriptorW(rule, SDDL_REVISION_1, &only.lpSecurityDescriptor, NULL)) return INVALID_HANDLE_VALUE;
    HANDLE pipe = CreateNamedPipeW(g_pipe, PIPE_ACCESS_DUPLEX | FILE_FLAG_OVERLAPPED | (first ? FILE_FLAG_FIRST_PIPE_INSTANCE : 0u), PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS, PIPE_UNLIMITED_INSTANCES, CHUNK, CHUNK, 0u, &only);
    DWORD e = GetLastError();
    LocalFree(only.lpSecurityDescriptor);
    SetLastError(e);
    return pipe;
}

static bool line_queue(uint64_t id, const uint8_t *s, size_t n) {
    if (n > 0u && s[n - 1u] == '\r') n--;
    if (n == 0u) return true;
    Line *l = malloc(sizeof(Line) + n);
    if (l == NULL) return false;
    *l = (Line){ .id = id, .n = n };
    memcpy(l->s, s, n);
    AcquireSRWLockExclusive(&g_lock);
    bool room = g_waiting <= WAITING_MAX - ASK_MAX;
    if (room) {
        *g_end = l;
        g_end = &l->next;
        g_waiting += n + sizeof(Line);
    }
    ReleaseSRWLockExclusive(&g_lock);
    if (!room) { free(l); return false; }
    uint64_t w = 0u;
    if (pv_shell_window(&w) == 0u) (void)PostMessageW((HWND)(uintptr_t)w, WM_NULL, 0u, 0);
    return true;
}

// Takes as long whichever letter is wrong. Spaces between the parts are allowed.
static bool key_right(const uint8_t *s, size_t n) {
    uint8_t given[sizeof g_hello] = { 0 };
    size_t kept = 0u;
    for (size_t i = 0u; i < n; i++) {
        if (s[i] == ' ' || s[i] == '\t' || s[i] == '\r') continue;
        if (kept >= sizeof given) return false;
        given[kept++] = s[i];
    }
    if (kept != g_hello_n) return false;
    volatile uint8_t differs = 0u;
    for (size_t i = 0u; i < kept; i++) differs |= (uint8_t)(given[i] ^ (uint8_t)g_hello[i]);
    return differs == 0u;
}

// False when the client has to go.
static bool bytes_in(uint64_t id, Buf *got, const uint8_t *s, size_t n, bool *known) {
    while (n > 0u) {
        const uint8_t *end = memchr(s, '\n', n);
        size_t part = end != NULL ? (size_t)(end - s) : n;
        if (!buf_add(got, s, part, *known ? ASK_MAX : 1024u)) return false;
        if (end == NULL) return true;
        if (!*known) {
            if (!key_right(got->s, got->n)) return false;
            *known = true;
        } else if (!line_queue(id, got->s, got->n)) return false;
        got->n = 0u;
        s += part + 1u;
        n -= part + 1u;
    }
    return true;
}

static void client_free(Client *c) {
    CloseHandle(c->pipe);
    if (c->wake != NULL) CloseHandle(c->wake);
    buf_free(&c->out);
    free(c);
}

static DWORD WINAPI client_thread(void *arg) {
    Client *c = arg;
    OVERLAPPED in = { .hEvent = CreateEventW(NULL, TRUE, FALSE, NULL) }, out = { .hEvent = CreateEventW(NULL, TRUE, FALSE, NULL) };
    uint8_t *chunk = malloc(CHUNK);
    Buf got = { 0 }, sending = { 0 };
    size_t sent = 0u;
    bool reading = false, writing = false, known = false;
    bool ok = in.hEvent != NULL && out.hEvent != NULL && chunk != NULL;
    ULONGLONG until = GetTickCount64() + KEY_WAIT;
    HANDLE on[4] = { g_stop, c->wake, out.hEvent, in.hEvent };
    while (ok) {
        if (!reading) {
            if (!ReadFile(c->pipe, chunk, CHUNK, NULL, &in) && GetLastError() != ERROR_IO_PENDING) break;
            reading = true;
        }
        if (!writing) {
            AcquireSRWLockExclusive(&g_lock);
            bool cut = c->cut;
            if (sent == sending.n) {
                free(sending.s);
                sending = c->out;
                c->out = (Buf){ 0 };
                sent = 0u;
            }
            ReleaseSRWLockExclusive(&g_lock);
            if (cut) break;
            if (sent < sending.n) {
                size_t left = sending.n - sent;
                if (!WriteFile(c->pipe, sending.s + sent, left > CHUNK ? CHUNK : (DWORD)left, NULL, &out) && GetLastError() != ERROR_IO_PENDING) break;
                writing = true;
            }
        }
        ULONGLONG now = GetTickCount64();
        if (!known && now >= until) break;
        DWORD which = WaitForMultipleObjects(4u, on, FALSE, known ? INFINITE : (DWORD)(until - now)), n = 0u;
        if (which == WAIT_OBJECT_0 + 1u) {
            AcquireSRWLockShared(&g_lock);
            ok = !c->cut;
            ReleaseSRWLockShared(&g_lock);
        } else if (which == WAIT_OBJECT_0 + 2u) {
            ok = GetOverlappedResult(c->pipe, &out, &n, FALSE);
            ResetEvent(out.hEvent);
            writing = false;
            sent += n;
        } else if (which == WAIT_OBJECT_0 + 3u) {
            reading = false;
            ok = GetOverlappedResult(c->pipe, &in, &n, FALSE) && bytes_in(c->id, &got, chunk, n, &known);
        } else break;
    }
    DWORD n = 0u;
    if (reading || writing) CancelIoEx(c->pipe, NULL);
    if (reading) (void)GetOverlappedResult(c->pipe, &in, &n, TRUE);
    if (writing) (void)GetOverlappedResult(c->pipe, &out, &n, TRUE);
    if (in.hEvent != NULL) CloseHandle(in.hEvent);
    if (out.hEvent != NULL) CloseHandle(out.hEvent);
    free(chunk);
    buf_free(&got);
    buf_free(&sending);
    AcquireSRWLockExclusive(&g_lock);
    for (Client **at = &g_clients; *at != NULL; at = &(*at)->next) if (*at == c) { *at = c->next; break; }
    client_free(c);
    g_client_n--;
    WakeAllConditionVariable(&g_left);
    ReleaseSRWLockExclusive(&g_lock);
    return 0u;
}

static void client_let_in(HANDLE pipe) {
    Client *c = calloc(1u, sizeof(Client));
    if (c == NULL) { CloseHandle(pipe); return; }
    c->pipe = pipe;
    c->wake = CreateEventW(NULL, FALSE, FALSE, NULL);
    AcquireSRWLockExclusive(&g_lock);
    bool room = c->wake != NULL && g_client_n < CLIENTS_MAX;
    if (room) {
        c->id = ++g_last_id;
        // It waits for the lock before it leaves the list, so it can start before it's in it.
        HANDLE t = CreateThread(NULL, 0u, client_thread, c, 0u, NULL);
        room = t != NULL;
        if (room) {
            CloseHandle(t);
            c->next = g_clients;
            g_clients = c;
            g_client_n++;
        }
    }
    ReleaseSRWLockExclusive(&g_lock);
    if (!room) client_free(c);
}

static DWORD WINAPI listen_thread(void *arg) {
    HANDLE pipe = arg;
    OVERLAPPED come = { .hEvent = CreateEventW(NULL, TRUE, FALSE, NULL) };
    HANDLE on[2] = { g_stop, come.hEvent };
    while (come.hEvent != NULL) {
        if (pipe == INVALID_HANDLE_VALUE) {
            if (WaitForSingleObject(g_stop, 200u) == WAIT_OBJECT_0) break;
            pipe = pipe_make(false);
            continue;
        }
        DWORD n = 0u, e = ConnectNamedPipe(pipe, &come) ? ERROR_PIPE_CONNECTED : GetLastError();
        if (e == ERROR_IO_PENDING) {
            if (WaitForMultipleObjects(2u, on, FALSE, INFINITE) != WAIT_OBJECT_0 + 1u) {
                CancelIoEx(pipe, &come);
                (void)GetOverlappedResult(pipe, &come, &n, TRUE);
                break;
            }
            e = GetOverlappedResult(pipe, &come, &n, FALSE) ? ERROR_PIPE_CONNECTED : ERROR_NO_DATA;
        }
        // The next is there before this one can go, so the name never belongs to nobody.
        HANDLE next = pipe_make(false);
        if (e == ERROR_PIPE_CONNECTED) client_let_in(pipe); else CloseHandle(pipe);
        pipe = next;
        if (WaitForSingleObject(g_stop, 0u) == WAIT_OBJECT_0) break;
    }
    if (pipe != INVALID_HANDLE_VALUE) CloseHandle(pipe);
    if (come.hEvent != NULL) CloseHandle(come.hEvent);
    return 0u;
}

uint32_t pv_shell_agents_listen(const uint16_t *pipe, size_t pipe_n, const uint8_t *key, size_t key_n) {
    NEED(pipe_ok(pipe, pipe_n) && key != NULL && key_n >= 32u && key_n <= KEY_MAX);
    if (g_listener != NULL) return ERROR_ALREADY_INITIALIZED;
    if (g_client_n > 0u) return ERROR_BUSY;
    if (g_stop == NULL) g_stop = CreateEventW(NULL, TRUE, FALSE, NULL);
    if (g_stop == NULL) return last_error();
    ResetEvent(g_stop);
    wcscpy_s(g_pipe, PIPE_NAME_MAX, W(pipe));
    memcpy(g_hello, "{\"key\":\"", 8u);
    memcpy(g_hello + 8u, key, key_n);
    memcpy(g_hello + 8u + key_n, "\"}", 2u);
    g_hello_n = key_n + 10u;
    HANDLE first = pipe_make(true);
    if (first == INVALID_HANDLE_VALUE) return last_error();
    g_listener = CreateThread(NULL, 0u, listen_thread, first, 0u, NULL);
    if (g_listener == NULL) { uint32_t e = last_error(); CloseHandle(first); return e; }
    return 0u;
}

void pv_shell_agents_stop(void) {
    if (g_listener == NULL) return;
    SetEvent(g_stop);
    WaitForSingleObject(g_listener, INFINITE);
    CloseHandle(g_listener);
    g_listener = NULL;
    AcquireSRWLockExclusive(&g_lock);
    while (g_client_n > 0u) if (!SleepConditionVariableSRW(&g_left, &g_lock, 5000u, 0u)) break;
    while (g_first != NULL) { Line *l = g_first; g_first = l->next; free(l); }
    g_end = &g_first;
    g_waiting = 0u;
    ReleaseSRWLockExclusive(&g_lock);
}

// 0 for the client when nothing waits. Copy the line out next.
uint32_t pv_shell_agents_take(uint64_t *client, uint64_t *n) {
    NEED(client != NULL && n != NULL);
    *client = *n = 0u;
    buf_free(&g_line);
    AcquireSRWLockExclusive(&g_lock);
    Line *l = g_first;
    if (l != NULL) {
        g_first = l->next;
        if (g_first == NULL) g_end = &g_first;
        g_waiting -= l->n + sizeof(Line);
    }
    ReleaseSRWLockExclusive(&g_lock);
    if (l == NULL) return 0u;
    bool ok = buf_add(&g_line, l->s, l->n, ASK_MAX);
    if (ok) { *client = l->id; *n = l->n; }
    free(l);
    return ok ? 0u : ERROR_NOT_ENOUGH_MEMORY;
}

// Never waits: the client's own thread writes it.
uint32_t pv_shell_agents_say(uint64_t client, const uint8_t *line, size_t n) {
    NEED(line != NULL && n > 0u && line[n - 1u] == '\n');
    uint32_t rc = ERROR_FILE_NOT_FOUND;
    AcquireSRWLockExclusive(&g_lock);
    for (Client *c = g_clients; c != NULL; c = c->next) {
        if (c->id != client || c->cut) continue;
        // One that doesn't read its answers goes.
        c->cut = !buf_add(&c->out, line, n, ANSWER_MAX);
        rc = c->cut ? ERROR_NOT_ENOUGH_MEMORY : 0u;
        SetEvent(c->wake);
        break;
    }
    ReleaseSRWLockExclusive(&g_lock);
    return rc;
}

// ---- the other end, in the process an agent started. Only one thread uses it. ----

static HANDLE g_door = INVALID_HANDLE_VALUE;
static OVERLAPPED g_hearing;
static bool g_is_hearing;
static uint8_t g_heard[CHUNK];
static Buf g_got;
static size_t g_seen;

void pv_shell_door_close(void) {
    if (g_door == INVALID_HANDLE_VALUE) return;
    DWORD n = 0u;
    if (g_is_hearing) {
        CancelIoEx(g_door, &g_hearing);
        (void)GetOverlappedResult(g_door, &g_hearing, &n, TRUE);
    }
    g_is_hearing = false;
    CloseHandle(g_door);
    g_door = INVALID_HANDLE_VALUE;
    buf_free(&g_got);
    g_seen = 0u;
}

// Not found also when the pipe is another program's than `pid`, as one could be made under the name a Paperview that
// crashed left in its file.
uint32_t pv_shell_door_open(const uint16_t *pipe, size_t pipe_n, uint32_t pid) {
    NEED(pipe_ok(pipe, pipe_n));
    pv_shell_door_close();
    if (g_hearing.hEvent == NULL) g_hearing.hEvent = CreateEventW(NULL, TRUE, FALSE, NULL);
    if (g_hearing.hEvent == NULL) return last_error();
    ULONGLONG until = GetTickCount64() + 2000u;
    for (;;) {
        // What's at the other end can't act as this user.
        HANDLE h = CreateFileW(W(pipe), GENERIC_READ | GENERIC_WRITE, 0u, NULL, OPEN_EXISTING, FILE_FLAG_OVERLAPPED | SECURITY_SQOS_PRESENT | SECURITY_IDENTIFICATION, NULL);
        if (h != INVALID_HANDLE_VALUE) {
            ULONG theirs = 0u;
            if (!GetNamedPipeServerProcessId(h, &theirs) || theirs != pid) { CloseHandle(h); return ERROR_FILE_NOT_FOUND; }
            g_door = h;
            return 0u;
        }
        uint32_t e = last_error();
        if (e != ERROR_PIPE_BUSY || GetTickCount64() >= until) return e;
        (void)WaitNamedPipeW(W(pipe), 200u);
    }
}

uint32_t pv_shell_door_say(const uint8_t *line, size_t n) {
    NEED(line != NULL && g_door != INVALID_HANDLE_VALUE);
    OVERLAPPED out = { .hEvent = CreateEventW(NULL, TRUE, FALSE, NULL) };
    if (out.hEvent == NULL) return last_error();
    uint32_t rc = 0u;
    while (rc == 0u && n > 0u) {
        DWORD put = 0u;
        if (!WriteFile(g_door, line, n > CHUNK ? CHUNK : (DWORD)n, NULL, &out) && GetLastError() != ERROR_IO_PENDING) { rc = last_error(); break; }
        if (WaitForSingleObject(out.hEvent, 10000u) != WAIT_OBJECT_0) { CancelIoEx(g_door, &out); rc = ERROR_TIMEOUT; }
        if (!GetOverlappedResult(g_door, &out, &put, TRUE) && rc == 0u) rc = last_error();
        line += put;
        n -= put;
    }
    CloseHandle(out.hEvent);
    return rc;
}

// WAIT_TIMEOUT when no whole line came in time. Copy the line out next.
uint32_t pv_shell_door_hear(uint32_t wait_ms, uint64_t *n) {
    NEED(n != NULL && g_door != INVALID_HANDLE_VALUE);
    *n = 0u;
    buf_free(&g_line);
    ULONGLONG until = GetTickCount64() + wait_ms;
    for (;;) {
        const uint8_t *end = g_got.n > g_seen ? memchr(g_got.s + g_seen, '\n', g_got.n - g_seen) : NULL;
        if (end != NULL) {
            size_t len = (size_t)(end - g_got.s);
            if (!buf_add(&g_line, g_got.s, len, ANSWER_MAX)) return ERROR_NOT_ENOUGH_MEMORY;
            g_got.n -= len + 1u;
            memmove(g_got.s, end + 1, g_got.n);
            g_seen = 0u;
            *n = len;
            return 0u;
        }
        g_seen = g_got.n;
        if (!g_is_hearing) {
            if (!ReadFile(g_door, g_heard, CHUNK, NULL, &g_hearing) && GetLastError() != ERROR_IO_PENDING) return last_error();
            g_is_hearing = true;
        }
        ULONGLONG now = GetTickCount64();
        if (WaitForSingleObject(g_hearing.hEvent, now < until ? (DWORD)(until - now) : 0u) != WAIT_OBJECT_0) return WAIT_TIMEOUT;
        DWORD got = 0u;
        g_is_hearing = false;
        if (!GetOverlappedResult(g_door, &g_hearing, &got, FALSE)) return last_error();
        if (!buf_add(&g_got, g_heard, got, ANSWER_MAX)) return ERROR_NOT_ENOUGH_MEMORY;
    }
}

// Starts a program that has nothing of this one: not its input and output, its folder, or its end.
uint32_t pv_shell_door_start(const uint16_t *exe, size_t exe_n) {
    NEED(exe != NULL && exe_n > 1u && exe_n < 1024u && exe[exe_n - 1u] == 0u);
    wchar_t line[1030], folder[1024];
    swprintf_s(line, 1030u, L"\"%ls\"", W(exe));
    wcscpy_s(folder, 1024u, W(exe));
    wchar_t *cut = wcsrchr(folder, L'\\');
    NEED(cut != NULL);
    *cut = 0;
    STARTUPINFOW start = { .cb = sizeof start };
    PROCESS_INFORMATION child = { 0 };
    DWORD how = DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP;
    // An agent may end all it started along with itself, unless it doesn't allow leaving that.
    if (!CreateProcessW(W(exe), line, NULL, NULL, FALSE, how | CREATE_BREAKAWAY_FROM_JOB, NULL, folder, &start, &child)
        && !CreateProcessW(W(exe), line, NULL, NULL, FALSE, how, NULL, folder, &start, &child)) return last_error();
    CloseHandle(child.hThread);
    CloseHandle(child.hProcess);
    return 0u;
}

static DWORD WINAPI end_thread(void *told) {
    if (WaitForSingleObject(told, INFINITE) == WAIT_OBJECT_0) ExitProcess(0u);
    return 0u;
}

// Ends every process that waits under this name, or has this one wait.
uint32_t pv_shell_door_end(const uint16_t *name, size_t name_n, uint32_t all) {
    NEED(name != NULL && name_n > 1u && name_n < 100u && name[name_n - 1u] == 0u);
    wchar_t full[120];
    swprintf_s(full, 120u, L"Local\\%ls", W(name));
    HANDLE told = all != 0u ? OpenEventW(EVENT_MODIFY_STATE, FALSE, full) : CreateEventW(NULL, TRUE, FALSE, full);
    if (told == NULL) return last_error();
    if (all != 0u) {
        SetEvent(told);
        CloseHandle(told);
        return 0u;
    }
    HANDLE t = CreateThread(NULL, 0u, end_thread, told, 0u, NULL);
    if (t == NULL) return last_error();
    CloseHandle(t);
    return 0u;
}

// ---- the taskbar ----

#define DOT 32

static HICON dot_make(uint32_t rgb) {
    static uint32_t pixels[DOT * DOT];
    for (int y = 0; y < DOT; y++) for (int x = 0; x < DOT; x++) {
        double a = 14.5 - hypot(x - 15.5, y - 15.5);
        a = a < 0.0 ? 0.0 : a > 1.0 ? 1.0 : a;
        pixels[y * DOT + x] = (uint32_t)lround(a * 255.0) << 24 | (a > 0.0 ? rgb & 0xffffffu : 0u);
    }
    static const uint8_t none[DOT * DOT / 8];
    ICONINFO how = { .fIcon = TRUE, .hbmColor = CreateBitmap(DOT, DOT, 1u, 32u, pixels), .hbmMask = CreateBitmap(DOT, DOT, 1u, 1u, none) };
    HICON icon = how.hbmColor != NULL && how.hbmMask != NULL ? CreateIconIndirect(&how) : NULL;
    if (how.hbmColor != NULL) DeleteObject(how.hbmColor);
    if (how.hbmMask != NULL) DeleteObject(how.hbmMask);
    return icon;
}

static uint32_t overlay(HWND w, HICON icon, const wchar_t *what) {
    HRESULT com = CoInitializeEx(NULL, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
    ITaskbarList3 *bar = NULL;
    HRESULT hr = CoCreateInstance(&CLSID_TaskbarList, NULL, CLSCTX_INPROC_SERVER, &IID_ITaskbarList3, (void **)&bar);
    if (SUCCEEDED(hr)) {
        hr = ITaskbarList3_HrInit(bar);
        if (SUCCEEDED(hr)) hr = ITaskbarList3_SetOverlayIcon(bar, w, icon, what);
        ITaskbarList3_Release(bar);
    }
    if (SUCCEEDED(com)) CoUninitialize();
    return SUCCEEDED(hr) ? 0u : (uint32_t)hr;
}

static bool g_called;

// Brings the window before the others and leaves the keyboard where it is, so what's being typed elsewhere goes on.
static void bring_up(HWND w) {
    WINDOWPLACEMENT p = { .length = sizeof p };
    if (IsIconic(w) && GetWindowPlacement(w, &p)) (void)ShowWindow(w, (p.flags & WPF_RESTORETOMAXIMIZED) != 0u ? SW_SHOWMAXIMIZED : SW_SHOWNOACTIVATE);
    // Windows keeps a window behind the one that's in use, unless it was above all others.
    UINT how = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE;
    if (SetWindowPos(w, HWND_TOPMOST, 0, 0, 0, 0, how)) (void)SetWindowPos(w, HWND_NOTOPMOST, 0, 0, 0, 0, how);
}

uint32_t pv_shell_attention(uint32_t rgb, const uint16_t *what, size_t what_n, uint32_t flash) {
    NEED(what != NULL && what_n > 0u && what[what_n - 1u] == 0u);
    uint64_t at = 0u;
    uint32_t rc = pv_shell_window(&at);
    if (rc != 0u) return rc;
    HWND w = (HWND)(uintptr_t)at;
    if (GetForegroundWindow() == w) return 0u;
    g_called = true;
    HICON icon = dot_make(rgb);
    rc = icon != NULL ? overlay(w, icon, W(what)) : last_error();
    if (icon != NULL) DestroyIcon(icon);
    if (flash == 0u) bring_up(w);
    else (void)FlashWindowEx(&(FLASHWINFO){ .cbSize = sizeof(FLASHWINFO), .hwnd = w, .dwFlags = FLASHW_TRAY | FLASHW_TIMERNOFG });
    return rc;
}

void pv_shell_calm(void) {
    uint64_t at = 0u;
    if (!g_called || pv_shell_window(&at) != 0u) return;
    g_called = false;
    HWND w = (HWND)(uintptr_t)at;
    (void)overlay(w, NULL, NULL);
    (void)FlashWindowEx(&(FLASHWINFO){ .cbSize = sizeof(FLASHWINFO), .hwnd = w, .dwFlags = FLASHW_STOP });
}
