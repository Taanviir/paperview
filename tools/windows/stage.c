// stage.exe: a desktop nobody sees, for as long as it runs. Reads commands, one a line: run COMMAND LINE | list | shot FILE EXE | close EXE | click X,Y EXE | key VK EXE | end
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
static const wchar_t *want; static HWND found; static int area;
static void exe_of(HWND h, wchar_t *o) { DWORD p, n = MAX_PATH; GetWindowThreadProcessId(h, &p); wchar_t f[MAX_PATH] = L"?"; HANDLE q = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, p); if (q) { QueryFullProcessImageNameW(q, 0, f, &n); CloseHandle(q); } wchar_t *b = wcsrchr(f, L'\\'); wcscpy(o, b ? b + 1 : f); }
static BOOL CALLBACK say(HWND h, LPARAM l) { (void)l; if (!IsWindowVisible(h)) return TRUE; wchar_t e[MAX_PATH], t[200] = L"", c[100]; exe_of(h, e); GetWindowTextW(h, t, 200); GetClassNameW(h, c, 100); RECT r; GetWindowRect(h, &r); char o[1500]; WideCharToMultiByte(CP_UTF8, 0, t, -1, o, 1500, 0, 0); printf("  %ls | %ls | %s | %ldx%ld\n", e, c, o, r.right - r.left, r.bottom - r.top); return TRUE; }
static BOOL CALLBACK pick(HWND h, LPARAM l) { (void)l; if (!IsWindowVisible(h)) return TRUE; wchar_t e[MAX_PATH]; exe_of(h, e); RECT r; GetWindowRect(h, &r); int a = (r.right - r.left) * (r.bottom - r.top); if (!_wcsicmp(e, want) && a > area) { found = h; area = a; } return TRUE; }
static void shot(const wchar_t *to) { RECT r; GetWindowRect(found, &r); int w = r.right - r.left, h = r.bottom - r.top; HDC s = GetDC(NULL), d = CreateCompatibleDC(s); BITMAPINFO bi = { .bmiHeader = { sizeof(BITMAPINFOHEADER), w, h, 1, 32, BI_RGB } }; void *px; HBITMAP b = CreateDIBSection(d, &bi, DIB_RGB_COLORS, &px, NULL, 0); SelectObject(d, b); PrintWindow(found, d, 2); GdiFlush();
  BITMAPFILEHEADER fh = { 0x4d42, 54u + (DWORD)(w * h * 4), 0, 0, 54 }; FILE *f = _wfopen(to, L"wb"); if (f) { fwrite(&fh, 14, 1, f); fwrite(&bi.bmiHeader, 40, 1, f); fwrite(px, 4, (size_t)(w * h), f); fclose(f); } }
int wmain(void) {
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  HDESK d = CreateDesktopW(L"pv-stage", NULL, NULL, 0, GENERIC_ALL, NULL); if (!d || !SetThreadDesktop(d)) return 3;
  static char in[8000]; static wchar_t line[8000];
  while (fgets(in, 8000, stdin)) { in[strcspn(in, "\r\n")] = 0; MultiByteToWideChar(CP_UTF8, 0, in, -1, line, 8000); wchar_t *a = wcschr(line, L' '); if (a) *a++ = 0;
    if (!wcscmp(line, L"end")) break;
    if (!wcscmp(line, L"run")) { wchar_t n[] = L"winsta0\\pv-stage"; STARTUPINFOW si = { .cb = sizeof si, .lpDesktop = n }; PROCESS_INFORMATION p; if (CreateProcessW(NULL, a, NULL, NULL, FALSE, 0, NULL, NULL, &si, &p)) { printf("pid %lu\n", p.dwProcessId); CloseHandle(p.hThread); CloseHandle(p.hProcess); } else printf("failed %lu\n", GetLastError()); }
    else if (!wcscmp(line, L"list")) EnumDesktopWindows(d, say, 0);
    else { wchar_t *b = wcschr(a, L'|'); *b++ = 0; want = b; found = NULL; area = 0; EnumDesktopWindows(d, pick, 0); if (!found) printf("no window\n");
      else if (!wcscmp(line, L"shot")) { shot(a); printf("shot\n"); } else if (!wcscmp(line, L"close")) { PostMessageW(found, WM_CLOSE, 0, 0); printf("closing\n"); }
      else if (!wcscmp(line, L"click")) { int x = _wtoi(a), y = _wtoi(wcschr(a, L',') + 1); LPARAM at = MAKELPARAM(x, y); PostMessageW(found, WM_MOUSEMOVE, 0, at); PostMessageW(found, WM_LBUTTONDOWN, 1, at); PostMessageW(found, WM_LBUTTONUP, 0, at); printf("clicked\n"); } }
    printf(".\n"); fflush(stdout); }
  return 0; }
