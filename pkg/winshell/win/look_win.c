// Quick look: Space on a file in File Explorer, or on the desktop, shows it in a small window. This part
// stays running for that, in a process of its own without a window.
//
// It never sees what's typed. It asks Windows for the Space key only while a list of files has the
// keyboard, and gives it back when anything else does: a name being changed, the search box, another program.
// The left and right arrows are the same, and only while a file with pages shows. So is Ctrl+F, while any file does.
#include <windows.h>
#include <shlobj.h>
#include <exdisp.h>
#include <servprov.h>
#include <tlhelp32.h>
#include <stdbool.h>
#include <stdlib.h>
#include <stdio.h>
#include <wchar.h>

#include "../shell_abi.h"

#define W(s) ((const wchar_t *)(s))
#define NEED(ok) do { if (!(ok)) return ERROR_INVALID_PARAMETER; } while (0)
#define RELEASE(p) do { if (p) { IUnknown_Release((IUnknown *)(p)); (p) = NULL; } } while (0)

#define RUN_KEY L"Software\\Microsoft\\Windows\\CurrentVersion\\Run"
#define KIND 0x50565348u              // MESSAGE_KIND of shell_win.c
#define CLOSED (WM_APP + 1u)
#define PAGED (WM_APP + 2u)
#define PATH_MOST 32768u

enum { SPACE = 1, ESCAPE_KEY = 2, NEXT = 3, BACK = 4, FIND = 5, SETTLE = 1 };

// What this copy goes by, as `app_name` in app/settings.blood has it. VIEWER is as `single_instance` names it.
static wchar_t WATCHER[64], LOCK[64], VIEWER[64], RUN_NAME[64];
static void name_all(void) {
    static wchar_t at[PATH_MOST];
    DWORD n = GetModuleFileNameW(NULL, at, PATH_MOST);
    const wchar_t *own = n > 0u && n < PATH_MOST ? wcsrchr(at, L'\\') : NULL;
    const wchar_t *app = own != NULL && _wcsicmp(own, L"\\Paperview Trial.exe") == 0 ? L"Paperview Trial" : L"Paperview";
    (void)swprintf_s(WATCHER, 64u, L"%ls Quick Look Watcher", app);
    (void)swprintf_s(LOCK, 64u, L"Local\\%ls Quick Look Watcher", app);
    (void)swprintf_s(VIEWER, 64u, L"%ls Look.messages", app);
    (void)swprintf_s(RUN_NAME, 64u, L"%ls Quick Look", app);
}

static HWND g_me, g_from;       // this part's own window, and the one the file was picked in
static bool g_has;              // the Space key
static bool g_pages, g_rows;    // whether it has pages, and whether the files are in one column, where left and right do nothing
static bool g_turns;            // the left and right arrows
static bool g_finds;            // Ctrl+F
static bool g_aside;            // another program is in front, and the window is behind it
static wchar_t *g_shown;        // the file that shows, or NULL
static const wchar_t *g_exe;

static bool is_kind(HWND w, const wchar_t *name) {
    wchar_t cls[64];
    return w != NULL && GetClassNameW(w, cls, 64) > 0 && wcscmp(cls, name) == 0;
}
static bool is_desktop(HWND w) { return is_kind(w, L"Progman") || is_kind(w, L"WorkerW"); }

// Whether a list of files in this window takes the keys: not a name being changed, nor a menu.
static bool in_files(HWND w) {
    if (!is_kind(w, L"CabinetWClass") && !is_desktop(w)) return false;
    GUITHREADINFO i = { .cbSize = sizeof i };
    if (!GetGUIThreadInfo(GetWindowThreadProcessId(w, NULL), &i) || (i.flags & (GUI_INMOVESIZE | GUI_INMENUMODE | GUI_SYSTEMMENUMODE | GUI_POPUPMENUMODE)) != 0u) return false;
    return (is_kind(i.hwndFocus, L"DirectUIHWND") || is_kind(i.hwndFocus, L"SysListView32")) && is_kind(GetParent(i.hwndFocus), L"SHELLDLL_DefView");
}

// The one file selected in a view, or NULL for none, several or a folder. Free it with CoTaskMemFree.
static wchar_t *picked_in(IDispatch *window) {
    IServiceProvider *at = NULL;
    IShellBrowser *browser = NULL;
    IShellView *view = NULL;
    IFolderView2 *files = NULL;
    IShellItemArray *all = NULL;
    IShellItem *one = NULL;
    wchar_t *path = NULL;
    DWORD n = 0u;
    SFGAOF is = 0u;
    if (SUCCEEDED(IDispatch_QueryInterface(window, &IID_IServiceProvider, (void **)&at)) && SUCCEEDED(IServiceProvider_QueryService(at, &SID_STopLevelBrowser, &IID_IShellBrowser, (void **)&browser))
        && SUCCEEDED(IShellBrowser_QueryActiveShellView(browser, &view)) && SUCCEEDED(IShellView_QueryInterface(view, &IID_IFolderView2, (void **)&files))
        && IFolderView2_GetSelection(files, FALSE, &all) == S_OK && SUCCEEDED(IShellItemArray_GetCount(all, &n)) && n == 1u && SUCCEEDED(IShellItemArray_GetItemAt(all, 0u, &one))) {
        // A zip is a folder too, to Explorer, but one that's a stream.
        HRESULT hr = IShellItem_GetAttributes(one, SFGAO_FOLDER | SFGAO_STREAM, &is);
        if (SUCCEEDED(hr) && ((is & SFGAO_FOLDER) == 0u || (is & SFGAO_STREAM) != 0u)) (void)IShellItem_GetDisplayName(one, SIGDN_FILESYSPATH, &path);
        UINT mode = 0u;
        g_rows = SUCCEEDED(IFolderView2_GetCurrentViewMode(files, &mode)) && (mode == FVM_DETAILS || mode == FVM_CONTENT);
    }
    RELEASE(one); RELEASE(all); RELEASE(files); RELEASE(view); RELEASE(browser); RELEASE(at);
    return path;
}

// Each tab of Explorer is a window of its own to it, with the same frame. The one in front comes first.
static bool in_front(IDispatch *window, HWND tab) {
    IServiceProvider *at = NULL;
    IShellBrowser *browser = NULL;
    HWND own = NULL;
    if (SUCCEEDED(IDispatch_QueryInterface(window, &IID_IServiceProvider, (void **)&at)) && SUCCEEDED(IServiceProvider_QueryService(at, &SID_STopLevelBrowser, &IID_IShellBrowser, (void **)&browser))) (void)IShellBrowser_GetWindow(browser, &own);
    RELEASE(browser); RELEASE(at);
    return own == tab;
}

static wchar_t *picked(HWND w) {
    IShellWindows *all = NULL;
    wchar_t *path = NULL;
    if (FAILED(CoCreateInstance(&CLSID_ShellWindows, NULL, CLSCTX_ALL, &IID_IShellWindows, (void **)&all))) return NULL;
    if (is_desktop(w)) {
        VARIANT none = { .vt = VT_EMPTY };
        long found = 0;
        IDispatch *d = NULL;
        if (IShellWindows_FindWindowSW(all, &none, &none, SWC_DESKTOP, &found, SWFO_NEEDDISPATCH, &d) == S_OK && d != NULL) path = picked_in(d);
        RELEASE(d);
    } else {
        HWND tab = FindWindowExW(w, NULL, L"ShellTabWindowClass", NULL);
        long n = 0;
        (void)IShellWindows_get_Count(all, &n);
        for (long i = 0; i < n; i++) {
            VARIANT at = { .vt = VT_I4, .lVal = i };
            IDispatch *d = NULL;
            IWebBrowserApp *b = NULL;
            SHANDLE_PTR own = 0;
            if (IShellWindows_Item(all, at, &d) != S_OK || d == NULL) continue;
            bool it = SUCCEEDED(IDispatch_QueryInterface(d, &IID_IWebBrowserApp, (void **)&b)) && SUCCEEDED(IWebBrowserApp_get_HWND(b, &own)) && (HWND)own == w && (tab == NULL || in_front(d, tab));
            RELEASE(b);
            if (it) path = picked_in(d);
            RELEASE(d);
            if (it) break;
        }
    }
    RELEASE(all);
    return path;
}

// ---- the window that shows it ----

static HWND viewer(void) { return FindWindowExW(HWND_MESSAGE, NULL, VIEWER, NULL); }

// Starts Paperview for the first file, and tells the one that's running of the next.
static void say(const wchar_t *path) {
    HWND v = viewer();
    if (v != NULL) {
        COPYDATASTRUCT d = { KIND, (DWORD)((wcslen(path) + 1u) * sizeof(wchar_t)), (void *)path };
        DWORD_PTR took = 0u;
        DWORD pid = 0u;
        (void)GetWindowThreadProcessId(v, &pid);
        (void)AllowSetForegroundWindow(pid);
        if (SendMessageTimeoutW(v, WM_COPYDATA, 0u, (LPARAM)&d, SMTO_ABORTIFHUNG, 1000u, &took)) return;
    }
    // Quoted, a path needs nothing more: no name on Windows holds a quote, and a file's doesn't end with a backslash.
    if (path[0] == L'?') return;
    size_t n = wcslen(g_exe) + wcslen(path) + 32u;
    wchar_t *line = malloc(n * sizeof(wchar_t));
    STARTUPINFOW s = { .cb = sizeof s };
    PROCESS_INFORMATION p;
    if (line == NULL) return;
    (void)swprintf_s(line, n, L"\"%ls\" --look \"%ls\"", g_exe, path);
    if (CreateProcessW(g_exe, line, NULL, NULL, FALSE, 0u, NULL, NULL, &s, &p)) { CloseHandle(p.hThread); CloseHandle(p.hProcess); }
    free(line);
}

// Takes or gives back the arrows that turn pages.
static void turns(bool on) {
    if (on == g_turns) return;
    if (on) {
        (void)RegisterHotKey(g_me, NEXT, 0u, VK_RIGHT);
        (void)RegisterHotKey(g_me, BACK, 0u, VK_LEFT);
    } else {
        (void)UnregisterHotKey(g_me, NEXT);
        (void)UnregisterHotKey(g_me, BACK);
    }
    g_turns = on;
}

// Takes or gives back Ctrl+F, which looks in the file that shows and not in the folder.
static void finds(bool on) {
    if (on == g_finds) return;
    if (on) (void)RegisterHotKey(g_me, FIND, MOD_CONTROL | MOD_NOREPEAT, 'F'); else (void)UnregisterHotKey(g_me, FIND);
    g_finds = on;
}

static void show(wchar_t *path) {
    g_pages = false;
    g_aside = false;
    turns(false);
    free(g_shown);
    g_shown = path != NULL ? _wcsdup(path) : NULL;
    if (g_shown != NULL) say(g_shown);
}

static void hide(bool tell) {
    if (g_shown == NULL) return;
    free(g_shown);
    g_shown = NULL;
    g_aside = false;
    (void)UnregisterHotKey(g_me, ESCAPE_KEY);
    turns(false);
    finds(false);
    if (tell) say(L"?hide");
}

// Lets another program over the window that shows the file, or brings it back over everything.
static void aside(bool on) {
    if (on == g_aside) return;
    g_aside = on;
    say(on ? L"?behind" : L"?front");
}

// Takes or gives back the keys, and shows the file selected now.
static void follow(void) {
    HWND front = GetForegroundWindow();
    bool files = in_files(front);
    if (files != g_has) g_has = files ? RegisterHotKey(g_me, SPACE, MOD_NOREPEAT, VK_SPACE) : !UnregisterHotKey(g_me, SPACE);
    if (g_shown == NULL || front == NULL) return;
    DWORD mine = 0u, theirs = 0u;
    HWND v = viewer();
    if (v != NULL) (void)GetWindowThreadProcessId(v, &mine);
    (void)GetWindowThreadProcessId(front, &theirs);
    // Clicked, that window has keys of its own.
    if (v != NULL && mine == theirs) { (void)UnregisterHotKey(g_me, ESCAPE_KEY); turns(false); finds(false); aside(false); return; }
    if (front != g_from) { (void)UnregisterHotKey(g_me, ESCAPE_KEY); turns(false); finds(false); aside(true); return; }
    aside(false);
    if (files) (void)RegisterHotKey(g_me, ESCAPE_KEY, MOD_NOREPEAT, VK_ESCAPE);
    else (void)UnregisterHotKey(g_me, ESCAPE_KEY);
    wchar_t *path = files ? picked(front) : NULL;
    // Asking Explorer lets other events in, and one of them may have hidden it.
    if (path != NULL && g_shown != NULL && wcscmp(path, g_shown) != 0) show(path);
    CoTaskMemFree(path);
    turns(files && g_shown != NULL && g_pages && g_rows);
    finds(files && g_shown != NULL);
}

static void CALLBACK on_event(HWINEVENTHOOK hook, DWORD what, HWND w, LONG object, LONG child, DWORD thread, DWORD time) {
    (void)hook; (void)w; (void)object; (void)child; (void)thread; (void)time;
    if (what < EVENT_OBJECT_SELECTION) follow();
    // Many come for one press of a key.
    else if (g_shown != NULL) (void)SetTimer(g_me, SETTLE, 60u, NULL);
}

static LRESULT CALLBACK watch_proc(HWND w, UINT msg, WPARAM wp, LPARAM lp) {
    if (msg == WM_TIMER && wp == SETTLE) { (void)KillTimer(w, SETTLE); follow(); return 0; }
    if (msg == CLOSED) { hide(false); return 0; }
    // The file shows now. That may have taken so long that another program is in front.
    if (msg == PAGED) { g_pages = wp != 0u; follow(); if (g_aside) say(L"?behind"); return 0; }
    if (msg == WM_CLOSE) { say(L"?quit"); DestroyWindow(w); return 0; }
    if (msg == WM_DESTROY) { PostQuitMessage(0); return 0; }
    if (msg != WM_HOTKEY) return DefWindowProcW(w, msg, wp, lp);
    if (wp == NEXT || wp == BACK) { if (g_shown != NULL) say(wp == NEXT ? L"?next" : L"?back"); return 0; }
    if (wp == FIND) { if (g_shown != NULL) say(L"?find"); return 0; }
    // Behind another folder's window, Space is for the file picked there.
    if (g_shown != NULL && !g_aside) { hide(true); return 0; }
    if (wp != SPACE) return 0;
    HWND from = GetForegroundWindow();
    wchar_t *path = picked(from);
    if (path != NULL) {
        g_from = from;
        (void)RegisterHotKey(w, ESCAPE_KEY, MOD_NOREPEAT, VK_ESCAPE);
        show(path);
        CoTaskMemFree(path);
        return 0;
    }
    // Nothing to show: Explorer gets its key.
    (void)UnregisterHotKey(w, SPACE);
    g_has = false;
    INPUT keys[2] = { { .type = INPUT_KEYBOARD, .ki.wVk = VK_SPACE }, { .type = INPUT_KEYBOARD, .ki = { .wVk = VK_SPACE, .dwFlags = KEYEVENTF_KEYUP } } };
    (void)SendInput(2u, keys, sizeof(INPUT));
    (void)SetTimer(w, SETTLE, 120u, NULL);
    return 0;
}

uint32_t pv_shell_look_watch(const uint16_t *exe, size_t exe_n) {
    NEED(exe && exe_n > 1u && exe[exe_n - 1u] == 0u);
    name_all();
    HANDLE lock = CreateMutexW(NULL, FALSE, LOCK);
    if (lock == NULL || GetLastError() == ERROR_ALREADY_EXISTS) return 0u;
    if (FAILED(CoInitializeEx(NULL, COINIT_APARTMENTTHREADED))) return ERROR_GEN_FAILURE;
    g_exe = W(exe);
    WNDCLASSEXW cls = { .cbSize = sizeof cls, .lpfnWndProc = watch_proc, .hInstance = GetModuleHandleW(NULL), .lpszClassName = WATCHER };
    if (RegisterClassExW(&cls) == 0) return GetLastError();
    g_me = CreateWindowExW(0u, WATCHER, L"", 0u, 0, 0, 0, 0, HWND_MESSAGE, NULL, cls.hInstance, NULL);
    if (g_me == NULL) return GetLastError();
    HWINEVENTHOOK a = SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_MENUPOPUPEND, NULL, on_event, 0u, 0u, WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS);
    HWINEVENTHOOK b = SetWinEventHook(EVENT_OBJECT_FOCUS, EVENT_OBJECT_SELECTIONWITHIN, NULL, on_event, 0u, 0u, WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS);
    follow();
    MSG m;
    while (GetMessageW(&m, NULL, 0u, 0u) > 0) DispatchMessageW(&m);
    if (a) UnhookWinEvent(a);
    if (b) UnhookWinEvent(b);
    CoUninitialize();
    CloseHandle(lock);
    return 0u;
}

// Ends the watcher and the window, and waits a moment for them to be gone.
static void end_all(void) {
    HWND w = FindWindowExW(HWND_MESSAGE, NULL, WATCHER, NULL), v = viewer();
    DWORD pids[2] = { 0u, 0u };
    if (w != NULL) { (void)GetWindowThreadProcessId(w, &pids[0]); (void)PostMessageW(w, WM_CLOSE, 0u, 0); }
    if (v != NULL) {
        (void)GetWindowThreadProcessId(v, &pids[1]);
        COPYDATASTRUCT d = { KIND, sizeof L"?quit", (void *)L"?quit" };
        DWORD_PTR took = 0u;
        (void)SendMessageTimeoutW(v, WM_COPYDATA, 0u, (LPARAM)&d, SMTO_ABORTIFHUNG, 1000u, &took);
    }
    for (int i = 0; i < 2; i++) {
        HANDLE p = pids[i] != 0u ? OpenProcess(SYNCHRONIZE, FALSE, pids[i]) : NULL;
        if (p != NULL) { (void)WaitForSingleObject(p, 3000u); CloseHandle(p); }
    }
}

// Has the watcher start with Windows, and now. Or ends it, and doesn't any more.
uint32_t pv_shell_look_switch(const uint16_t *exe, size_t exe_n, uint32_t on) {
    NEED(exe && exe_n > 1u && exe_n < PATH_MOST && exe[exe_n - 1u] == 0u);
    name_all();
    HKEY run = NULL;
    LSTATUS rc = RegCreateKeyExW(HKEY_CURRENT_USER, RUN_KEY, 0u, NULL, 0u, KEY_SET_VALUE, NULL, &run, NULL);
    if (rc != ERROR_SUCCESS) return (uint32_t)rc;
    if (on == 0u) {
        rc = RegDeleteValueW(run, RUN_NAME);
        RegCloseKey(run);
        end_all();
        return rc == ERROR_SUCCESS || rc == ERROR_FILE_NOT_FOUND ? 0u : (uint32_t)rc;
    }
    size_t n = exe_n + 32u;
    wchar_t *line = malloc(n * sizeof(wchar_t));
    if (line == NULL) { RegCloseKey(run); return ERROR_NOT_ENOUGH_MEMORY; }
    (void)swprintf_s(line, n, L"\"%ls\" --watch", W(exe));
    rc = RegSetValueExW(run, RUN_NAME, 0u, REG_SZ, (const BYTE *)line, (DWORD)((wcslen(line) + 1u) * sizeof(wchar_t)));
    RegCloseKey(run);
    STARTUPINFOW s = { .cb = sizeof s };
    PROCESS_INFORMATION p;
    if (rc == ERROR_SUCCESS) {
        if (CreateProcessW(W(exe), line, NULL, NULL, FALSE, 0u, NULL, NULL, &s, &p)) { CloseHandle(p.hThread); CloseHandle(p.hProcess); }
        else rc = (LSTATUS)GetLastError();
    }
    free(line);
    return (uint32_t)rc;
}

void pv_shell_look_end(void) { name_all(); end_all(); }

void pv_shell_look_closed(void) {
    name_all();
    HWND w = FindWindowExW(HWND_MESSAGE, NULL, WATCHER, NULL);
    if (w != NULL) (void)PostMessageW(w, CLOSED, 0u, 0);
}

void pv_shell_look_paged(uint32_t on) {
    name_all();
    HWND w = FindWindowExW(HWND_MESSAGE, NULL, WATCHER, NULL);
    if (w != NULL) (void)PostMessageW(w, PAGED, on, 0);
}

uint32_t pv_shell_look_behind(uint64_t window, uint32_t on) {
    HWND me = (HWND)(uintptr_t)window, front = GetForegroundWindow();
    NEED(IsWindow(me));
    // Right after a window that isn't always on top, this one isn't either.
    HWND after = HWND_TOPMOST;
    if (on != 0u) after = front == NULL || front == me || is_desktop(front) || (GetWindowLongPtrW(front, GWL_EXSTYLE) & WS_EX_TOPMOST) != 0 ? HWND_NOTOPMOST : front;
    return SetWindowPos(me, after, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE) ? 0u : GetLastError();
}

// Programs that show files on Space too. Windows lets the ones that listen to every key have it first.
uint32_t pv_shell_look_rival(void) {
    static const wchar_t *const names[] = { L"PowerToys.Peek.UI.exe", L"QuickLook.exe", L"Seer.exe" };
    HANDLE all = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0u);
    if (all == INVALID_HANDLE_VALUE) return 0u;
    PROCESSENTRY32W p = { .dwSize = sizeof p };
    uint32_t found = 0u;
    for (BOOL more = Process32FirstW(all, &p); more && found == 0u; more = Process32NextW(all, &p))
        for (uint32_t i = 0; i < 3u; i++) if (_wcsicmp(p.szExeFile, names[i]) == 0) found = i + 1u;
    CloseHandle(all);
    return found;
}

// Whether the window has a button in the taskbar. Windows only looks at that while it's hidden.
static void in_taskbar(HWND me, bool on) {
    LONG_PTR ex = GetWindowLongPtrW(me, GWL_EXSTYLE), own = WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
    (void)ShowWindow(me, SW_HIDE);
    (void)SetWindowLongPtrW(me, GWL_EXSTYLE, on ? (ex & ~own) | WS_EX_APPWINDOW : (ex & ~(LONG_PTR)WS_EX_APPWINDOW) | WS_EX_TOOLWINDOW);
}

// Windows says nothing to a window shown small or brought back from that, and the toolkit would go on
// taking it for hidden. Closing it then did nothing.
static void bring(HWND me, int how) {
    (void)ShowWindow(me, how);
    (void)SendMessageW(me, WM_SHOWWINDOW, TRUE, 0);
}

uint32_t pv_shell_look_minimize(uint64_t window) {
    HWND me = (HWND)(uintptr_t)window;
    NEED(IsWindow(me));
    in_taskbar(me, true);
    bring(me, SW_SHOWMINNOACTIVE);
    return 0u;
}

// The watcher had the key that asks for this, and has let this program come to the front.
uint32_t pv_shell_look_take_keys(uint64_t window) {
    HWND me = (HWND)(uintptr_t)window;
    NEED(IsWindow(me));
    return SetForegroundWindow(me) ? 0u : ERROR_ACCESS_DENIED;
}

// As large as the file asks for and the screen has room for, around the middle of where it was.
uint32_t pv_shell_look_place(uint64_t window, int32_t w, int32_t h, int32_t more_w, int32_t more_h) {
    HWND me = (HWND)(uintptr_t)window;
    NEED(IsWindow(me) && w >= 0 && h >= 0 && more_w >= 0 && more_h >= 0);
    RECT now;
    POINT mouse;
    MONITORINFO m = { .cbSize = sizeof m };
    if (IsIconic(me)) { in_taskbar(me, false); bring(me, SW_SHOWNOACTIVATE); }
    bool there = IsWindowVisible(me) && GetWindowRect(me, &now);
    if (!there && !GetCursorPos(&mouse)) mouse = (POINT){ 0, 0 };
    if (!GetMonitorInfoW(there ? MonitorFromRect(&now, MONITOR_DEFAULTTONEAREST) : MonitorFromPoint(mouse, MONITOR_DEFAULTTONEAREST), &m)) return GetLastError();
    if (w == 0 || h == 0) return SetWindowPos(me, HWND_TOPMOST, m.rcWork.left, m.rcWork.top, m.rcWork.right - m.rcWork.left, m.rcWork.bottom - m.rcWork.top, SWP_NOACTIVATE) ? 0u : GetLastError();
    double dpi = GetDpiForWindow(me) / 96.0, room_w = (m.rcWork.right - m.rcWork.left) * 0.8 / dpi - more_w, room_h = (m.rcWork.bottom - m.rcWork.top) * 0.86 / dpi - more_h;
    double z = min(1.0, min(room_w / w, room_h / h));
    int cx = (int)(max(420.0, w * z + more_w) * dpi), cy = (int)(max(260.0, h * z + more_h) * dpi);
    if (!there) now = m.rcWork;
    int x = (now.left + now.right - cx) / 2, y = (now.top + now.bottom - cy) / 2;
    x = max(m.rcWork.left, min(x, m.rcWork.right - cx));
    y = max(m.rcWork.top, min(y, m.rcWork.bottom - cy));
    return SetWindowPos(me, HWND_TOPMOST, x, y, cx, cy, SWP_NOACTIVATE) ? 0u : GetLastError();
}
