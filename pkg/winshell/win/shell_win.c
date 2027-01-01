#include <windows.h>
#include <commctrl.h>
#include <objbase.h>
// commdlg.h leaves PrintDlgEx out unless objbase.h comes first.
#include <commdlg.h>
#include <d3d12.h>
#include <dxgi1_6.h>
#include <imm.h>
#include <windowsx.h>
#include <wincodec.h>
#include <shellapi.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <shobjidl.h>
#include <urlmon.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wchar.h>

#include "../shell_abi.h"

#define ANSWER_MAX (16u * 1024u * 1024u)
#define QUEUE_MAX (4u * 1024u * 1024u)
#define DEPTH_MAX 200u
#define ITEMS_MAX 2000000u

static_assert(sizeof(wchar_t) == sizeof(uint16_t), "UTF-16 wchar_t");

static bool text_ok(const uint16_t *s, size_t n) {
    return s != NULL && n > 0u && s[n - 1u] == 0u;
}
#define W(s) ((const wchar_t *)(s))
#define NEED(ok) do { if (!(ok)) return ERROR_INVALID_PARAMETER; } while (0)

static uint32_t last_error(void) {
    DWORD e = GetLastError();
    return e != 0u ? e : ERROR_GEN_FAILURE;
}

// ---- answers ----

typedef struct { wchar_t *s; size_t n, cap; bool failed; } Text;

static bool text_add(Text *t, const wchar_t *s, size_t n, size_t max) {
    if (t->failed || n >= max || t->n > max - n - 1u) { t->failed = true; return false; }
    size_t need = t->n + n + 1u;
    if (need > t->cap) {
        size_t cap = t->cap ? t->cap : 256u;
        while (cap < need) cap *= 2u;
        wchar_t *next = realloc(t->s, cap * sizeof(wchar_t));
        if (next == NULL) { t->failed = true; return false; }
        t->s = next;
        t->cap = cap;
    }
    if (n > 0u) memcpy(t->s + t->n, s, n * sizeof(wchar_t));
    t->s[need - 1u] = 0;
    t->n = need;
    return true;
}

static void text_free(Text *t) {
    free(t->s);
    *t = (Text){ 0 };
}

static _Thread_local Text g_answer;

static bool answer(const wchar_t *s) { return text_add(&g_answer, s, wcslen(s), ANSWER_MAX); }
static uint32_t answered(void) { return g_answer.failed ? ERROR_NOT_ENOUGH_MEMORY : 0u; }

uint64_t pv_shell_answer_len(void) { return g_answer.n; }

uint64_t pv_shell_answer(uint16_t *out, size_t cap) {
    size_t n = g_answer.n;
    if (n > cap || (n > 0u && out == NULL)) return 0u;
    if (n > 0u) memcpy(out, g_answer.s, n * sizeof(wchar_t));
    text_free(&g_answer);
    return n;
}

// ---- COM ----

static bool com_enter(bool *leave) {
    HRESULT hr = CoInitializeEx(NULL, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
    *leave = SUCCEEDED(hr);
    return SUCCEEDED(hr) || hr == RPC_E_CHANGED_MODE;
}

static uint32_t from_hr(HRESULT hr) {
    if (SUCCEEDED(hr)) return 0u;
    return HRESULT_FACILITY(hr) == FACILITY_WIN32 ? (uint32_t)HRESULT_CODE(hr) : (uint32_t)hr;
}

static HRESULT item_of(const wchar_t *path, IShellItem **out) {
    return SHCreateItemFromParsingName(path, NULL, &IID_IShellItem, (void **)out);
}

// ---- the window ----

static bool ours(HWND w) {
    DWORD pid = 0u;
    return IsWindow(w) && GetWindowThreadProcessId(w, &pid) != 0u && pid == GetCurrentProcessId();
}

static BOOL CALLBACK find_ui(HWND w, LPARAM out) {
    wchar_t cls[32];
    if (!ours(w) || GetClassNameW(w, cls, 32) == 0 || wcscmp(cls, L"BloodUiWindowClass") != 0) return TRUE;
    HWND *found = (HWND *)out;
    if (*found == NULL || IsWindowVisible(w)) *found = w;
    return !IsWindowVisible(w);
}

static HWND ui_window(void) {
    HWND found = NULL;
    (void)EnumWindows(find_ui, (LPARAM)&found);
    return found;
}

uint32_t pv_shell_window(uint64_t *window) {
    NEED(window);
    HWND w = ui_window();
    *window = 0u;
    if (w == NULL || !ours(w)) return ERROR_INVALID_WINDOW_HANDLE;
    *window = (uint64_t)(uintptr_t)w;
    return 0u;
}

static HWND owner_of(uint64_t w) {
    HWND h = (HWND)(uintptr_t)w;
    return h != NULL && ours(h) ? h : NULL;
}

// ---- dialogs ----

static HRESULT add_path(IShellItem *item) {
    PWSTR path = NULL;
    HRESULT hr = IShellItem_GetDisplayName(item, SIGDN_FILESYSPATH, &path);
    if (SUCCEEDED(hr) && !answer(path)) hr = E_OUTOFMEMORY;
    CoTaskMemFree(path);
    return hr;
}

static HRESULT start_dialog(IFileDialog *d, DWORD add, const wchar_t *title, const wchar_t *folder) {
    DWORD opts = 0u;
    HRESULT hr = IFileDialog_GetOptions(d, &opts);
    if (SUCCEEDED(hr)) hr = IFileDialog_SetOptions(d, opts | add | FOS_FORCEFILESYSTEM | FOS_NOCHANGEDIR | FOS_PATHMUSTEXIST);
    if (SUCCEEDED(hr) && *title) hr = IFileDialog_SetTitle(d, title);
    IShellItem *at = NULL;
    if (SUCCEEDED(hr) && *folder && SUCCEEDED(item_of(folder, &at))) {
        (void)IFileDialog_SetFolder(d, at);
        IShellItem_Release(at);
    }
    return hr;
}

uint32_t pv_shell_open_dialog(uint64_t owner, const uint16_t *title, size_t title_n, const uint16_t *folder, size_t folder_n, uint32_t pick_folders, uint32_t many) {
    NEED(text_ok(title, title_n) && text_ok(folder, folder_n));
    text_free(&g_answer);
    bool leave;
    if (!com_enter(&leave)) return ERROR_GEN_FAILURE;
    IFileOpenDialog *d = NULL;
    IShellItemArray *got = NULL;
    HRESULT hr = CoCreateInstance(&CLSID_FileOpenDialog, NULL, CLSCTX_INPROC_SERVER, &IID_IFileOpenDialog, (void **)&d);
    if (SUCCEEDED(hr)) hr = start_dialog((IFileDialog *)d, (pick_folders ? FOS_PICKFOLDERS : FOS_FILEMUSTEXIST) | (many ? FOS_ALLOWMULTISELECT : 0u), W(title), W(folder));
    if (SUCCEEDED(hr)) hr = IFileOpenDialog_Show(d, owner_of(owner));
    if (SUCCEEDED(hr)) hr = IFileOpenDialog_GetResults(d, &got);
    DWORD n = 0u;
    if (SUCCEEDED(hr)) hr = IShellItemArray_GetCount(got, &n);
    for (DWORD i = 0u; SUCCEEDED(hr) && i < n; i++) {
        IShellItem *item = NULL;
        hr = IShellItemArray_GetItemAt(got, i, &item);
        if (SUCCEEDED(hr)) {
            hr = add_path(item);
            IShellItem_Release(item);
        }
    }
    if (got) IShellItemArray_Release(got);
    if (d) IFileOpenDialog_Release(d);
    if (leave) CoUninitialize();
    return from_hr(hr);
}

// ---- opening ----

uint32_t pv_shell_open(const uint16_t *target, size_t target_n) {
    NEED(text_ok(target, target_n));
    bool leave;
    if (!com_enter(&leave)) return ERROR_GEN_FAILURE;
    SHELLEXECUTEINFOW how = { .cbSize = sizeof how, .fMask = SEE_MASK_FLAG_NO_UI | SEE_MASK_NOASYNC, .lpVerb = L"open", .lpFile = W(target), .nShow = SW_SHOWNORMAL };
    uint32_t rc = ShellExecuteExW(&how) ? 0u : last_error();
    if (leave) CoUninitialize();
    return rc;
}

uint32_t pv_shell_start(const uint16_t *program, size_t program_n, const uint16_t *args, size_t args_n) {
    NEED(text_ok(program, program_n) && text_ok(args, args_n));
    bool leave;
    if (!com_enter(&leave)) return ERROR_GEN_FAILURE;
    SHELLEXECUTEINFOW how = { .cbSize = sizeof how, .fMask = SEE_MASK_FLAG_NO_UI | SEE_MASK_NOASYNC, .lpVerb = L"open", .lpFile = W(program), .lpParameters = W(args), .nShow = SW_SHOWNORMAL };
    uint32_t rc = ShellExecuteExW(&how) ? 0u : last_error();
    if (leave) CoUninitialize();
    return rc;
}

uint32_t pv_shell_program(void) {
    wchar_t path[1024];
    DWORD n = GetModuleFileNameW(NULL, path, 1024u);
    text_free(&g_answer);
    if (n == 0u || n >= 1024u) return last_error();
    return text_add(&g_answer, path, n, QUEUE_MAX) ? 0u : ERROR_NOT_ENOUGH_MEMORY;
}

uint32_t pv_shell_note_recent(const uint16_t *path, size_t path_n) {
    NEED(text_ok(path, path_n));
    SHAddToRecentDocs(SHARD_PATHW, W(path));
    return 0u;
}

uint32_t pv_shell_reveal(const uint16_t *path, size_t path_n) {
    NEED(text_ok(path, path_n));
    bool leave;
    if (!com_enter(&leave)) return ERROR_GEN_FAILURE;
    PIDLIST_ABSOLUTE id = NULL;
    HRESULT hr = SHParseDisplayName(W(path), NULL, &id, 0u, NULL);
    if (SUCCEEDED(hr)) hr = SHOpenFolderAndSelectItems(id, 0u, NULL, 0u);
    ILFree(id);
    if (leave) CoUninitialize();
    return from_hr(hr);
}

uint32_t pv_shell_runs(const uint16_t *path, size_t path_n) {
    return !text_ok(path, path_n) || AssocIsDangerous(PathFindExtensionW(W(path))) ? 1u : 0u;
}

// ---- settings and places ----

uint32_t pv_shell_reg_value(const uint16_t *key, size_t key_n, const uint16_t *name, size_t name_n, uint32_t *number) {
    NEED(text_ok(key, key_n) && text_ok(name, name_n) && number);
    text_free(&g_answer);
    *number = 0u;
    wchar_t text[1024];
    DWORD size = sizeof text;
    LSTATUS rc = RegGetValueW(HKEY_CURRENT_USER, W(key), W(name), RRF_RT_REG_SZ, NULL, text, &size);
    if (rc == ERROR_SUCCESS) {
        (void)answer(text);
        return answered();
    }
    if (rc != ERROR_UNSUPPORTED_TYPE) return (uint32_t)rc;
    size = sizeof(DWORD);
    return (uint32_t)RegGetValueW(HKEY_CURRENT_USER, W(key), W(name), RRF_RT_REG_DWORD, NULL, number, &size);
}

uint32_t pv_shell_reg_keys(const uint16_t *key, size_t key_n) {
    NEED(text_ok(key, key_n));
    text_free(&g_answer);
    HKEY k = NULL;
    LSTATUS rc = RegOpenKeyExW(HKEY_CURRENT_USER, W(key), 0u, KEY_READ, &k);
    if (rc != ERROR_SUCCESS) return (uint32_t)rc;
    for (DWORD i = 0u; i < 4096u; i++) {
        wchar_t name[256];
        DWORD n = 256u;
        rc = RegEnumKeyExW(k, i, name, &n, NULL, NULL, NULL, NULL);
        if (rc != ERROR_SUCCESS) break;
        (void)answer(name);
    }
    RegCloseKey(k);
    return rc == ERROR_SUCCESS || rc == ERROR_NO_MORE_ITEMS ? answered() : (uint32_t)rc;
}

uint32_t pv_shell_drives(void) { return GetLogicalDrives(); }

uint32_t pv_shell_folder(uint32_t which) {
    static const KNOWNFOLDERID *const ids[] = {
        &FOLDERID_Documents, &FOLDERID_Downloads, &FOLDERID_Desktop, &FOLDERID_Pictures, &FOLDERID_Videos,
        &FOLDERID_Profile, &FOLDERID_LocalAppData, &FOLDERID_Fonts,
    };
    NEED(which < ARRAYSIZE(ids));
    text_free(&g_answer);
    PWSTR path = NULL;
    HRESULT hr = SHGetKnownFolderPath(ids[which], KF_FLAG_DEFAULT, NULL, &path);
    if (SUCCEEDED(hr)) (void)answer(path);
    CoTaskMemFree(path);
    return FAILED(hr) ? from_hr(hr) : answered();
}

uint32_t pv_shell_names(const uint16_t *pattern, size_t pattern_n) {
    NEED(text_ok(pattern, pattern_n));
    text_free(&g_answer);
    WIN32_FIND_DATAW at;
    HANDLE find = FindFirstFileExW(W(pattern), FindExInfoBasic, &at, FindExSearchNameMatch, NULL, FIND_FIRST_EX_LARGE_FETCH);
    if (find == INVALID_HANDLE_VALUE) return last_error();
    DWORD end;
    do {
        if (!(at.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY)) (void)answer(at.cFileName);
    } while (FindNextFileW(find, &at));
    end = GetLastError();
    FindClose(find);
    return end == ERROR_NO_MORE_FILES ? answered() : end;
}

// ---- files ----

uint32_t pv_shell_make_folder(const uint16_t *path, size_t path_n) {
    NEED(text_ok(path, path_n));
    return CreateDirectoryW(W(path), NULL) ? 0u : last_error();
}

uint32_t pv_shell_share_file(const uint16_t *from, size_t from_n, const uint16_t *to, size_t to_n) {
    NEED(text_ok(from, from_n) && text_ok(to, to_n));
    return CreateHardLinkW(W(to), W(from), NULL) ? 0u : last_error();
}

uint32_t pv_shell_drop_folder(const uint16_t *path, size_t path_n) {
    NEED(text_ok(path, path_n));
    return RemoveDirectoryW(W(path)) ? 0u : last_error();
}

uint32_t pv_shell_move(const uint16_t *from, size_t from_n, const uint16_t *to, size_t to_n, uint32_t copy_files) {
    NEED(text_ok(from, from_n) && text_ok(to, to_n));
    // Without MOVEFILE_REPLACE_EXISTING, Windows refuses when `to` is taken.
    DWORD how = MOVEFILE_WRITE_THROUGH | (copy_files ? MOVEFILE_COPY_ALLOWED : 0u);
    return MoveFileExW(W(from), W(to), how) ? 0u : last_error();
}

uint32_t pv_shell_is_folder(const uint16_t *path, size_t path_n, uint32_t *folder) {
    NEED(text_ok(path, path_n) && folder);
    DWORD a = GetFileAttributesW(W(path));
    if (a == INVALID_FILE_ATTRIBUTES) return last_error();
    *folder = (a & FILE_ATTRIBUTE_DIRECTORY) != 0u;
    return 0u;
}

uint32_t pv_shell_volume(const uint16_t *path, size_t path_n, uint32_t *kind) {
    NEED(text_ok(path, path_n) && kind);
    text_free(&g_answer);
    wchar_t root[1024], name[64];
    if (!GetVolumePathNameW(W(path), root, 1024u)) return last_error();
    *kind = GetDriveTypeW(root);
    if (!GetVolumeNameForVolumeMountPointW(root, name, 64u)) return last_error();
    (void)answer(name);
    return answered();
}

static uint32_t measure(wchar_t *path, size_t n, size_t cap, uint32_t depth, uint64_t *bytes, uint64_t *items) {
    if (depth > DEPTH_MAX || n + 3u > cap) return ERROR_FILENAME_EXCED_RANGE;
    memcpy(path + n, L"\\*", 3u * sizeof(wchar_t));
    WIN32_FIND_DATAW at;
    HANDLE find = FindFirstFileExW(path, FindExInfoBasic, &at, FindExSearchNameMatch, NULL, FIND_FIRST_EX_LARGE_FETCH);
    if (find == INVALID_HANDLE_VALUE) return last_error();
    uint32_t rc = 0u;
    for (;;) {
        if (wcscmp(at.cFileName, L".") != 0 && wcscmp(at.cFileName, L"..") != 0) {
            if (++*items > ITEMS_MAX) { rc = ERROR_TOO_MANY_NAMES; break; }
            *bytes += ((uint64_t)at.nFileSizeHigh << 32u) | at.nFileSizeLow;
            if ((at.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) && !(at.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT)) {
                size_t k = wcslen(at.cFileName);
                if (n + k + 2u > cap) { rc = ERROR_FILENAME_EXCED_RANGE; break; }
                path[n] = L'\\';
                memcpy(path + n + 1u, at.cFileName, (k + 1u) * sizeof(wchar_t));
                rc = measure(path, n + 1u + k, cap, depth + 1u, bytes, items);
                if (rc != 0u) break;
            }
        }
        if (!FindNextFileW(find, &at)) {
            DWORD end = GetLastError();
            rc = end == ERROR_NO_MORE_FILES ? 0u : end;
            break;
        }
    }
    FindClose(find);
    return rc;
}

uint32_t pv_shell_measure(const uint16_t *path, size_t path_n, uint64_t *bytes, uint64_t *items) {
    NEED(text_ok(path, path_n) && bytes && items);
    *bytes = 0u;
    *items = 1u;
    WIN32_FILE_ATTRIBUTE_DATA at;
    if (!GetFileAttributesExW(W(path), GetFileExInfoStandard, &at)) return last_error();
    if (!(at.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY)) {
        *bytes = ((uint64_t)at.nFileSizeHigh << 32u) | at.nFileSizeLow;
        return 0u;
    }
    if (at.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) return 0u;
    const size_t cap = 32768u;
    if (path_n > cap) return ERROR_FILENAME_EXCED_RANGE;
    wchar_t *work = malloc(cap * sizeof(wchar_t));
    if (work == NULL) return ERROR_NOT_ENOUGH_MEMORY;
    memcpy(work, path, path_n * sizeof(wchar_t));
    uint32_t rc = measure(work, path_n - 1u, cap, 0u, bytes, items);
    free(work);
    return rc;
}

// Watches a delete and stops anything that wouldn't land in the Recycle Bin.
typedef IFileOperationProgressSink Sink;
#define SINK static HRESULT STDMETHODCALLTYPE
SINK sink_query(Sink *s, REFIID id, void **out) {
    bool known = IsEqualIID(id, &IID_IUnknown) || IsEqualIID(id, &IID_IFileOperationProgressSink);
    *out = known ? s : NULL;
    return known ? S_OK : E_NOINTERFACE;
}
static ULONG STDMETHODCALLTYPE sink_ref(Sink *) { return 1u; }
SINK sink_plain(Sink *) { return S_OK; }
SINK sink_finish(Sink *, HRESULT) { return S_OK; }
SINK sink_pre_rename(Sink *, DWORD, IShellItem *, LPCWSTR) { return S_OK; }
SINK sink_post_rename(Sink *, DWORD, IShellItem *, LPCWSTR, HRESULT, IShellItem *) { return S_OK; }
SINK sink_pre_to(Sink *, DWORD, IShellItem *, IShellItem *, LPCWSTR) { return S_OK; }
SINK sink_post_to(Sink *, DWORD, IShellItem *, IShellItem *, LPCWSTR, HRESULT, IShellItem *) { return S_OK; }
SINK sink_pre_delete(Sink *, DWORD flags, IShellItem *) { return (flags & TSF_DELETE_RECYCLE_IF_POSSIBLE) ? S_OK : E_ABORT; }
SINK sink_post_delete(Sink *, DWORD, IShellItem *, HRESULT, IShellItem *) { return S_OK; }
SINK sink_pre_new(Sink *, DWORD, IShellItem *, LPCWSTR) { return S_OK; }
SINK sink_post_new(Sink *, DWORD, IShellItem *, LPCWSTR, LPCWSTR, DWORD, HRESULT, IShellItem *) { return S_OK; }
SINK sink_progress(Sink *, UINT, UINT) { return S_OK; }

static IFileOperationProgressSinkVtbl g_sink_calls = {
    .QueryInterface = sink_query, .AddRef = sink_ref, .Release = sink_ref,
    .StartOperations = sink_plain, .FinishOperations = sink_finish,
    .PreRenameItem = sink_pre_rename, .PostRenameItem = sink_post_rename,
    .PreMoveItem = sink_pre_to, .PostMoveItem = sink_post_to,
    .PreCopyItem = sink_pre_to, .PostCopyItem = sink_post_to,
    .PreDeleteItem = sink_pre_delete, .PostDeleteItem = sink_post_delete,
    .PreNewItem = sink_pre_new, .PostNewItem = sink_post_new,
    .UpdateProgress = sink_progress, .ResetTimer = sink_plain, .PauseTimer = sink_plain, .ResumeTimer = sink_plain,
};
static Sink g_sink = { .lpVtbl = &g_sink_calls };

typedef enum { OP_RECYCLE, OP_ERASE, OP_COPY } Op;

static uint32_t file_op(Op op, const wchar_t *paths, size_t n, const wchar_t *into) {
    bool leave;
    if (!com_enter(&leave)) return ERROR_GEN_FAILURE;
    IFileOperation *work = NULL;
    IShellItem *folder = NULL;
    HRESULT hr = CoCreateInstance(&CLSID_FileOperation, NULL, CLSCTX_ALL, &IID_IFileOperation, (void **)&work);
    DWORD flags = FOF_NOCONFIRMATION | FOF_NOERRORUI | FOF_SILENT | FOF_NOCONFIRMMKDIR | FOFX_EARLYFAILURE;
    // Should Windows still find it can't recycle something, its warning is better than a silent delete.
    if (op == OP_RECYCLE) flags |= FOF_ALLOWUNDO | FOF_WANTNUKEWARNING | FOFX_RECYCLEONDELETE | FOFX_ADDUNDORECORD;
    if (SUCCEEDED(hr)) hr = IFileOperation_SetOperationFlags(work, flags);
    if (SUCCEEDED(hr) && into != NULL) hr = item_of(into, &folder);
    for (size_t at = 0u; SUCCEEDED(hr) && at < n; at += wcslen(paths + at) + 1u) {
        IShellItem *item = NULL;
        hr = item_of(paths + at, &item);
        if (FAILED(hr)) break;
        if (op == OP_COPY) hr = IFileOperation_CopyItem(work, item, folder, NULL, NULL);
        else hr = IFileOperation_DeleteItem(work, item, op == OP_RECYCLE ? &g_sink : NULL);
        IShellItem_Release(item);
    }
    if (SUCCEEDED(hr)) hr = IFileOperation_PerformOperations(work);
    BOOL stopped = FALSE;
    if (SUCCEEDED(hr)) hr = IFileOperation_GetAnyOperationsAborted(work, &stopped);
    if (SUCCEEDED(hr) && stopped) hr = E_ABORT;
    if (folder) IShellItem_Release(folder);
    if (work) IFileOperation_Release(work);
    if (leave) CoUninitialize();
    return from_hr(hr);
}

uint32_t pv_shell_recycle(const uint16_t *paths, size_t paths_n) {
    NEED(text_ok(paths, paths_n));
    return file_op(OP_RECYCLE, W(paths), paths_n, NULL);
}

uint32_t pv_shell_erase(const uint16_t *path, size_t path_n) {
    NEED(text_ok(path, path_n));
    return file_op(OP_ERASE, W(path), path_n, NULL);
}

// ---- other programs ----

#define OUTPUT_MAX (64u * 1024u * 1024u)
static thread_local uint8_t *g_output;
static thread_local size_t g_output_n;

typedef struct { HANDLE to; const uint8_t *data; size_t n; } Feed;

static DWORD WINAPI feed(LPVOID p) {
    Feed *f = p;
    while (f->n > 0u) {
        DWORD put = 0u;
        if (!WriteFile(f->to, f->data, f->n > 65536u ? 65536u : (DWORD)f->n, &put, NULL) || put == 0u) break;
        f->data += put;
        f->n -= put;
    }
    CloseHandle(f->to);
    return 0u;
}

// A name without a folder is one of Windows' own programs: looking it up any other way could find
// one that lies about in the current folder.
uint32_t pv_shell_run(const uint16_t *exe, size_t exe_n, const uint16_t *line, size_t line_n, const uint8_t *input, size_t input_n, uint32_t wait_ms, uint32_t *status, uint64_t *output_n) {
    NEED(text_ok(exe, exe_n) && text_ok(line, line_n) && line_n < 32000u && (input != NULL || input_n == 0u) && status != NULL && output_n != NULL);
    free(g_output);
    g_output = NULL;
    g_output_n = 0u;
    wchar_t full[MAX_PATH * 2];
    if (wcschr(W(exe), L'\\') != NULL) {
        if (wcslen(W(exe)) >= MAX_PATH * 2) return ERROR_FILE_NOT_FOUND;
        wcscpy_s(full, MAX_PATH * 2, W(exe));
    } else {
        UINT n = GetSystemDirectoryW(full, MAX_PATH);
        if (n == 0u || n >= MAX_PATH || swprintf_s(full + n, MAX_PATH, L"\\%ls", W(exe)) < 0) return ERROR_FILE_NOT_FOUND;
    }
    wchar_t *own = _wcsdup(W(line));
    if (own == NULL) return ERROR_NOT_ENOUGH_MEMORY;
    SECURITY_ATTRIBUTES shared = { .nLength = sizeof shared, .bInheritHandle = TRUE };
    HANDLE in[2] = { NULL, NULL }, out[2] = { NULL, NULL };
    HANDLE none = CreateFileW(L"NUL", GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, &shared, OPEN_EXISTING, 0u, NULL);
    STARTUPINFOEXW start = { .StartupInfo = { .cb = sizeof start, .dwFlags = STARTF_USESTDHANDLES } };
    PROCESS_INFORMATION child = { 0 };
    SIZE_T list_n = 0u;
    bool listed = false;
    uint32_t code = none == INVALID_HANDLE_VALUE || !CreatePipe(&out[0], &out[1], &shared, 65536u) || (input_n > 0u && !CreatePipe(&in[0], &in[1], &shared, 65536u)) ? last_error() : 0u;
    if (code == 0u) {
        SetHandleInformation(out[0], HANDLE_FLAG_INHERIT, 0u);
        if (in[1] != NULL) SetHandleInformation(in[1], HANDLE_FLAG_INHERIT, 0u);
        start.StartupInfo.hStdInput = input_n > 0u ? in[0] : none;
        start.StartupInfo.hStdOutput = out[1];
        start.StartupInfo.hStdError = none;
        // Only these three: anything else Paperview has open stays its own.
        HANDLE given[3] = { out[1], none, in[0] };
        InitializeProcThreadAttributeList(NULL, 1u, 0u, &list_n);
        start.lpAttributeList = malloc(list_n);
        listed = start.lpAttributeList != NULL && InitializeProcThreadAttributeList(start.lpAttributeList, 1u, 0u, &list_n);
        if (!listed || !UpdateProcThreadAttribute(start.lpAttributeList, 0u, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, given, (input_n > 0u ? 3u : 2u) * sizeof(HANDLE), NULL, NULL)) code = ERROR_NOT_ENOUGH_MEMORY;
    }
    if (code == 0u && !CreateProcessW(full, own, NULL, NULL, TRUE, CREATE_NO_WINDOW | EXTENDED_STARTUPINFO_PRESENT, NULL, NULL, &start.StartupInfo, &child)) code = last_error();
    if (in[0] != NULL) CloseHandle(in[0]);
    if (out[1] != NULL) CloseHandle(out[1]);
    if (none != INVALID_HANDLE_VALUE) CloseHandle(none);
    if (code == 0u) {
        Feed work = { in[1], input, input_n };
        HANDLE feeder = NULL;
        if (input_n > 0u) {
            feeder = CreateThread(NULL, 0u, feed, &work, 0u, NULL);
            if (feeder == NULL) { CloseHandle(in[1]); code = ERROR_NOT_ENOUGH_MEMORY; }
            in[1] = NULL;
        }
        size_t cap = 0u;
        ULONGLONG until = GetTickCount64() + wait_ms;
        while (code == 0u) {
            DWORD ready = 0u, got = 0u;
            if (!PeekNamedPipe(out[0], NULL, 0u, NULL, &ready, NULL)) break;
            if (ready == 0u) {
                if (GetTickCount64() > until) code = ERROR_TIMEOUT;
                else Sleep(1u);
                continue;
            }
            if (g_output_n + ready > cap) {
                cap = (g_output_n + ready) * 2u;
                uint8_t *more = cap > OUTPUT_MAX * 2u ? NULL : realloc(g_output, cap);
                if (more == NULL) { code = ERROR_NOT_ENOUGH_MEMORY; break; }
                g_output = more;
            }
            if (!ReadFile(out[0], g_output + g_output_n, ready, &got, NULL)) break;
            g_output_n += got;
        }
        if (code == 0u && WaitForSingleObject(child.hProcess, 5000u) != WAIT_OBJECT_0) code = ERROR_TIMEOUT;
        if (code != 0u) { TerminateProcess(child.hProcess, 1u); WaitForSingleObject(child.hProcess, 2000u); }
        DWORD ended = 1u;
        GetExitCodeProcess(child.hProcess, &ended);
        *status = ended;
        if (feeder != NULL) { WaitForSingleObject(feeder, INFINITE); CloseHandle(feeder); }
        CloseHandle(child.hThread);
        CloseHandle(child.hProcess);
    }
    if (in[1] != NULL) CloseHandle(in[1]);
    if (out[0] != NULL) CloseHandle(out[0]);
    if (listed) DeleteProcThreadAttributeList(start.lpAttributeList);
    free(start.lpAttributeList);
    free(own);
    *output_n = g_output_n;
    return code;
}

uint32_t pv_shell_output(uint8_t *out, size_t n) {
    NEED(n == g_output_n);
    if (n > 0u) memcpy(out, g_output, n);
    free(g_output);
    g_output = NULL;
    g_output_n = 0u;
    return 0u;
}

uint32_t pv_shell_copy_into(const uint16_t *from, size_t from_n, const uint16_t *folder, size_t folder_n) {
    NEED(text_ok(from, from_n) && text_ok(folder, folder_n));
    return file_op(OP_COPY, W(from), from_n, W(folder));
}

// ---- clipboard ----

static bool clip_open(HWND owner) {
    for (int i = 0; i < 20; i++) {
        if (OpenClipboard(owner)) return true;
        Sleep(10u);
    }
    return false;
}

uint32_t pv_shell_clip_text(void) {
    text_free(&g_answer);
    if (!clip_open(NULL)) return last_error();
    HANDLE h = GetClipboardData(CF_UNICODETEXT);
    const wchar_t *s = h ? GlobalLock(h) : NULL;
    if (s != NULL) {
        (void)text_add(&g_answer, s, wcsnlen(s, GlobalSize(h) / sizeof(wchar_t)), ANSWER_MAX);
        GlobalUnlock(h);
    }
    CloseClipboard();
    return answered();
}

uint32_t pv_shell_clip_set(uint32_t format, const uint8_t *data, size_t n) {
    NEED(n == 0u || data);
    HGLOBAL mem = NULL;
    if (n > 0u) {
        mem = GlobalAlloc(GMEM_MOVEABLE, n);
        void *to = mem ? GlobalLock(mem) : NULL;
        if (to == NULL) { if (mem) GlobalFree(mem); return ERROR_NOT_ENOUGH_MEMORY; }
        memcpy(to, data, n);
        GlobalUnlock(mem);
    }
    // SetClipboardData needs a window that owns the clipboard. The data outlives it.
    HWND owner = CreateWindowExW(0u, L"STATIC", L"", 0u, 0, 0, 0, 0, HWND_MESSAGE, NULL, NULL, NULL);
    uint32_t rc = 0u;
    if (owner == NULL || !clip_open(owner)) rc = last_error();
    else {
        if (!EmptyClipboard()) rc = last_error();
        else if (mem != NULL) {
            if (SetClipboardData(format, mem)) mem = NULL;
            else rc = last_error();
        }
        CloseClipboard();
    }
    if (owner) DestroyWindow(owner);
    if (mem) GlobalFree(mem);
    return rc;
}

// ---- printing ----

static struct { HDC dc; HGLOBAL mode; bool on_page; } g_print;

static void print_forget(void) {
    if (g_print.dc) DeleteDC(g_print.dc);
    if (g_print.mode) GlobalFree(g_print.mode);
    memset(&g_print, 0, sizeof g_print);
}

uint32_t pv_shell_print_start(uint64_t owner, const uint16_t *title, size_t title_n, uint32_t pages, uint32_t *ranges, size_t cap, uint32_t *used) {
    NEED(text_ok(title, title_n) && pages > 0u && ranges && used);
    *used = 0u;
    if (g_print.dc) return ERROR_BUSY;
    HWND over = owner_of(owner);
    if (over == NULL) return ERROR_INVALID_WINDOW_HANDLE;
    bool leave;
    if (!com_enter(&leave)) return ERROR_GEN_FAILURE;
    PRINTPAGERANGE picked[32] = { { 1u, pages } };
    PRINTDLGEXW d = {
        .lStructSize = sizeof d, .hwndOwner = over,
        .Flags = PD_RETURNDC | PD_ALLPAGES | PD_NOSELECTION | PD_NOCURRENTPAGE | PD_USEDEVMODECOPIESANDCOLLATE,
        .nPageRanges = 1u, .nMaxPageRanges = 32u, .lpPageRanges = picked,
        .nMinPage = 1u, .nMaxPage = pages, .nCopies = 1u, .nStartPage = START_PAGE_GENERAL,
    };
    HRESULT hr = PrintDlgExW(&d);
    if (leave) CoUninitialize();
    if (d.hDevNames) GlobalFree(d.hDevNames);
    g_print.dc = d.hDC;
    g_print.mode = d.hDevMode;
    uint32_t rc = from_hr(hr);
    if (rc == 0u && d.dwResultAction != PD_RESULT_PRINT) rc = ERROR_CANCELLED;
    if (rc == 0u && g_print.dc == NULL) rc = ERROR_INVALID_PRINTER_NAME;
    if (rc == 0u && (d.Flags & PD_PAGENUMS)) {
        for (DWORD i = 0u; i < d.nPageRanges && i < 32u && *used + 2u <= cap; i++) {
            ranges[(*used)++] = picked[i].nFromPage;
            ranges[(*used)++] = picked[i].nToPage;
        }
    }
    if (rc == 0u) {
        DOCINFOW doc = { .cbSize = sizeof doc, .lpszDocName = W(title) };
        if (StartDocW(g_print.dc, &doc) <= 0) rc = last_error();
    }
    if (rc != 0u) print_forget();
    return rc;
}

uint32_t pv_shell_print_sheet(uint32_t landscape, int32_t *paper, size_t cap) {
    NEED(paper && cap >= 6u);
    if (g_print.dc == NULL || g_print.on_page) return ERROR_INVALID_STATE;
    DEVMODEW *mode = g_print.mode ? GlobalLock(g_print.mode) : NULL;
    if (mode != NULL) {
        short want = landscape ? DMORIENT_LANDSCAPE : DMORIENT_PORTRAIT;
        if ((mode->dmFields & DM_ORIENTATION) && mode->dmOrientation != want) {
            mode->dmOrientation = want;
            (void)ResetDCW(g_print.dc, mode);
        }
        GlobalUnlock(g_print.mode);
    }
    static const int caps[6] = { PHYSICALWIDTH, PHYSICALHEIGHT, PHYSICALOFFSETX, PHYSICALOFFSETY, LOGPIXELSX, LOGPIXELSY };
    for (int i = 0; i < 6; i++) paper[i] = GetDeviceCaps(g_print.dc, caps[i]);
    if (StartPage(g_print.dc) <= 0) return last_error();
    g_print.on_page = true;
    return 0u;
}

uint32_t pv_shell_print_picture(const uint8_t *bgrx, size_t n, uint32_t w, uint32_t h, int32_t x, int32_t y, int32_t dw, int32_t dh) {
    NEED(bgrx && w > 0u && h > 0u && w <= 65535u && h <= 65535u && n == (size_t)w * h * 4u);
    if (g_print.dc == NULL || !g_print.on_page) return ERROR_INVALID_STATE;
    BITMAPINFO info = { .bmiHeader = { .biSize = sizeof(BITMAPINFOHEADER), .biWidth = (LONG)w, .biHeight = -(LONG)h, .biPlanes = 1, .biBitCount = 32, .biCompression = BI_RGB } };
    SetStretchBltMode(g_print.dc, HALFTONE);
    SetBrushOrgEx(g_print.dc, 0, 0, NULL);
    int drawn = StretchDIBits(g_print.dc, x, y, dw, dh, 0, 0, (int)w, (int)h, bgrx, &info, DIB_RGB_COLORS, SRCCOPY);
    uint32_t rc = drawn == 0 || drawn == (int)GDI_ERROR ? last_error() : 0u;
    g_print.on_page = false;
    if (EndPage(g_print.dc) <= 0 && rc == 0u) rc = last_error();
    return rc;
}

uint32_t pv_shell_print_end(uint32_t keep) {
    if (g_print.dc == NULL) return 0u;
    uint32_t rc = 0u;
    if (!keep) AbortDoc(g_print.dc);
    else if (EndDoc(g_print.dc) <= 0) rc = last_error();
    print_forget();
    return rc;
}

// ---- queues filled by window messages ----

static SRWLOCK g_lock = SRWLOCK_INIT;
static Text g_drops, g_messages;
static bool g_files_over;

static uint32_t take(Text *from) {
    text_free(&g_answer);
    AcquireSRWLockExclusive(&g_lock);
    g_answer = *from;
    *from = (Text){ 0 };
    ReleaseSRWLockExclusive(&g_lock);
    g_answer.failed = false;
    return 0u;
}

uint32_t pv_shell_take_drops(void) { return take(&g_drops); }
uint32_t pv_shell_take_messages(void) { return take(&g_messages); }

static void add_drops(HDROP drop) {
    UINT n = DragQueryFileW(drop, UINT32_MAX, NULL, 0u);
    AcquireSRWLockExclusive(&g_lock);
    for (UINT i = 0u; i < n && !g_drops.failed; i++) {
        UINT len = DragQueryFileW(drop, i, NULL, 0u);
        wchar_t *path = len > 0u && len < 32768u ? malloc((len + 1u) * sizeof(wchar_t)) : NULL;
        if (path == NULL) continue;
        if (DragQueryFileW(drop, i, path, len + 1u) == len) (void)text_add(&g_drops, path, len, QUEUE_MAX);
        free(path);
    }
    ReleaseSRWLockExclusive(&g_lock);
}

// Presses ui doesn't pass on: kind, x, y. Only the window's own thread touches them.
#define PRESSES 32u
enum { PRESS_RIGHT = 1, PRESS_BACK = 2, PRESS_FORWARD = 3, PRESS_MENU_KEY = 4, PRESS_DROP = 5, PRESS_FULL_KEY = 6, PRESS_WRAP_KEY = 7, PRESS_MIDDLE = 8, PRESS_MIDDLE_UP = 9 };
static int32_t g_press[PRESSES * 3u];
static uint32_t g_press_n;

static void add_press(HWND w, int32_t kind, int x, int y) {
    if (g_press_n < PRESSES) {
        g_press[g_press_n * 3u] = kind;
        g_press[g_press_n * 3u + 1u] = x;
        g_press[g_press_n * 3u + 2u] = y;
        g_press_n++;
    }
    // ui waits for input it knows, and the pointer being here ends the wait.
    (void)DefSubclassProc(w, WM_MOUSEMOVE, 0u, MAKELPARAM(x, y));
}

uint32_t pv_shell_take_presses(int32_t *out, size_t n) {
    uint32_t count = g_press_n * 3u <= n ? g_press_n : 0u;
    memcpy(out, g_press, count * 3u * sizeof(int32_t));
    g_press_n = 0u;
    return count;
}

// ---- the window without Windows' own title bar ----

#define FRAME_SPANS 12u
#define FRAME_BUTTON 46
// The bar's height, then where its own controls start and end, in pixels.
static int32_t g_bar[1u + FRAME_SPANS * 2u];
static size_t g_bar_n;
// The window button under the mouse and the one held down: 1 minimize, 2 maximize, 3 close.
static int32_t g_frame_hot;
static int32_t g_frame_held;

// Full screen takes the style away, and then there's no bar to stand in for.
static bool own_bar(HWND w) { return g_bar_n > 0u && (GetWindowLongPtrW(w, GWL_STYLE) & WS_CAPTION) == WS_CAPTION; }

static int frame_edge(HWND w) {
    UINT dpi = GetDpiForWindow(w);
    return GetSystemMetricsForDpi(SM_CYSIZEFRAME, dpi) + GetSystemMetricsForDpi(SM_CXPADDEDBORDER, dpi);
}

static int32_t frame_button(WPARAM hit) { return hit == HTMINBUTTON ? 1 : hit == HTMAXBUTTON ? 2 : hit == HTCLOSE ? 3 : 0; }

static void frame_hot(HWND w, int32_t hot) {
    if (hot == g_frame_hot) return;
    g_frame_hot = hot;
    // Out of the page, so nothing there stays lit, and ui wakes to draw the change.
    (void)DefSubclassProc(w, WM_MOUSEMOVE, 0u, MAKELPARAM(-1, -1));
}

static LRESULT bar_hit(HWND w, LPARAM lp) {
    POINT at = { GET_X_LPARAM(lp), GET_Y_LPARAM(lp) };
    RECT r;
    if (!ScreenToClient(w, &at) || !GetClientRect(w, &r)) return HTCLIENT;
    if (at.y >= g_bar[0]) return HTCLIENT;
    int from_right = (r.right - at.x) / MulDiv(FRAME_BUTTON, (int)GetDpiForWindow(w), 96);
    // A sliver of the window's top edge still resizes it.
    if (!IsZoomed(w) && at.y < frame_edge(w) / 2) return HTTOP;
    if (from_right < 3) return from_right == 0 ? HTCLOSE : from_right == 1 ? HTMAXBUTTON : HTMINBUTTON;
    for (size_t i = 1u; i + 1u < g_bar_n; i += 2u) if (at.x >= g_bar[i] && at.x < g_bar[i + 1u]) return HTCLIENT;
    return HTCAPTION;
}

static void window_menu(HWND w, LPARAM lp) {
    HMENU m = GetSystemMenu(w, FALSE);
    if (m == NULL) return;
    bool big = IsZoomed(w);
    (void)EnableMenuItem(m, SC_RESTORE, big ? MF_ENABLED : MF_GRAYED);
    (void)EnableMenuItem(m, SC_MOVE, big ? MF_GRAYED : MF_ENABLED);
    (void)EnableMenuItem(m, SC_SIZE, big ? MF_GRAYED : MF_ENABLED);
    (void)EnableMenuItem(m, SC_MAXIMIZE, big ? MF_GRAYED : MF_ENABLED);
    int pick = TrackPopupMenu(m, TPM_RETURNCMD | TPM_RIGHTBUTTON, GET_X_LPARAM(lp), GET_Y_LPARAM(lp), 0, w, NULL);
    if (pick != 0) (void)PostMessageW(w, WM_SYSCOMMAND, (WPARAM)pick, 0);
}

// True when the message was the frame's, with what to answer in `out`.
static bool frame_proc(HWND w, UINT msg, WPARAM wp, LPARAM lp, LRESULT *out) {
    *out = 0;
    switch (msg) {
        case WM_NCCALCSIZE: {
            if (!wp) return false;
            RECT *r = &((NCCALCSIZE_PARAMS *)lp)->rgrc[0];
            LONG top = r->top;
            *out = DefSubclassProc(w, msg, wp, lp);
            // A maximized window's edges hang off the screen.
            r->top = top + (IsZoomed(w) ? frame_edge(w) : 0);
            return true;
        }
        case WM_NCHITTEST:
            *out = DefSubclassProc(w, msg, wp, lp);
            if (*out == HTCLIENT) *out = bar_hit(w, lp);
            return true;
        case WM_NCMOUSEMOVE: {
            TRACKMOUSEEVENT t = { .cbSize = sizeof t, .dwFlags = TME_LEAVE | TME_NONCLIENT, .hwndTrack = w };
            (void)TrackMouseEvent(&t);
            frame_hot(w, frame_button(wp));
            return false;
        }
        case WM_NCMOUSELEAVE:
            g_frame_held = 0;
            frame_hot(w, 0);
            return false;
        case WM_MOUSEMOVE:
            g_frame_hot = 0;
            g_frame_held = 0;
            return false;
        case WM_NCLBUTTONDOWN:
        case WM_NCLBUTTONDBLCLK:
            g_frame_held = frame_button(wp);
            if (g_frame_held == 0) return false;
            g_frame_hot = 0;
            frame_hot(w, g_frame_held);
            return true;
        case WM_NCLBUTTONUP: {
            int32_t held = g_frame_held;
            g_frame_held = 0;
            if (held == 0 || held != frame_button(wp)) return false;
            (void)PostMessageW(w, WM_SYSCOMMAND, held == 1 ? SC_MINIMIZE : held == 3 ? SC_CLOSE : IsZoomed(w) ? SC_RESTORE : SC_MAXIMIZE, lp);
            return true;
        }
        case WM_NCRBUTTONUP:
            if (wp != HTCAPTION) return false;
            window_menu(w, lp);
            return true;
        default:
            return false;
    }
}

static LRESULT CALLBACK drop_proc(HWND w, UINT msg, WPARAM wp, LPARAM lp, UINT_PTR id, DWORD_PTR ref);

static HHOOK g_making;
static bool g_arrows_turned;

// Windows' own pointers for this, which wheel mice came with: 32652 and on.
static HCURSOR g_drift;
void pv_shell_drift_pointer(uint32_t way) {
    HCURSOR was = g_drift;
    g_drift = way == 0u || way > 11u ? NULL : LoadCursorW(NULL, MAKEINTRESOURCEW(32651u + way));
    if (g_drift != NULL) SetCursor(g_drift);
    else if (was != NULL) SetCursor(LoadCursorW(NULL, IDC_ARROW));
}

void pv_shell_turn_arrows(uint32_t on) { g_arrows_turned = on != 0u; }

static RECT g_type;

// Where letters go in that Windows doesn't know of, for what's typed in Chinese, Japanese or Korean. No height is nowhere.
// From icu.dll, which Windows has since 1903.
typedef void *(*BreakOpen)(int, const char *, const wchar_t *, int32_t, int *);
typedef int32_t (*BreakTo)(void *, int32_t);
typedef void (*BreakClose)(void *);

uint32_t pv_shell_word(const uint16_t *text, size_t text_n, int32_t at, int32_t *out, size_t n) {
    static HMODULE icu;
    NEED(n == 2u && text_n > 1u && text_n < 100000u && at >= 0);
    if (icu == NULL) icu = LoadLibraryExW(L"icu.dll", NULL, LOAD_LIBRARY_SEARCH_SYSTEM32);
    if (icu == NULL) return ERROR_MOD_NOT_FOUND;
    BreakOpen open = (BreakOpen)(void *)GetProcAddress(icu, "ubrk_open");
    BreakTo before = (BreakTo)(void *)GetProcAddress(icu, "ubrk_preceding"), after = (BreakTo)(void *)GetProcAddress(icu, "ubrk_following");
    BreakClose close = (BreakClose)(void *)GetProcAddress(icu, "ubrk_close");
    if (open == NULL || before == NULL || after == NULL || close == NULL) return ERROR_PROC_NOT_FOUND;
    int32_t all = (int32_t)text_n - 1;
    int failed = 0;
    void *words = open(1, "", W(text), all, &failed);
    if (failed > 0 || words == NULL) return ERROR_INVALID_DATA;
    at = min(at, all - 1);
    out[0] = max(before(words, at + 1), 0);
    out[1] = after(words, at);
    if (out[1] < 0) out[1] = all;
    close(words);
    return 0u;
}

void pv_shell_type_at(int32_t x, int32_t y, int32_t h) { g_type = (RECT){ x, y, x + 1, y + h }; }

static void place_typing(HWND w) {
    HIMC c = g_type.bottom > g_type.top ? ImmGetContext(w) : NULL;
    if (c == NULL) return;
    COMPOSITIONFORM words = { .dwStyle = CFS_POINT, .ptCurrentPos = { g_type.left, g_type.top } };
    CANDIDATEFORM list = { .dwStyle = CFS_EXCLUDE, .ptCurrentPos = { g_type.left, g_type.bottom }, .rcArea = g_type };
    (void)ImmSetCompositionWindow(c, &words);
    (void)ImmSetCandidateWindow(c, &list);
    (void)ImmReleaseContext(w, c);
}

uint32_t pv_shell_still(void) {
    BOOL moves = TRUE;
    return SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, &moves, 0) && !moves ? 1u : 0u;
}

static LRESULT CALLBACK making_proc(int code, WPARAM wp, LPARAM lp) {
    if (code == HCBT_CREATEWND) {
        wchar_t name[32];
        if (GetClassNameW((HWND)wp, name, 32) > 0 && wcscmp(name, L"BloodUiWindowClass") == 0) {
            (void)SetWindowSubclass((HWND)wp, drop_proc, 1u, 0u);
            HHOOK mine = g_making;
            g_making = NULL;
            LRESULT r = CallNextHookEx(mine, code, wp, lp);
            (void)UnhookWindowsHookEx(mine);
            return r;
        }
    }
    return CallNextHookEx(g_making, code, wp, lp);
}

// Sets the bar the window's top is drawn as. The first time, call it before the window is made, from
// the thread that will.
uint32_t pv_shell_frame_set(const int32_t *bar, size_t n) {
    NEED(n >= 1u && n <= 1u + FRAME_SPANS * 2u && n % 2u == 1u);
    memcpy(g_bar, bar, n * sizeof(int32_t));
    // The window is caught as it's made, since changing its frame later takes a visible moment.
    if (g_bar_n == 0u && g_making == NULL) g_making = SetWindowsHookExW(WH_CBT, making_proc, NULL, GetCurrentThreadId());
    g_bar_n = n;
    return 0u;
}

// 1 when maximized, 1 when full screen, the button under the mouse, the one held down, 1 when it has the keyboard,
// and 1 while files are held over it.
uint32_t pv_shell_frame_get(int32_t *out, size_t n) {
    NEED(n == 6u);
    HWND w = ui_window();
    if (w == NULL) return ERROR_INVALID_WINDOW_HANDLE;
    out[0] = IsZoomed(w) ? 1 : 0;
    out[1] = own_bar(w) ? 0 : 1;
    out[2] = g_frame_hot;
    out[3] = g_frame_held;
    out[4] = GetForegroundWindow() == w ? 1 : 0;
    out[5] = g_files_over ? 1 : 0;
    return 0u;
}

// ---- files dragged over the window ----

typedef struct { IDropTarget face; HWND w; bool files; } Target;
static bool g_dragging_out;

static FORMATETC g_files = { CF_HDROP, NULL, DVASPECT_CONTENT, -1, TYMED_HGLOBAL };

// The app looks at the flag when a message wakes it.
static void over(Target *t, bool on) { g_files_over = on; (void)PostMessageW(t->w, WM_NULL, 0u, 0); }

static DWORD taken(const Target *t, DWORD offered) { return !t->files ? DROPEFFECT_NONE : offered & DROPEFFECT_COPY ? DROPEFFECT_COPY : offered & DROPEFFECT_LINK; }

static HRESULT STDMETHODCALLTYPE target_query(IDropTarget *me, REFIID id, void **out) {
    bool mine = IsEqualIID(id, &IID_IUnknown) || IsEqualIID(id, &IID_IDropTarget);
    *out = mine ? me : NULL;
    return mine ? S_OK : E_NOINTERFACE;
}
static ULONG STDMETHODCALLTYPE target_hold(IDropTarget *me) { (void)me; return 1u; }
static HRESULT STDMETHODCALLTYPE target_enter(IDropTarget *me, IDataObject *data, DWORD keys, POINTL at, DWORD *effect) {
    (void)keys; (void)at;
    Target *t = (Target *)me;
    t->files = IDataObject_QueryGetData(data, &g_files) == S_OK;
    *effect = taken(t, *effect);
    if (t->files && !g_dragging_out) over(t, true);
    return S_OK;
}
static HRESULT STDMETHODCALLTYPE target_over(IDropTarget *me, DWORD keys, POINTL at, DWORD *effect) {
    (void)keys; (void)at;
    *effect = taken((Target *)me, *effect);
    return S_OK;
}
static HRESULT STDMETHODCALLTYPE target_leave(IDropTarget *me) { over((Target *)me, false); return S_OK; }
static HRESULT STDMETHODCALLTYPE target_drop(IDropTarget *me, IDataObject *data, DWORD keys, POINTL at, DWORD *effect) {
    (void)keys;
    Target *t = (Target *)me;
    *effect = taken(t, *effect);
    STGMEDIUM held;
    if (t->files && SUCCEEDED(IDataObject_GetData(data, &g_files, &held))) {
        add_drops((HDROP)held.hGlobal);
        ReleaseStgMedium(&held);
        POINT p = { at.x, at.y };
        (void)ScreenToClient(t->w, &p);
        add_press(t->w, PRESS_DROP, p.x, p.y);
    }
    over(t, false);
    return S_OK;
}

// A step of a pinch counts for an eighth of a turn at most, so a sudden one doesn't jump.
static int pinch_step(int turn) { return turn > 15 ? 15 : turn < -15 ? -15 : turn; }

// A touchpad tells of a movement in many small turns of a wheel, and sends them faster than a window is drawn. Those
// that wait become one. Its turns are meant for programs that go three lines of text for a whole one, which is half as
// far as ours do for a mouse. A pinch, which comes with Ctrl, is told as it is.
static WPARAM wheel_of(HWND w, UINT msg, WPARAM wp) {
    static int left[2];
    int turn = GET_WHEEL_DELTA_WPARAM(wp);
    bool pinch = GET_KEYSTATE_WPARAM(wp) & MK_CONTROL;
    INPUT_MESSAGE_SOURCE from = { 0 };
    bool pad = turn % WHEEL_DELTA != 0 || (GetCurrentInputMessageSource(&from) && from.deviceType == IMDT_TOUCHPAD);
    if (!pad) return wp;
    if (pinch) turn = pinch_step(turn);
    MSG next;
    while (PeekMessageW(&next, w, msg, msg, PM_NOREMOVE) && GET_KEYSTATE_WPARAM(next.wParam) == GET_KEYSTATE_WPARAM(wp) && abs(turn) < 8 * WHEEL_DELTA) {
        if (!PeekMessageW(&next, w, msg, msg, PM_REMOVE)) break;
        turn += pinch ? pinch_step(GET_WHEEL_DELTA_WPARAM(next.wParam)) : GET_WHEEL_DELTA_WPARAM(next.wParam);
    }
    // A whole turn would pass for the mouse's.
    if (pinch && turn % WHEEL_DELTA == 0) turn += turn > 0 ? -1 : 1;
    if (!pinch) {
        int *rest = &left[msg == WM_MOUSEHWHEEL];
        turn += *rest;
        *rest = turn % 2;
        turn /= 2;
    }
    return MAKEWPARAM(GET_KEYSTATE_WPARAM(wp), (WORD)(short)turn);
}

static LRESULT CALLBACK drop_proc(HWND w, UINT msg, WPARAM wp, LPARAM lp, UINT_PTR id, DWORD_PTR ref) {
    (void)ref;
    LRESULT framed;
    if (own_bar(w) && frame_proc(w, msg, wp, lp, &framed)) return framed;
    if (msg == WM_DROPFILES) {
        HDROP drop = (HDROP)wp;
        POINT at = { 0 };
        (void)DragQueryPoint(drop, &at);
        add_drops(drop);
        DragFinish(drop);
        add_press(w, PRESS_DROP, at.x, at.y);
        return 0;
    }
    if (msg == WM_MOUSEWHEEL || msg == WM_MOUSEHWHEEL) wp = wheel_of(w, msg, wp);
    if (msg == WM_RBUTTONDOWN) return 0;
    if (msg == WM_RBUTTONUP) {
        add_press(w, PRESS_RIGHT, GET_X_LPARAM(lp), GET_Y_LPARAM(lp));
        return 0;
    }
    if (msg == WM_SETCURSOR && g_drift != NULL && LOWORD(lp) == HTCLIENT) { SetCursor(g_drift); return TRUE; }
    if (msg == WM_MBUTTONDOWN || msg == WM_MBUTTONDBLCLK) {
        SetCapture(w);
        add_press(w, PRESS_MIDDLE, GET_X_LPARAM(lp), GET_Y_LPARAM(lp));
        return 0;
    }
    if (msg == WM_MBUTTONUP) {
        if (GetCapture() == w && !(wp & MK_LBUTTON)) (void)ReleaseCapture();
        add_press(w, PRESS_MIDDLE_UP, GET_X_LPARAM(lp), GET_Y_LPARAM(lp));
        return 0;
    }
    if (msg == WM_XBUTTONUP) {
        add_press(w, GET_XBUTTON_WPARAM(wp) == XBUTTON1 ? PRESS_BACK : PRESS_FORWARD, GET_X_LPARAM(lp), GET_Y_LPARAM(lp));
        return TRUE;
    }
    if (msg == WM_CONTEXTMENU && lp == -1) {
        add_press(w, PRESS_MENU_KEY, 0, 0);
        return 0;
    }
    // Blood's window would switch to the full screen by itself, and the app wouldn't know.
    if (msg == WM_KEYDOWN && wp == VK_F11) {
        if (!(HIWORD(lp) & KF_REPEAT)) add_press(w, PRESS_FULL_KEY, 0, 0);
        return 0;
    }
    // And it lets go of Alt with a letter. Windows would beep at the letter that follows the key.
    if (msg == WM_SYSKEYDOWN && wp == 'Z' && GetKeyState(VK_CONTROL) >= 0 && GetKeyState(VK_SHIFT) >= 0) {
        if (!(HIWORD(lp) & KF_REPEAT)) add_press(w, PRESS_WRAP_KEY, 0, 0);
        return 0;
    }
    if (msg == WM_SYSCHAR && (wp == L'z' || wp == L'Z')) return 0;
    // Blood's window doesn't tell of the plus and minus beside the digits.
    if (msg == WM_KEYDOWN && GetKeyState(VK_CONTROL) < 0 && (wp == VK_ADD || wp == VK_SUBTRACT)) wp = wp == VK_ADD ? VK_OEM_PLUS : VK_OEM_MINUS;
    if (msg == WM_KEYDOWN && g_arrows_turned && (wp == VK_LEFT || wp == VK_RIGHT)) wp = wp == VK_LEFT ? VK_RIGHT : VK_LEFT;
    if (msg == WM_IME_STARTCOMPOSITION || msg == WM_IME_COMPOSITION) {
        LRESULT r = DefSubclassProc(w, msg, wp, lp);
        place_typing(w);
        return r;
    }
    if (msg == WM_NCDESTROY) { (void)RevokeDragDrop(w); (void)RemoveWindowSubclass(w, drop_proc, id); }
    return DefSubclassProc(w, msg, wp, lp);
}

uint32_t pv_shell_accept_drops(uint64_t window) {
    HWND w = owner_of(window);
    if (w == NULL) return ERROR_INVALID_WINDOW_HANDLE;
    if (GetWindowThreadProcessId(w, NULL) != GetCurrentThreadId()) return ERROR_INVALID_THREAD_ID;
    if (!SetWindowSubclass(w, drop_proc, 1u, 0u)) return ERROR_GEN_FAILURE;
    static IDropTargetVtbl calls = { target_query, target_hold, target_hold, target_enter, target_over, target_leave, target_drop };
    static Target target = { .face = { &calls } };
    target.w = w;
    // Without this the window still takes files, but can't say so before they're let go.
    if (FAILED(OleInitialize(NULL)) || FAILED(RegisterDragDrop(w, &target.face))) DragAcceptFiles(w, TRUE);
    return 0u;
}

// Drags files out of the window, until the button is let go.
uint32_t pv_shell_drag_out(uint64_t window, const uint16_t *paths, size_t paths_n) {
    NEED(text_ok(paths, paths_n));
    HWND w = owner_of(window);
    if (w == NULL) return ERROR_INVALID_WINDOW_HANDLE;
    UINT n = 0u;
    size_t count = 0u;
    for (size_t at = 0u; at < paths_n; at += wcslen(W(paths) + at) + 1u) count++;
    PIDLIST_ABSOLUTE *ids = calloc(count, sizeof *ids);
    if (ids == NULL) return ERROR_NOT_ENOUGH_MEMORY;
    HRESULT hr = OleInitialize(NULL);
    if (FAILED(hr)) { free(ids); return from_hr(hr); }
    for (size_t at = 0u; at < paths_n && SUCCEEDED(hr); at += wcslen(W(paths) + at) + 1u) {
        hr = SHParseDisplayName(W(paths) + at, NULL, &ids[n], 0u, NULL);
        if (SUCCEEDED(hr)) n++;
    }
    IShellItemArray *items = NULL;
    IDataObject *data = NULL;
    if (SUCCEEDED(hr)) hr = SHCreateShellItemArrayFromIDLists(n, (PCIDLIST_ABSOLUTE_ARRAY)ids, &items);
    if (SUCCEEDED(hr)) hr = IShellItemArray_BindToHandler(items, NULL, &BHID_DataObject, &IID_IDataObject, (void **)&data);
    if (SUCCEEDED(hr)) {
        DWORD effect = 0u;
        ReleaseCapture();
        // Copy and link only: a move by the other program would take files without an undo.
        g_dragging_out = true;
        (void)SHDoDragDrop(w, data, NULL, DROPEFFECT_COPY | DROPEFFECT_LINK, &effect);
        g_dragging_out = false;
    }
    if (data != NULL) IDataObject_Release(data);
    if (items != NULL) IShellItemArray_Release(items);
    while (n > 0u) ILFree(ids[--n]);
    free(ids);
    OleUninitialize();
    return from_hr(hr);
}

// ---- pictures Windows can read ----

static thread_local uint8_t *g_picture;
static thread_local size_t g_picture_n;

static uint32_t picture_read(const uint16_t *path, size_t path_n, bool pixels, uint32_t wide, uint32_t *w, uint32_t *h) {
    NEED(text_ok(path, path_n) && w != NULL && h != NULL);
    free(g_picture);
    g_picture = NULL;
    g_picture_n = 0u;
    bool leave;
    if (!com_enter(&leave)) return ERROR_GEN_FAILURE;
    IWICImagingFactory *wic = NULL;
    IWICBitmapDecoder *dec = NULL;
    IWICBitmapFrameDecode *best = NULL;
    IWICFormatConverter *conv = NULL;
    IWICBitmapScaler *scaler = NULL;
    HRESULT hr = CoCreateInstance(&CLSID_WICImagingFactory, NULL, CLSCTX_INPROC_SERVER, &IID_IWICImagingFactory, (void **)&wic);
    if (SUCCEEDED(hr)) hr = IWICImagingFactory_CreateDecoderFromFilename(wic, W(path), NULL, GENERIC_READ, WICDecodeMetadataCacheOnDemand, &dec);
    UINT frames = 0u, bw = 0u, bh = 0u;
    if (SUCCEEDED(hr)) hr = IWICBitmapDecoder_GetFrameCount(dec, &frames);
    // An icon holds several sizes, and the largest is the one to see.
    for (UINT i = 0u; SUCCEEDED(hr) && i < frames && i < 64u; i++) {
        IWICBitmapFrameDecode *f = NULL;
        UINT fw = 0u, fh = 0u;
        if (FAILED(IWICBitmapDecoder_GetFrame(dec, i, &f))) continue;
        if (SUCCEEDED(IWICBitmapFrameDecode_GetSize(f, &fw, &fh)) && fw > bw) {
            if (best != NULL) IWICBitmapFrameDecode_Release(best);
            best = f;
            bw = fw;
            bh = fh;
        } else IWICBitmapFrameDecode_Release(f);
    }
    if (SUCCEEDED(hr) && (best == NULL || bw == 0u || bh == 0u)) hr = E_FAIL;
    if (SUCCEEDED(hr) && pixels) {
        IWICBitmapSource *from = (IWICBitmapSource *)best;
        GUID format = {0};
        bool shrink = wide != 0u && wide < bw;
        // A JPEG can be decoded small, but only when it's scaled before anything else is done to it.
        bool first = shrink && SUCCEEDED(IWICBitmapFrameDecode_GetPixelFormat(best, &format)) && IsEqualGUID(&format, &GUID_WICPixelFormat24bppBGR);
        if (shrink) {
            uint64_t tall = ((uint64_t)bh * wide + bw / 2u) / bw;
            bw = wide;
            bh = tall == 0u ? 1u : (UINT)tall;
            hr = IWICImagingFactory_CreateBitmapScaler(wic, &scaler);
        }
        if ((uint64_t)bw * bh > 134217728u) hr = E_FAIL;
        if (SUCCEEDED(hr)) hr = IWICImagingFactory_CreateFormatConverter(wic, &conv);
        if (SUCCEEDED(hr) && first) {
            hr = IWICBitmapScaler_Initialize(scaler, from, bw, bh, WICBitmapInterpolationModeFant);
            from = (IWICBitmapSource *)scaler;
        }
        if (SUCCEEDED(hr)) hr = IWICFormatConverter_Initialize(conv, from, &GUID_WICPixelFormat32bppRGBA, WICBitmapDitherTypeNone, NULL, 0.0, WICBitmapPaletteTypeCustom);
        from = (IWICBitmapSource *)conv;
        if (SUCCEEDED(hr) && shrink && !first) {
            hr = IWICBitmapScaler_Initialize(scaler, from, bw, bh, WICBitmapInterpolationModeFant);
            from = (IWICBitmapSource *)scaler;
        }
        if (SUCCEEDED(hr)) {
            g_picture_n = (size_t)bw * bh * 4u;
            g_picture = malloc(g_picture_n);
            hr = g_picture == NULL ? E_OUTOFMEMORY : IWICBitmapSource_CopyPixels(from, NULL, bw * 4u, (UINT)g_picture_n, g_picture);
        }
    }
    if (scaler != NULL) IWICBitmapScaler_Release(scaler);
    if (conv != NULL) IWICFormatConverter_Release(conv);
    if (best != NULL) IWICBitmapFrameDecode_Release(best);
    if (dec != NULL) IWICBitmapDecoder_Release(dec);
    if (wic != NULL) IWICImagingFactory_Release(wic);
    if (leave) CoUninitialize();
    *w = bw;
    *h = bh;
    return from_hr(hr);
}

uint32_t pv_shell_picture_size(const uint16_t *path, size_t path_n, uint32_t *w, uint32_t *h) { return picture_read(path, path_n, false, 0u, w, h); }

uint32_t pv_shell_picture_open(const uint16_t *path, size_t path_n, uint32_t wide, uint32_t *w, uint32_t *h) { return picture_read(path, path_n, true, wide, w, h); }

uint32_t pv_shell_picture_take(uint8_t *out, size_t n) {
    NEED(g_picture != NULL && n == g_picture_n);
    memcpy(out, g_picture, n);
    free(g_picture);
    g_picture = NULL;
    g_picture_n = 0u;
    return 0u;
}

// ---- where the window is ----

uint32_t pv_shell_place_get(int32_t *out, size_t n) {
    NEED(n == 5u);
    HWND w = ui_window();
    WINDOWPLACEMENT p = { .length = sizeof p };
    if (w == NULL || !GetWindowPlacement(w, &p)) return ERROR_INVALID_WINDOW_HANDLE;
    RECT r = p.rcNormalPosition;
    out[0] = r.left;
    out[1] = r.top;
    out[2] = r.right - r.left;
    out[3] = r.bottom - r.top;
    out[4] = p.showCmd == SW_SHOWMAXIMIZED ? 1 : 0;
    return 0u;
}

uint32_t pv_shell_place_set(const int32_t *in, size_t n) {
    NEED(n == 5u && in[2] > 200 && in[3] > 150);
    HWND w = ui_window();
    if (w == NULL) return ERROR_INVALID_WINDOW_HANDLE;
    WINDOWPLACEMENT p = { .length = sizeof p, .showCmd = in[4] != 0 ? SW_SHOWMAXIMIZED : SW_SHOWNORMAL };
    p.rcNormalPosition = (RECT){ in[0], in[1], in[0] + in[2], in[1] + in[3] };
    // A screen that's gone would leave the window where nobody can reach it.
    if (MonitorFromRect(&p.rcNormalPosition, MONITOR_DEFAULTTONULL) == NULL) return ERROR_NOT_FOUND;
    return SetWindowPlacement(w, &p) ? 0u : GetLastError();
}

// ---- a quicker first window ----

// Kept for good: Windows hands the same device to whoever asks for this graphics card next.
static DWORD WINAPI warm_graphics(void *unused) {
    (void)unused;
    static ID3D12Device *device;
    IDXGIFactory6 *factory = NULL;
    IDXGIAdapter1 *adapter = NULL;
    if (FAILED(CreateDXGIFactory2(0u, &IID_IDXGIFactory6, (void **)&factory))) return 0u;
    if (SUCCEEDED(IDXGIFactory6_EnumAdapterByGpuPreference(factory, 0u, DXGI_GPU_PREFERENCE_MINIMUM_POWER, &IID_IDXGIAdapter1, (void **)&adapter))) {
        (void)D3D12CreateDevice((IUnknown *)adapter, D3D_FEATURE_LEVEL_11_0, &IID_ID3D12Device, (void **)&device);
        IDXGIAdapter1_Release(adapter);
    }
    IDXGIFactory6_Release(factory);
    return 0u;
}

void pv_shell_warm_up(void) {
    HANDLE t = CreateThread(NULL, 0u, warm_graphics, NULL, 0u, NULL);
    if (t != NULL) CloseHandle(t);
}

// Windows starts a program in the folder of the file it opens, and can't delete or rename that folder until the
// program ends. What this one starts would be in there too. The user's own folder is one nobody deletes.
void pv_shell_leave_folder(void) {
    wchar_t to[MAX_PATH];
    DWORD n = GetEnvironmentVariableW(L"USERPROFILE", to, MAX_PATH);
    if (n > 0u && n < MAX_PATH && SetCurrentDirectoryW(to)) return;
    n = GetSystemDirectoryW(to, MAX_PATH);
    if (n > 0u && n < MAX_PATH) (void)SetCurrentDirectoryW(to);
}

// Whether a screen reader is on, looked up once a second. Most say so to Windows, and Narrator only in
// the registry. UiaClientsAreListening says yes for other programs too.
uint32_t pv_shell_reader(void) {
    static ULONGLONG asked;
    static uint32_t on;
    ULONGLONG now = GetTickCount64();
    if (asked != 0u && now - asked < 1000u) return on;
    asked = now;
    BOOL said = FALSE;
    DWORD narrator = 0u, size = sizeof(narrator);
    (void)SystemParametersInfoW(SPI_GETSCREENREADER, 0u, &said, 0u);
    if (RegGetValueW(HKEY_CURRENT_USER, L"Software\\Microsoft\\Narrator\\NoRoam", L"RunningState", RRF_RT_REG_DWORD, NULL, &narrator, &size) != ERROR_SUCCESS) narrator = 0u;
    on = said || narrator != 0u ? 1u : 0u;
    return on;
}

// ---- after a crash ----

#define CRASH_PATH 1024u
#define CRASH_FRAMES 32u
#define CRASH_LOG_MAX (200 * 1024)
#define CRASH_SOON 60000u

static wchar_t g_crash_log[CRASH_PATH], g_crash_exe[CRASH_PATH], g_crash_name[64], g_crash_open[CRASH_PATH];
static thread_local wchar_t g_crash_on[CRASH_PATH];
static const wchar_t *g_crash_blamed;
static HANDLE g_crash_go, g_crash_done, g_crash_said;
static void *g_crash_frames[CRASH_FRAMES];
static uint32_t g_crash_frames_n, g_crash_before;
static ULONGLONG g_crash_since;
static volatile LONG g_crashed, g_closing;

static void crash_path(wchar_t *into, const uint16_t *path, size_t n) {
    // A path that doesn't fit is left out, since part of one is another file's.
    if (n >= CRASH_PATH) n = 0u;
    if (n > 0u) memcpy(into, path, n * sizeof(wchar_t));
    into[n] = 0;
}

static void crash_write(void) {
    static wchar_t text[CRASH_PATH * 2u + 2048u], older[CRASH_PATH + 8u];
    static char out[sizeof text / sizeof(wchar_t) * 3u], said[8192];
    wcscpy_s(older, ARRAYSIZE(older), g_crash_log);
    PathRemoveFileSpecW(older);
    (void)CreateDirectoryW(older, NULL);
    WIN32_FILE_ATTRIBUTE_DATA had;
    if (GetFileAttributesExW(g_crash_log, GetFileExInfoStandard, &had) && had.nFileSizeLow > CRASH_LOG_MAX) {
        // Full, it starts again, and the one before stays beside it.
        wcscpy_s(older, ARRAYSIZE(older), g_crash_log);
        PathRemoveExtensionW(older);
        wcscat_s(older, ARRAYSIZE(older), L" (older).log");
        (void)MoveFileExW(g_crash_log, older, MOVEFILE_REPLACE_EXISTING);
    }
    HANDLE f = CreateFileW(g_crash_log, FILE_APPEND_DATA, FILE_SHARE_READ, NULL, OPEN_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (f == INVALID_HANDLE_VALUE) return;
    SYSTEMTIME t;
    GetLocalTime(&t);
    const wchar_t *on = g_crash_blamed[0] != 0 ? g_crash_blamed : L"no file";
    int n = swprintf_s(text, ARRAYSIZE(text), L"%04u-%02u-%02u %02u:%02u:%02u %ls stopped on %ls\r\n", t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond, g_crash_name, on);
    DWORD wrote, got = 0u, ready = 0u;
    int bytes = n > 0 ? WideCharToMultiByte(CP_UTF8, 0u, text, n, out, sizeof out, NULL, NULL) : 0;
    (void)WriteFile(f, out, (DWORD)bytes, &wrote, NULL);
    while (PeekNamedPipe(g_crash_said, NULL, 0u, NULL, &ready, NULL) && ready > 0u && ReadFile(g_crash_said, said, sizeof said, &got, NULL)) (void)WriteFile(f, said, got, &wrote, NULL);
    // Where in the program it was. The program is somewhere else in memory each time it runs.
    uintptr_t base = (uintptr_t)GetModuleHandleW(NULL);
    n = 0;
    for (uint32_t i = 0u; i < g_crash_frames_n && n >= 0; i++) {
        int more = sprintf_s(out + n, sizeof out - (size_t)n, "%s+0x%llx", i == 0u ? "at " : " ", (unsigned long long)((uintptr_t)g_crash_frames[i] - base));
        if (more < 0) break;
        n += more;
    }
    memcpy(out + n, "\r\n\r\n", 4u);
    (void)WriteFile(f, out, (DWORD)n + 4u, &wrote, NULL);
    CloseHandle(f);
}

static void crash_restart(void) {
    static wchar_t line[CRASH_PATH * 3u + 64u];
    uint32_t times = GetTickCount64() - g_crash_since < CRASH_SOON ? g_crash_before + 1u : 1u;
    if (swprintf_s(line, ARRAYSIZE(line), L"\"%ls\" --after %lu %u \"%ls\" \"%ls\"", g_crash_exe, GetCurrentProcessId(), times, g_crash_open, g_crash_blamed) < 0) return;
    STARTUPINFOW start = { .cb = sizeof start };
    PROCESS_INFORMATION again = { 0 };
    if (!CreateProcessW(g_crash_exe, line, NULL, NULL, FALSE, 0u, NULL, NULL, &start, &again)) return;
    (void)AllowSetForegroundWindow(again.dwProcessId);
}

// Has a thread of its own, since the one that crashed may be out of stack, or hold a lock this needs.
static DWORD WINAPI crash_thread(void *unused) {
    (void)unused;
    WaitForSingleObject(g_crash_go, INFINITE);
    crash_write();
    if (g_closing == 0) crash_restart();
    SetEvent(g_crash_done);
    return 0u;
}

static void crashed(void) {
    if (g_crash_go == NULL) return;
    if (InterlockedExchange(&g_crashed, 1) == 0) {
        g_crash_frames_n = RtlCaptureStackBackTrace(1u, CRASH_FRAMES, g_crash_frames, NULL);
        // Some threads only help with the open file.
        g_crash_blamed = g_crash_on[0] != 0 ? g_crash_on : g_crash_open;
        SetEvent(g_crash_go);
    }
    if (WaitForSingleObject(g_crash_done, 1500u) == WAIT_OBJECT_0) return;
    // It stopped while asking for memory, and starting a program takes some. Only this thread can let go.
    (void)HeapUnlock(GetProcessHeap());
    WaitForSingleObject(g_crash_done, 4000u);
}

// Blood calls these last thing before it ends a program that stopped: at a check of its own that
// failed, and at anything else.
void blood_restore_abnormal_exit(void) { crashed(); }
void blood_restore_abnormal_exit_async(void) { crashed(); }

static void aborted(int unused) {
    (void)unused;
    crashed();
    TerminateProcess(GetCurrentProcess(), 101u);
}

uint32_t pv_shell_guard(const uint16_t *log, size_t log_n, const uint16_t *name, size_t name_n, uint32_t before) {
    NEED(text_ok(log, log_n) && log_n < CRASH_PATH && text_ok(name, name_n) && name_n < ARRAYSIZE(g_crash_name) && g_crash_go == NULL);
    crash_path(g_crash_log, log, log_n);
    memcpy(g_crash_name, name, name_n * sizeof(wchar_t));
    DWORD n = GetModuleFileNameW(NULL, g_crash_exe, CRASH_PATH);
    if (n == 0u || n >= CRASH_PATH) return last_error();
    g_crash_before = before;
    g_crash_since = GetTickCount64();
    // Blood says what went wrong where a console would show it. Full, this takes no more, and nobody waits.
    HANDLE say = NULL;
    DWORD mode = PIPE_READMODE_BYTE | PIPE_NOWAIT;
    if (!CreatePipe(&g_crash_said, &say, NULL, 65536u)) return last_error();
    if (!SetNamedPipeHandleState(say, &mode, NULL, NULL) || !SetStdHandle(STD_ERROR_HANDLE, say)) return last_error();
    g_crash_done = CreateEventW(NULL, TRUE, FALSE, NULL);
    HANDLE go = CreateEventW(NULL, TRUE, FALSE, NULL);
    if (g_crash_done == NULL || go == NULL) return last_error();
    g_crash_go = go;
    HANDLE t = CreateThread(NULL, 0u, crash_thread, NULL, 0u, NULL);
    if (t == NULL) { g_crash_go = NULL; return last_error(); }
    CloseHandle(t);
    (void)signal(SIGABRT, aborted);
    return 0u;
}

void pv_shell_guard_open(const uint16_t *path, size_t path_n) { crash_path(g_crash_open, path, path_n); }
void pv_shell_guard_on(const uint16_t *path, size_t path_n) { crash_path(g_crash_on, path, path_n); }

void pv_shell_wait_end(uint32_t pid) {
    HANDLE p = OpenProcess(SYNCHRONIZE, FALSE, pid);
    if (p == NULL) return;
    WaitForSingleObject(p, 5000u);
    CloseHandle(p);
}

uint32_t pv_shell_ask_again(const uint16_t *text, size_t text_n) {
    NEED(text_ok(text, text_n));
    return MessageBoxW(NULL, W(text), L"Paperview", MB_RETRYCANCEL | MB_ICONWARNING | MB_SETFOREGROUND) == IDRETRY ? 1u : 0u;
}

// Takes the window away at once, whatever there still is to finish.
void pv_shell_hide(void) {
    g_closing = 1;
    HWND w = ui_window();
    if (w != NULL) (void)ShowWindow(w, SW_HIDE);
}

// ---- one running copy ----

#define MESSAGE_KIND 0x50565348u

static HANDLE g_single_ready;
static HANDLE g_single_mutex;
static wchar_t g_single_class[96];
static bool g_single_ok;

static void raise_window(void) {
    HWND w = ui_window();
    if (w == NULL || !IsWindowVisible(w)) return;
    if (IsIconic(w)) ShowWindowAsync(w, SW_RESTORE);
    (void)SetForegroundWindow(w);
    POINT at;
    if (GetCursorPos(&at) && ScreenToClient(w, &at)) (void)PostMessageW(w, WM_MOUSEMOVE, 0u, MAKELPARAM(at.x, at.y));
}

static LRESULT CALLBACK single_proc(HWND w, UINT msg, WPARAM wp, LPARAM lp) {
    if (msg != WM_COPYDATA) return DefWindowProcW(w, msg, wp, lp);
    const COPYDATASTRUCT *d = (const COPYDATASTRUCT *)lp;
    if (d == NULL || d->dwData != MESSAGE_KIND || d->cbData > QUEUE_MAX || d->cbData % sizeof(wchar_t) != 0u) return FALSE;
    size_t n = d->cbData / sizeof(wchar_t);
    const wchar_t *s = d->lpData;
    if (n > 0u && (s == NULL || s[n - 1u] != 0)) return FALSE;
    AcquireSRWLockExclusive(&g_lock);
    for (size_t at = 0u; at < n; at += wcslen(s + at) + 1u) (void)text_add(&g_messages, s + at, wcslen(s + at), QUEUE_MAX);
    ReleaseSRWLockExclusive(&g_lock);
    raise_window();
    return TRUE;
}

static DWORD WINAPI single_thread(void *unused) {
    (void)unused;
    WNDCLASSEXW cls = { .cbSize = sizeof cls, .lpfnWndProc = single_proc, .hInstance = GetModuleHandleW(NULL), .lpszClassName = g_single_class };
    bool ok = RegisterClassExW(&cls) != 0
        && CreateWindowExW(0u, g_single_class, L"", 0u, 0, 0, 0, 0, HWND_MESSAGE, NULL, cls.hInstance, NULL) != NULL;
    g_single_ok = ok;
    SetEvent(g_single_ready);
    MSG msg;
    while (ok && GetMessageW(&msg, NULL, 0u, 0u) > 0) DispatchMessageW(&msg);
    return 0u;
}

static uint32_t single_listen(void) {
    g_single_ready = CreateEventW(NULL, TRUE, FALSE, NULL);
    HANDLE t = g_single_ready ? CreateThread(NULL, 0u, single_thread, NULL, 0u, NULL) : NULL;
    if (t == NULL) return last_error();
    CloseHandle(t);
    WaitForSingleObject(g_single_ready, INFINITE);
    return g_single_ok ? 0u : ERROR_GEN_FAILURE;
}

uint32_t pv_shell_single(const uint16_t *name, size_t name_n, const uint16_t *args, size_t args_n, uint32_t *first) {
    NEED(text_ok(name, name_n) && name_n <= 65u && first && (args_n == 0u || text_ok(args, args_n)) && args_n <= QUEUE_MAX / sizeof(wchar_t));
    *first = 0u;
    if (g_single_mutex) return ERROR_ALREADY_INITIALIZED;
    wchar_t lock[96];
    swprintf_s(lock, 96u, L"Local\\%ls.lock", W(name));
    swprintf_s(g_single_class, 96u, L"%ls.messages", W(name));
    // The other copy may still be starting, or closing; either is settled within moments.
    for (int i = 0; i < 100; i++) {
        SetLastError(0u);
        HANDLE m = CreateMutexW(NULL, FALSE, lock);
        if (m == NULL) return last_error();
        if (GetLastError() != ERROR_ALREADY_EXISTS) {
            uint32_t rc = single_listen();
            if (rc != 0u) { CloseHandle(m); return rc; }
            g_single_mutex = m;
            *first = 1u;
            return 0u;
        }
        CloseHandle(m);
        HWND w = FindWindowExW(HWND_MESSAGE, NULL, g_single_class, NULL);
        if (w != NULL) {
            DWORD pid = 0u;
            (void)GetWindowThreadProcessId(w, &pid);
            (void)AllowSetForegroundWindow(pid);
            COPYDATASTRUCT d = { MESSAGE_KIND, (DWORD)(args_n * sizeof(wchar_t)), (void *)args };
            DWORD_PTR took = 0u;
            if (SendMessageTimeoutW(w, WM_COPYDATA, 0u, (LPARAM)&d, SMTO_ABORTIFHUNG, 5000u, &took)) return took ? 0u : ERROR_INVALID_DATA;
        }
        Sleep(50u);
    }
    return ERROR_TIMEOUT;
}

// ---- icon ----

uint32_t pv_shell_icon_px(uint64_t window, uint32_t big) {
    HWND w = owner_of(window);
    return (uint32_t)GetSystemMetricsForDpi(big ? SM_CXICON : SM_CXSMICON, w ? GetDpiForWindow(w) : 96u);
}

uint32_t pv_shell_set_icon(uint64_t window, uint32_t big, uint32_t px, const uint8_t *image, size_t n) {
    static HICON last[2];
    HWND w = owner_of(window);
    NEED(image && n > 0u && n <= UINT32_MAX && px > 0u && px <= 256u && big <= 1u);
    if (w == NULL) return ERROR_INVALID_WINDOW_HANDLE;
    HICON icon = CreateIconFromResourceEx((PBYTE)image, (DWORD)n, TRUE, 0x00030000u, (int)px, (int)px, LR_DEFAULTCOLOR);
    if (icon == NULL) return last_error();
    (void)SendMessageW(w, WM_SETICON, big ? ICON_BIG : ICON_SMALL, (LPARAM)icon);
    if (last[big]) DestroyIcon(last[big]);
    last[big] = icon;
    return 0u;
}

static volatile LONG g_fetch;
typedef struct { wchar_t *url, *path; } Fetch;

static DWORD WINAPI fetch(void *arg) {
    Fetch *f = arg;
    bool com = SUCCEEDED(CoInitializeEx(NULL, COINIT_APARTMENTTHREADED));
    HRESULT hr = URLDownloadToFileW(NULL, f->url, f->path, 0u, NULL);
    if (com) CoUninitialize();
    free(f->url);
    free(f->path);
    free(f);
    (void)InterlockedExchange(&g_fetch, hr == S_OK ? 2 : 3);
    return 0u;
}

static wchar_t *copy_of(const uint16_t *text, size_t n) {
    wchar_t *out = calloc(n + 1u, sizeof(wchar_t));
    if (out != NULL) memcpy(out, text, n * sizeof(wchar_t));
    return out;
}

uint32_t pv_shell_fetch(const uint16_t *url, size_t url_n, const uint16_t *path, size_t path_n) {
    if (g_fetch == 1) return ERROR_BUSY;
    Fetch *f = calloc(1u, sizeof(Fetch));
    if (f == NULL) return ERROR_NOT_ENOUGH_MEMORY;
    f->url = copy_of(url, url_n);
    f->path = copy_of(path, path_n);
    (void)InterlockedExchange(&g_fetch, 1);
    HANDLE t = f->url != NULL && f->path != NULL ? CreateThread(NULL, 0u, fetch, f, 0u, NULL) : NULL;
    if (t == NULL) {
        free(f->url);
        free(f->path);
        free(f);
        (void)InterlockedExchange(&g_fetch, 3);
        return ERROR_NOT_ENOUGH_MEMORY;
    }
    CloseHandle(t);
    return 0u;
}

uint32_t pv_shell_fetched(void) { return (uint32_t)g_fetch; }
