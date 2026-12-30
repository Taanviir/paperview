// speed.exe EXE ARGS...: starts a program on a desktop nobody sees. Says when its window came, when what it shows stopped changing,
// and what it uses then. One line: window shown memory(MB private working set) commit cpu(ms so far) idle(ms of 3 s) processes
#include <windows.h>
#include <psapi.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { DWORD cb, PageFaultCount; SIZE_T a[8], PrivateUsage, PrivateWorkingSetSize; ULONG64 SharedCommitUsage; } COUNTERS2;
#define SMALL 4
static HANDLE job; static HWND found; static LARGE_INTEGER f0, freq;
static double now(void) { LARGE_INTEGER t; QueryPerformanceCounter(&t); return (double)(t.QuadPart - f0.QuadPart) * 1000.0 / (double)freq.QuadPart; }
static int pids(DWORD *out, int cap) { static char b[8 + 8 * 256]; JOBOBJECT_BASIC_PROCESS_ID_LIST *l = (void *)b; if (!QueryInformationJobObject(job, JobObjectBasicProcessIdList, l, sizeof b, NULL)) return 0; int n = 0; for (DWORD i = 0; i < l->NumberOfProcessIdsInList && n < cap; i++) out[n++] = (DWORD)l->ProcessIdList[i]; return n; }
static BOOL CALLBACK each(HWND w, LPARAM p) { (void)p; RECT r; DWORD id = 0, all[256]; if (!IsWindowVisible(w) || !GetWindowRect(w, &r) || r.right - r.left < 400 || r.bottom - r.top < 300) return TRUE; GetWindowThreadProcessId(w, &id); int n = pids(all, 256); for (int i = 0; i < n; i++) if (all[i] == id) { found = w; return FALSE; } return TRUE; }
static double cpu(void) { JOBOBJECT_BASIC_ACCOUNTING_INFORMATION a = { 0 }; QueryInformationJobObject(job, JobObjectBasicAccountingInformation, &a, sizeof a, NULL); return (double)(a.TotalUserTime.QuadPart + a.TotalKernelTime.QuadPart) / 10000.0; }
static unsigned char *px; static HDC mem; static int W, H;
static void grab(unsigned char *out) { PrintWindow(found, mem, 2); for (int y = 0, k = 0; y < H / SMALL; y++) for (int x = 0; x < W / SMALL; x++) { unsigned char *q = px + ((size_t)(y * SMALL) * W + (size_t)x * SMALL) * 4; out[k++] = (unsigned char)((q[0] + q[1] * 2 + q[2]) / 4); } }
static int differs(const unsigned char *a, const unsigned char *b, int n) { int d = 0; for (int i = 0; i < n; i++) if (abs(a[i] - b[i]) > 12) d++; return d; }
static void save(const wchar_t *to) { BITMAPINFOHEADER h = { sizeof h, W, -H, 1, 32, BI_RGB, 0, 0, 0, 0, 0 }; BITMAPFILEHEADER fh = { 0x4d42, 54u + (DWORD)(W * H * 4), 0, 0, 54 }; FILE *f = _wfopen(to, L"wb"); if (f) { fwrite(&fh, 14, 1, f); fwrite(&h, 40, 1, f); fwrite(px, 4, (size_t)W * H, f); fclose(f); } }
int wmain(int n, wchar_t **a) {
  if (n < 3) return 2; SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2); QueryPerformanceFrequency(&freq);
  HDESK d = CreateDesktopW(L"pv-speed", NULL, NULL, 0, GENERIC_ALL, NULL); if (!d || !SetThreadDesktop(d)) return 3;
  static wchar_t cmd[8192]; swprintf_s(cmd, 8192, L"\"%s\"", a[2]); for (int i = 3; i < n; i++) { wcscat_s(cmd, 8192, L" \""); wcscat_s(cmd, 8192, a[i]); wcscat_s(cmd, 8192, L"\""); }
  wchar_t name[] = L"winsta0\\pv-speed"; STARTUPINFOW si = { .cb = sizeof si, .lpDesktop = name }; PROCESS_INFORMATION pi;
  job = CreateJobObjectW(NULL, NULL); JOBOBJECT_EXTENDED_LIMIT_INFORMATION li = { .BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE }; SetInformationJobObject(job, JobObjectExtendedLimitInformation, &li, sizeof li);
  if (!CreateProcessW(NULL, cmd, NULL, NULL, FALSE, CREATE_SUSPENDED, NULL, NULL, &si, &pi)) { printf("didn't start %lu\n", GetLastError()); return 4; }
  AssignProcessToJobObject(job, pi.hProcess); QueryPerformanceCounter(&f0); ResumeThread(pi.hThread);
  while (!found && now() < 20000) { EnumDesktopWindows(d, each, 0); if (!found) Sleep(5); } if (!found) { puts("no window"); return 5; }
  double came = now(); RECT r; GetWindowRect(found, &r); W = r.right - r.left; H = r.bottom - r.top;
  HDC s = GetDC(NULL); mem = CreateCompatibleDC(s); BITMAPINFO bi = { .bmiHeader = { sizeof(BITMAPINFOHEADER), W, -H, 1, 32, BI_RGB } }; HBITMAP b = CreateDIBSection(s, &bi, DIB_RGB_COLORS, (void **)&px, NULL, 0); SelectObject(mem, b);
  int size = (W / SMALL) * (H / SMALL), count = 0; enum { MOST = 1500 }; static unsigned char *shots[MOST]; static double when[MOST]; double last = now();
  while (count < MOST && now() < 60000) {
    unsigned char *q = malloc(size); double at = now(); grab(q); when[count] = now(); shots[count] = q;
    if (count == 0 || differs(q, shots[count - 1], size) > size / 2000) last = when[count];
    count++; if (when[count - 1] - last > 3500) break; double took = now() - at; if (took < 15) Sleep((DWORD)(15 - took)); }
  int k = count - 1; while (k > 0 && differs(shots[k - 1], shots[count - 1], size) <= size / 200) k--;
  double used = cpu(); Sleep(1500); double c0 = cpu(); Sleep(3000); double idle = cpu() - c0;
  DWORD all[256]; int m = pids(all, 256); double priv = 0, commit = 0; for (int i = 0; i < m; i++) { HANDLE h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ, FALSE, all[i]); if (!h) h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, all[i]); if (!h) continue; COUNTERS2 c = { .cb = sizeof c }; if (K32GetProcessMemoryInfo(h, (PROCESS_MEMORY_COUNTERS *)&c, sizeof c)) { priv += (double)c.PrivateWorkingSetSize; commit += (double)c.PrivateUsage; } CloseHandle(h); }
  unsigned char *b4 = malloc(size), *af = malloc(size); grab(b4); double s0 = cpu(); POINT at = { r.left + W * 6 / 10, r.top + H / 2 };
  for (int i = 0; i < 120; i++) { PostMessageW(found, WM_MOUSEWHEEL, MAKEWPARAM(0, (WORD)-120), MAKELPARAM(at.x, at.y)); Sleep(16); }
  Sleep(700); double roll = cpu() - s0; grab(af); int moved = differs(b4, af, size) * 1000 / size;
  if (a[1][0] != L'-') { unsigned char *q = malloc(size); grab(q); save(a[1]); }
  printf("window %.0f shown %.0f memory %.0f commit %.0f cpu %.0f idle %.0f processes %d scroll %.0f moved %d frames %d size %dx%d\n", came, when[k], priv / 1048576, commit / 1048576, used, idle, m, roll, moved, count, W, H);
  TerminateJobObject(job, 0); return 0; }
