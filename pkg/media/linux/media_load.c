// The player for Linux is a library beside the program, so Paperview runs without GStreamer too.
#define _GNU_SOURCE
#include "../media_abi.h"

#include <dlfcn.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

static void *found(const char *name) {
    static void *lib;
    static int looked;
    if (!looked) {
        looked = 1;
        char path[4200];
        ssize_t n = readlink("/proc/self/exe", path, 4000);
        char *cut = n > 0 ? memrchr(path, '/', (size_t)n) : NULL;
        if (cut != NULL) {
            strcpy(cut, "/lib/libpaperview-media.so");
            lib = dlopen(path, RTLD_NOW | RTLD_LOCAL);
            if (lib == NULL) fprintf(stderr, "%s\n", dlerror());
        }
    }
    return lib != NULL ? dlsym(lib, name) : NULL;
}

#define PASS(name, ...) do { \
        static __typeof__(&name) to; \
        if (to == NULL) to = (__typeof__(&name))found("lib_" #name); \
        return to != NULL ? to(__VA_ARGS__) : PV_MEDIA_UNSUPPORTED; \
    } while (0)

int32_t pv_media_open(const uint8_t *path, uint64_t path_len, uint64_t *handle) { *handle = 0; PASS(pv_media_open, path, path_len, handle); }
int32_t pv_media_close(uint64_t handle) { PASS(pv_media_close, handle); }
int32_t pv_media_command(uint64_t handle, uint32_t command, double value) { PASS(pv_media_command, handle, command, value); }
int32_t pv_media_state(uint64_t handle, double *out, uint64_t count) { PASS(pv_media_state, handle, out, count); }
int32_t pv_media_tick(uint64_t handle) { PASS(pv_media_tick, handle); }
int32_t pv_media_draw(uint64_t handle, uint32_t width, uint32_t height, uint8_t *out, uint64_t out_len) { PASS(pv_media_draw, handle, width, height, out, out_len); }
