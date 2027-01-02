// drive.exe PROGRAM FILE STEP...: runs a program on a desktop nobody sees and uses it.
// tools/try-windows.sh builds and starts it, and says what the steps are.
#define COBJMACROS
#define INITGUID
#include <windows.h>
#include <uiautomation.h>
#include <stdio.h>
#include <stdlib.h>
static HWND found; static DWORD pid;
static BOOL CALLBACK each(HWND h, LPARAM l) { (void)l; wchar_t c[64]; DWORD p; GetWindowThreadProcessId(h, &p); GetClassNameW(h, c, 64); if (p == pid && !wcscmp(c, L"BloodUiWindowClass")) found = h; return TRUE; }
static void shot(const wchar_t *to) {
  RECT r; GetWindowRect(found, &r); int w = r.right - r.left, h = r.bottom - r.top; HDC s = GetDC(NULL), d = CreateCompatibleDC(s);
  BITMAPINFO bi = { .bmiHeader = { sizeof(BITMAPINFOHEADER), w, h, 1, 32, BI_RGB } }; void *px; HBITMAP b = CreateDIBSection(d, &bi, DIB_RGB_COLORS, &px, NULL, 0); SelectObject(d, b);
  BOOL ok = PrintWindow(found, d, 2); GdiFlush();
  BITMAPFILEHEADER fh = { 0x4d42, 54u + (DWORD)(w * h * 4), 0, 0, 54 }; FILE *f = _wfopen(to, L"wb"); if (f) { fwrite(&fh, 14, 1, f); fwrite(&bi.bmiHeader, 40, 1, f); fwrite(px, 4, (size_t)(w * h), f); fclose(f); } printf("shot %d %dx%d\n", ok, w, h); }
// Where Windows would send the mouse: the page, or the window's own frame.
static WPARAM hit(int x, int y, LPARAM *at) { POINT p = { x, y }; ClientToScreen(found, &p); *at = MAKELPARAM(p.x, p.y); DWORD_PTR r = HTCLIENT; SendMessageTimeoutW(found, WM_NCHITTEST, 0, *at, SMTO_ABORTIFHUNG, 1000, &r); return (WPARAM)r; }
// What a screen reader is told: each control's kind and name.
static void names(void) {
  static IUIAutomation *u; if (!u) { CoInitializeEx(NULL, COINIT_MULTITHREADED); if (FAILED(CoCreateInstance(&CLSID_CUIAutomation, NULL, CLSCTX_INPROC_SERVER, &IID_IUIAutomation, (void **)&u))) { puts("no uia"); return; } }
  IUIAutomationElement *e = NULL; IUIAutomationCondition *c = NULL; IUIAutomationElementArray *all = NULL; int n = 0;
  HRESULT hr = IUIAutomation_ElementFromHandle(u, found, &e); if (FAILED(hr) || !e) { printf("no element %lx\n", hr); return; }
  IUIAutomation_CreateTrueCondition(u, &c); IUIAutomationElement_FindAll(e, TreeScope_Descendants, c, &all); if (all) IUIAutomationElementArray_get_Length(all, &n); printf("names %d\n", n);
  for (int i = 0; i < n; i++) { IUIAutomationElement *x = NULL; BSTR b = NULL; CONTROLTYPEID k = 0; BOOL sel = FALSE; IUIAutomationElementArray_GetElement(all, i, &x); if (!x) continue; IUIAutomationElement_get_CurrentName(x, &b); IUIAutomationElement_get_CurrentControlType(x, &k); (void)sel;
    if (k != 50026 || (b && *b)) { char o[700]; int m = WideCharToMultiByte(CP_UTF8, 0, b ? b : L"", -1, o, 690, NULL, NULL); if (!m) lstrcpyA(o, "(long)"); printf("  %s %s\n", k == 50000 ? "button" : k == 50004 ? "field" : k == 50020 ? "text" : k == 50008 ? "list" : k == 50007 ? "item" : k == 50002 ? "check" : k == 50026 ? "group" : "other", o); } SysFreeString(b); IUIAutomationElement_Release(x); } }
static BOOL CALLBACK say(HWND w, LPARAM p) { (void)p; if (IsWindowVisible(w)) { char t[600], c[100]; wchar_t u[200] = { 0 }; GetWindowTextW(w, u, 200); WideCharToMultiByte(CP_UTF8, 0, u, -1, t, 600, NULL, NULL); GetClassNameA(w, c, 100); RECT r; GetWindowRect(w, &r); if (r.right > r.left) printf("  window \"%s\" %s %ldx%ld\n", t, c, r.right - r.left, r.bottom - r.top); } return TRUE; }
static LARGE_INTEGER hz; static double ms_now(void) { LARGE_INTEGER t; QueryPerformanceCounter(&t); return (double)t.QuadPart * 1000.0 / (double)hz.QuadPart; }
static void chord(WPARAM k) { DWORD me = GetCurrentThreadId(), it = GetWindowThreadProcessId(found, NULL); AttachThreadInput(me, it, TRUE); BYTE st[256] = { 0 }; st[VK_CONTROL] = st[VK_LCONTROL] = 0x80; SetKeyboardState(st); SendMessageTimeoutW(found, WM_KEYDOWN, k, 1, SMTO_ABORTIFHUNG, 3000, NULL); BYTE no[256] = { 0 }; SetKeyboardState(no); AttachThreadInput(me, it, FALSE); PostMessageW(found, WM_KEYUP, k, (LPARAM)0xC0000001); }
// For a while: when the window didn't answer for over 25 ms, and when what it shows changed.
static void watch(const char *what, double from, double most) {
  RECT r; GetWindowRect(found, &r); int w = r.right - r.left, h = r.bottom - r.top; HDC s = GetDC(NULL), d = CreateCompatibleDC(s); BITMAPINFO bi = { .bmiHeader = { sizeof(BITMAPINFOHEADER), w, -h, 1, 32, BI_RGB } }; void *px; HBITMAP b = CreateDIBSection(d, &bi, DIB_RGB_COLORS, &px, NULL, 0); SelectObject(d, b);
  unsigned long long was[2] = { 0 }; int first = 1; printf("%s:", what);
  while (ms_now() - from < most) { double t = ms_now(); DWORD_PTR x; SendMessageTimeoutW(found, WM_NULL, 0, 0, SMTO_BLOCK, 5000, &x); double u = ms_now(); if (u - t > 25) printf(" [froze %.0f at %.0f]", u - t, t - from);
    u = ms_now(); PrintWindow(found, d, 2); GdiFlush(); if (ms_now() - u > 60) printf(" [drew late, %.0f at %.0f]", ms_now() - u, u - from); unsigned long long z[2] = { 1469598103934665603ull, 1469598103934665603ull }; DWORD *q = px;
    // The count in the find bar, and the page under it. The rest has the caret, which never rests.
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { int k = y > 180 ? 1 : y > 125 && y < 160 && x > w - 280 && x < w - 175 ? 0 : -1; if (k >= 0) z[k] = (z[k] ^ q[(size_t)y * w + x]) * 1099511628211ull; }
    for (int k = 0; k < 2; k++) { if (z[k] != was[k] && !first) printf(" %s %.0f", k ? "page" : "count", ms_now() - from); was[k] = z[k]; } first = 0; Sleep(4); }
  puts(""); DeleteObject(b); DeleteDC(d); ReleaseDC(NULL, s); }
int wmain(int n, wchar_t **a) {
  if (n < 3) return 2; SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  HDESK d = CreateDesktopW(L"pv-hidden", NULL, NULL, 0, GENERIC_ALL, NULL); if (!d || !SetThreadDesktop(d)) return 3;
  static wchar_t cmd[4096]; swprintf_s(cmd, 4096, L"\"%s\" \"%s\"", a[1], a[2]); wchar_t name[] = L"winsta0\\pv-hidden"; STARTUPINFOW si = { .cb = sizeof si, .lpDesktop = name }; PROCESS_INFORMATION pi;
  HANDLE job = CreateJobObjectW(NULL, NULL); JOBOBJECT_EXTENDED_LIMIT_INFORMATION li = { .BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE }; SetInformationJobObject(job, JobObjectExtendedLimitInformation, &li, sizeof li);
  static wchar_t in[1024]; DWORD has = GetEnvironmentVariableW(L"PV_IN", in, 1024); if (!CreateProcessW(NULL, cmd, NULL, NULL, FALSE, CREATE_SUSPENDED, NULL, has ? in : NULL, &si, &pi)) return 4; AssignProcessToJobObject(job, pi.hProcess); pid = pi.dwProcessId; ResumeThread(pi.hThread);
  for (int i = 0; i < 80 && !found; i++) { Sleep(50); EnumDesktopWindows(d, each, 0); } if (!found) { puts("no window"); return 5; } Sleep(1200);
  for (int i = 3; i < n; i++) { int x = 0, y = 0, x2 = 0, y2 = 0; wchar_t *s = a[i], *v = wcschr(s, L':'); if (v) v++;
    if (!wcsncmp(s, L"wait", 4)) Sleep((DWORD)_wtoi(v));
    else if (!wcsncmp(s, L"click", 5) || !wcsncmp(s, L"double", 6)) { swscanf_s(v, L"%d,%d", &x, &y); LPARAM q; WPARAM h = hit(x, y, &q); if (h != HTCLIENT) { printf("frame %d\n", (int)h); if (h != HTCAPTION && h != HTTOP) { PostMessageW(found, WM_NCLBUTTONDOWN, h, q); PostMessageW(found, WM_NCLBUTTONUP, h, q); } else if (s[0] == L'd') PostMessageW(found, WM_NCLBUTTONDBLCLK, h, q); Sleep(500); continue; } LPARAM p = MAKELPARAM(x, y); PostMessageW(found, WM_MOUSEMOVE, 0, p); PostMessageW(found, WM_LBUTTONDOWN, MK_LBUTTON, p); PostMessageW(found, WM_LBUTTONUP, 0, p); if (s[0] == L'd') { PostMessageW(found, WM_LBUTTONDOWN, MK_LBUTTON, p); PostMessageW(found, WM_LBUTTONUP, 0, p); } Sleep(250); }
    else if (!wcsncmp(s, L"tap", 3)) { swscanf_s(v, L"%d,%d", &x, &y); LPARAM p = MAKELPARAM(x, y); PostMessageW(found, WM_MOUSEMOVE, 0, p); PostMessageW(found, WM_LBUTTONDOWN, MK_LBUTTON, p); PostMessageW(found, WM_LBUTTONUP, 0, p); }
    else if (!wcsncmp(s, L"right", 5)) { swscanf_s(v, L"%d,%d", &x, &y); LPARAM p = MAKELPARAM(x, y); PostMessageW(found, WM_MOUSEMOVE, 0, p); PostMessageW(found, WM_RBUTTONDOWN, MK_RBUTTON, p); PostMessageW(found, WM_RBUTTONUP, 0, p); Sleep(300); }
    else if (!wcsncmp(s, L"middrag", 7)) { swscanf_s(v, L"%d,%d,%d,%d", &x, &y, &x2, &y2); PostMessageW(found, WM_MOUSEMOVE, 0, MAKELPARAM(x, y)); PostMessageW(found, WM_MBUTTONDOWN, MK_MBUTTON, MAKELPARAM(x, y)); for (int k = 1; k <= 60; k++) { Sleep(20); PostMessageW(found, WM_MOUSEMOVE, MK_MBUTTON, MAKELPARAM(x + (x2 - x) * min(k, 12) / 12, y + (y2 - y) * min(k, 12) / 12)); } PostMessageW(found, WM_MBUTTONUP, 0, MAKELPARAM(x2, y2)); Sleep(250); }
    else if (!wcsncmp(s, L"middle", 6)) { swscanf_s(v, L"%d,%d", &x, &y); LPARAM p = MAKELPARAM(x, y); PostMessageW(found, WM_MOUSEMOVE, 0, p); PostMessageW(found, WM_MBUTTONDOWN, MK_MBUTTON, p); PostMessageW(found, WM_MBUTTONUP, 0, p); Sleep(300); }
    else if (!wcsncmp(s, L"hover", 5)) { swscanf_s(v, L"%d,%d", &x, &y); LPARAM q; WPARAM h = hit(x, y, &q); if (h == HTCLIENT) PostMessageW(found, WM_MOUSEMOVE, 0, MAKELPARAM(x, y)); else { printf("frame %d\n", (int)h); PostMessageW(found, WM_NCMOUSEMOVE, h, q); } Sleep(300); }
    else if (!wcsncmp(s, L"hold", 4)) { swscanf_s(v, L"%d,%d", &x, &y); LPARAM q; WPARAM h = hit(x, y, &q); printf("frame %d\n", (int)h); PostMessageW(found, WM_NCLBUTTONDOWN, h, q); Sleep(300); }
    else if (!wcsncmp(s, L"hit", 3)) { swscanf_s(v, L"%d,%d", &x, &y); LPARAM q; printf("at %d,%d frame %d\n", x, y, (int)hit(x, y, &q)); }
    else if (!wcsncmp(s, L"size", 4)) { swscanf_s(v, L"%d,%d", &x, &y); SetWindowPos(found, NULL, 0, 0, x, y, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE); Sleep(500); }
    else if (!wcsncmp(s, L"draw", 4)) { int down = 0; for (wchar_t *c = v; c && *c; c = wcschr(c, L';') ? wcschr(c, L';') + 1 : NULL) { if (swscanf_s(c, L"%d,%d", &x, &y) != 2) break; PostMessageW(found, WM_MOUSEMOVE, down ? MK_LBUTTON : 0, MAKELPARAM(x, y)); if (!down) { PostMessageW(found, WM_LBUTTONDOWN, MK_LBUTTON, MAKELPARAM(x, y)); down = 1; } Sleep(7); } PostMessageW(found, WM_LBUTTONUP, 0, MAKELPARAM(x, y)); Sleep(250); }
    else if (!wcsncmp(s, L"drag", 4)) { swscanf_s(v, L"%d,%d,%d,%d", &x, &y, &x2, &y2); PostMessageW(found, WM_MOUSEMOVE, 0, MAKELPARAM(x, y)); PostMessageW(found, WM_LBUTTONDOWN, MK_LBUTTON, MAKELPARAM(x, y)); for (int k = 1; k <= 12; k++) { Sleep(20); PostMessageW(found, WM_MOUSEMOVE, MK_LBUTTON, MAKELPARAM(x + (x2 - x) * k / 12, y + (y2 - y) * k / 12)); } PostMessageW(found, WM_LBUTTONUP, 0, MAKELPARAM(x2, y2)); Sleep(250); }
    else if (!wcsncmp(s, L"type", 4)) { for (; *v; v++) { PostMessageW(found, WM_CHAR, *v, 1); Sleep(15); } Sleep(200); }
    else if (!wcsncmp(s, L"key", 3)) { WPARAM k = (WPARAM)_wtoi(v); PostMessageW(found, WM_KEYDOWN, k, 1); PostMessageW(found, WM_KEYUP, k, (LPARAM)0xC0000001); Sleep(150); }
    else if (!wcsncmp(s, L"move", 4)) { int x, y; swscanf_s(v, L"%d,%d", &x, &y); PostMessageW(found, WM_MOUSEMOVE, 0, MAKELPARAM(x, y)); PostMessageW(found, WM_MOUSEMOVE, 0, MAKELPARAM(x + 1, y)); }
    else if (!wcsncmp(s, L"pinch", 5) || !wcsncmp(s, L"wheels", 6)) { // pinch:X,Y,DELTA,COUNT: many small turns, 8 ms apart, and how long the window lags behind them
      int x, y, d, n; swscanf_s(v, L"%d,%d,%d,%d", &x, &y, &d, &n); DWORD me = GetCurrentThreadId(), it = GetWindowThreadProcessId(found, NULL); AttachThreadInput(me, it, TRUE); BYTE st[256] = { 0 }; int c = s[0] == L'p'; if (c) st[VK_CONTROL] = 0x80; SetKeyboardState(st);
      POINT q = { x, y }; ClientToScreen(found, &q); LARGE_INTEGER f, a, b, e; QueryPerformanceFrequency(&f); double worst = 0, sum = 0; QueryPerformanceCounter(&a);
      for (int k = 0; k < n; k++) { PostMessageW(found, WM_MOUSEWHEEL, MAKEWPARAM(c ? MK_CONTROL : 0, (WORD)(short)d), MAKELPARAM(q.x, q.y)); Sleep(8); LARGE_INTEGER g; QueryPerformanceCounter(&g); DWORD_PTR r; SendMessageTimeoutW(found, WM_NULL, 0, 0, SMTO_BLOCK, 3000, &r); QueryPerformanceCounter(&b); double ms = (double)(b.QuadPart - g.QuadPart) * 1000.0 / (double)f.QuadPart; sum += ms; if (ms > worst) worst = ms; }
      QueryPerformanceCounter(&e); printf("%ls: %d turns took %.0f ms, waited %.1f ms on average, %.0f at worst\n", s, n, (double)(e.QuadPart - a.QuadPart) * 1000.0 / (double)f.QuadPart, sum / n, worst); ZeroMemory(st, 256); SetKeyboardState(st); AttachThreadInput(me, it, FALSE); }
    else if (!wcsncmp(s, L"ctrl", 4) || !wcsncmp(s, L"shift", 5) || !wcsncmp(s, L"alt", 3) || !wcsncmp(s, L"both", 4)) { WPARAM k = (WPARAM)_wtoi(v); DWORD me = GetCurrentThreadId(), it = GetWindowThreadProcessId(found, NULL); AttachThreadInput(me, it, TRUE); BYTE st[256] = { 0 }; if (s[0] == L'c' || s[0] == L'b') st[VK_CONTROL] = st[VK_LCONTROL] = 0x80; if (s[0] == L's' || s[0] == L'b') st[VK_SHIFT] = st[VK_LSHIFT] = 0x80; if (s[0] == L'a') st[VK_MENU] = st[VK_LMENU] = 0x80; SetKeyboardState(st); UINT m = s[0] == L'a' ? WM_SYSKEYDOWN : WM_KEYDOWN; SendMessageTimeoutW(found, m, k, s[0] == L'a' ? 0x20000001 : 1, SMTO_ABORTIFHUNG, 1000, NULL); BYTE no[256] = { 0 }; SetKeyboardState(no); AttachThreadInput(me, it, FALSE); PostMessageW(found, WM_KEYUP, k, (LPARAM)0xC0000001); Sleep(250); }
    else if (!wcsncmp(s, L"wheel", 5)) { int w = 0; swscanf_s(v, L"%d,%d,%d", &x, &y, &w); PostMessageW(found, WM_MOUSEMOVE, 0, MAKELPARAM(x, y)); Sleep(60); POINT p = { x, y }; ClientToScreen(found, &p); PostMessageW(found, WM_MOUSEWHEEL, MAKEWPARAM(0, w), MAKELPARAM(p.x, p.y)); Sleep(200); }
    else if (!wcsncmp(s, L"lag", 3)) { // lag:TEXT: how long Ctrl+F and typing TEXT take to show
      QueryPerformanceFrequency(&hz); double t = ms_now(); chord('F'); printf("took the key %.0f, ", ms_now() - t); watch("ctrl+f", t, 1500); for (wchar_t *c = v; *c; c++) { t = ms_now(); PostMessageW(found, WM_CHAR, *c, 1); char o[8] = { (char)*c, 0 }; watch(o, t, c == v ? 2500 : 500); } }
    else if (!wcsncmp(s, L"shot", 4)) shot(v);
    else if (!wcscmp(s, L"names")) names();
    else if (!wcscmp(s, L"windows")) EnumDesktopWindows(d, say, 0);
    else if (!wcscmp(s, L"close")) PostMessageW(found, WM_CLOSE, 0, 0);
    if (WaitForSingleObject(pi.hProcess, 0) == WAIT_OBJECT_0) break; }
  DWORD code = 0; WaitForSingleObject(pi.hProcess, 3000); GetExitCodeProcess(pi.hProcess, &code); if (code == STILL_ACTIVE) puts("still running, stopped now"); else printf("ended, code %lu\n", code); return 0; }
