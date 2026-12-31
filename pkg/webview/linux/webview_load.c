// Pages for Linux come from a library beside the program, so Paperview runs without WebKitGTK too.
#define _GNU_SOURCE
#include "../webview_abi.h"

#include <dlfcn.h>
#include <poll.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

static void *lib;

static void *found(const char *name) {
    static int looked;
    if (!looked) {
        looked = 1;
        char path[4200];
        ssize_t n = readlink("/proc/self/exe", path, 4000);
        char *cut = n > 0 ? memrchr(path, '/', (size_t)n) : NULL;
        if (cut != NULL) {
            strcpy(cut, "/lib/libpaperview-webview.so");
            lib = dlopen(path, RTLD_NOW | RTLD_LOCAL);
            if (lib == NULL) fprintf(stderr, "%s\n", dlerror());
        }
    }
    return lib != NULL ? dlsym(lib, name) : NULL;
}

// The window, from winshell.
extern __attribute__((weak)) uint32_t pv_lx_window(void);

static void meet_window(void) {
    static void (*to)(uint32_t);
    if (to == NULL) to = (void (*)(uint32_t))found("lib_pv_web_parent");
    if (to != NULL && pv_lx_window) to(pv_lx_window());
}

// The toolkit waits here for the window's events, so the pages' are dealt with too.
int pv_lx_wait(struct pollfd *fds, unsigned long n, int timeout) {
    static int (*to)(struct pollfd *, unsigned long, int);
    if (lib != NULL && to == NULL) to = (int (*)(struct pollfd *, unsigned long, int))found("lib_pv_web_wait");
    return to != NULL ? to(fds, n, timeout) : poll(fds, (nfds_t)n, timeout);
}

#define TO(name) static __typeof__(&name) to; if (to == NULL) to = (__typeof__(&name))found("lib_" #name)
#define PASS(name, ...) do { TO(name); return to != NULL ? to(__VA_ARGS__) : PV_WEB_UNSUPPORTED; } while (0)

uint32_t pv_web_available(void) { TO(pv_web_available); return to != NULL ? to() : PV_WEB_UNSUPPORTED; }
uint32_t pv_web_open(uint64_t window, const uint16_t *file, size_t file_n, const uint16_t *url, size_t url_n, pv_web_rule rule, uint64_t *handle) { *handle = 0; PASS(pv_web_open, window, file, file_n, url, url_n, rule, handle); }
uint32_t pv_web_start(uint64_t handle, uint32_t allowed, const uint16_t *args, size_t args_n, const uint16_t *script, size_t script_n) { meet_window(); PASS(pv_web_start, handle, allowed, args, args_n, script, script_n); }
uint32_t pv_web_close(uint64_t handle) { PASS(pv_web_close, handle); }
void pv_web_end(void) { if (lib == NULL) return; TO(pv_web_end); if (to != NULL) to(); }
void pv_web_begin(uint64_t handle) { TO(pv_web_begin); if (to != NULL) to(handle); }
uint32_t pv_web_place(uint64_t handle, int32_t x, int32_t y, uint32_t w, uint32_t h, uint32_t visible) { meet_window(); PASS(pv_web_place, handle, x, y, w, h, visible); }
uint32_t pv_web_holes(uint64_t handle, const int32_t *at, size_t n) { PASS(pv_web_holes, handle, at, n); }
uint32_t pv_web_do(uint64_t handle, uint32_t what, double value) { PASS(pv_web_do, handle, what, value); }
uint32_t pv_web_draft(uint64_t handle, const uint8_t *text, size_t n) { PASS(pv_web_draft, handle, text, n); }
uint32_t pv_web_find(uint64_t handle, const uint16_t *text, size_t text_n, uint32_t forward) { PASS(pv_web_find, handle, text, text_n, forward); }
uint32_t pv_web_run(uint64_t handle, const uint16_t *script, size_t script_n, uint32_t keep) { PASS(pv_web_run, handle, script, script_n, keep); }
uint32_t pv_web_answer(uint64_t handle, uint32_t accept, const uint16_t *text, size_t text_n) { PASS(pv_web_answer, handle, accept, text, text_n); }
uint32_t pv_web_pdf(uint64_t handle, const uint16_t *path, size_t path_n) { PASS(pv_web_pdf, handle, path, path_n); }
uint32_t pv_web_state(uint64_t handle, double *out, size_t out_n) { PASS(pv_web_state, handle, out, out_n); }
uint64_t pv_web_text_len(uint64_t handle, uint32_t which) { TO(pv_web_text_len); return to != NULL ? to(handle, which) : 0u; }
uint64_t pv_web_text(uint64_t handle, uint32_t which, uint16_t *out, size_t out_n) { TO(pv_web_text); return to != NULL ? to(handle, which, out, out_n) : 0u; }
