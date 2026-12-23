/* The C side of `media.Player.Live`. Handles are 0 when absent. Every call returns an HRESULT:
 * negative failed, S_OK (0) worked, S_FALSE (1) had nothing to do. */
#ifndef PV_MEDIA_ABI_H
#define PV_MEDIA_ABI_H

#include <stdint.h>

#define PV_MEDIA_UNSUPPORTED ((int32_t)0x80004001) /* E_NOTIMPL */

enum { PV_PLAY, PV_PAUSE, PV_SEEK, PV_RATE, PV_VOLUME, PV_MUTED };

enum {
    PV_READY_STATE,
    PV_DURATION,
    PV_POSITION,
    PV_PAUSED,
    PV_ENDED,
    PV_HAS_VIDEO,
    PV_NATIVE_WIDTH,
    PV_NATIVE_HEIGHT,
    PV_ASPECT_X,
    PV_ASPECT_Y,
    PV_BUFFERED,
    PV_ERROR,
    PV_ERROR_DETAIL,
    PV_FRAME_WIDTH,
    PV_FRAME_HEIGHT,
    PV_STATE_COUNT
};

int32_t pv_media_open(const uint8_t *path, uint64_t path_len, uint64_t *handle);
int32_t pv_media_close(uint64_t handle);
int32_t pv_media_command(uint64_t handle, uint32_t command, double value);
int32_t pv_media_state(uint64_t handle, double *out, uint64_t count);
/* S_OK when a frame newer than the last one drawn is waiting. */
int32_t pv_media_tick(uint64_t handle);
/* Draws the current frame scaled to width x height as packed BGRA. */
int32_t pv_media_draw(uint64_t handle, uint32_t width, uint32_t height, uint8_t *out, uint64_t out_len);

#endif
