#include "media_abi.h"

int32_t pv_media_open(const uint8_t *path, uint64_t path_len, uint64_t *handle) {
    (void)path; (void)path_len;
    *handle = 0;
    return PV_MEDIA_UNSUPPORTED;
}

int32_t pv_media_close(uint64_t handle) {
    (void)handle;
    return PV_MEDIA_UNSUPPORTED;
}

int32_t pv_media_command(uint64_t handle, uint32_t command, double value) {
    (void)handle; (void)command; (void)value;
    return PV_MEDIA_UNSUPPORTED;
}

int32_t pv_media_state(uint64_t handle, double *out, uint64_t count) {
    (void)handle; (void)out; (void)count;
    return PV_MEDIA_UNSUPPORTED;
}

int32_t pv_media_tick(uint64_t handle) {
    (void)handle;
    return PV_MEDIA_UNSUPPORTED;
}

int32_t pv_media_draw(uint64_t handle, uint32_t width, uint32_t height, uint8_t *out, uint64_t out_len) {
    (void)handle; (void)width; (void)height; (void)out; (void)out_len;
    return PV_MEDIA_UNSUPPORTED;
}
