// The player for Linux, on GStreamer: a library of its own that media_load.c finds. Its functions are
// those of media_abi.h with "lib_" before the name.
#define pv_media_open lib_pv_media_open
#define pv_media_close lib_pv_media_close
#define pv_media_command lib_pv_media_command
#define pv_media_state lib_pv_media_state
#define pv_media_tick lib_pv_media_tick
#define pv_media_draw lib_pv_media_draw
#include "../media_abi.h"

#include <gst/app/gstappsink.h>
#include <gst/gst.h>
#include <gst/video/video.h>
#include <math.h>
#include <stdbool.h>
#include <string.h>

enum { MOST = 16 };
#define E_HANDLE ((int32_t)0x80070006)
#define E_MANY ((int32_t)0x80070004)

typedef struct {
    GstElement *play;
    GstAppSink *sink;
    GMutex lock;            // over `sample` and `fresh`, which GStreamer's threads fill
    GstSample *sample;
    bool fresh;
    bool playing, ended, ready, busy;   // busy: it's still getting to where it was last sent
    double rate, want;      // `want` is a place still to be gone to, or -1
    bool again;             // the rate or the place changed while it was busy
    uint32_t error;
    uint32_t w, h, drawn_w, drawn_h;
    double shape;
    GstVideoConverter *turn;
    GstVideoInfo turn_from;
    uint32_t turn_w, turn_h;
} Player;

static Player *all[MOST];

static Player *of(uint64_t h) { return h >= 1 && h <= MOST ? all[h - 1] : NULL; }

static GstFlowReturn keep(Player *p, GstSample *s) {
    if (s == NULL) return GST_FLOW_EOS;
    g_mutex_lock(&p->lock);
    if (p->sample != NULL) gst_sample_unref(p->sample);
    p->sample = s;
    p->fresh = true;
    g_mutex_unlock(&p->lock);
    return GST_FLOW_OK;
}
static GstFlowReturn on_first(GstAppSink *s, gpointer p) { return keep(p, gst_app_sink_pull_preroll(s)); }
static GstFlowReturn on_next(GstAppSink *s, gpointer p) { return keep(p, gst_app_sink_pull_sample(s)); }

static double where(const Player *p) {
    gint64 at = 0;
    if (p->want >= 0.0) return p->want;
    return gst_element_query_position(p->play, GST_FORMAT_TIME, &at) ? (double)at / 1e9 : 0.0;
}

static void go(Player *p) {
    double at = where(p);
    p->want = at;
    if (p->busy || !p->ready) { p->again = true; return; }
    p->again = false;
    p->ended = false;
    p->busy = gst_element_seek(p->play, p->rate, GST_FORMAT_TIME, GST_SEEK_FLAG_FLUSH | GST_SEEK_FLAG_ACCURATE, GST_SEEK_TYPE_SET, (gint64)(at * 1e9), GST_SEEK_TYPE_NONE, 0);
    if (!p->busy) p->want = -1.0;
}

// Windows' numbers for the same troubles.
static uint32_t trouble(const GError *e) {
    if (e->domain == GST_RESOURCE_ERROR) switch (e->code) {
        case GST_RESOURCE_ERROR_NOT_FOUND: return 0x80070002u;
        case GST_RESOURCE_ERROR_OPEN_READ: case GST_RESOURCE_ERROR_READ: case GST_RESOURCE_ERROR_NOT_AUTHORIZED: return 0x80070005u;
        case GST_RESOURCE_ERROR_BUSY: return 0xC00D4E85u;
        default: return 0x80004005u;
    }
    if (e->domain == GST_STREAM_ERROR) switch (e->code) {
        case GST_STREAM_ERROR_CODEC_NOT_FOUND: return 0xC00D36B4u;
        case GST_STREAM_ERROR_TYPE_NOT_FOUND: case GST_STREAM_ERROR_WRONG_TYPE: return 0xC00D36C4u;
        case GST_STREAM_ERROR_DEMUX: case GST_STREAM_ERROR_FORMAT: return 0xC00D36CBu;
        default: return 0x80004005u;
    }
    return e->domain == GST_CORE_ERROR && e->code == GST_CORE_ERROR_MISSING_PLUGIN ? 0xC00D36B4u : 0x80004005u;
}

static void listen(Player *p) {
    GstBus *bus = gst_element_get_bus(p->play);
    GstMessage *m;
    while ((m = gst_bus_pop(bus)) != NULL) {
        switch (GST_MESSAGE_TYPE(m)) {
            case GST_MESSAGE_ASYNC_DONE:
                p->ready = true;
                p->busy = false;
                if (p->again) go(p); else p->want = -1.0;
                break;
            case GST_MESSAGE_EOS: p->ended = true; break;
            case GST_MESSAGE_ERROR: {
                GError *e = NULL;
                gst_message_parse_error(m, &e, NULL);
                if (p->error == 0u) p->error = trouble(e);
                g_clear_error(&e);
                break;
            }
            default: break;
        }
        gst_message_unref(m);
    }
    gst_object_unref(bus);
}

static void drop(Player *p) {
    if (p->play != NULL) { gst_element_set_state(p->play, GST_STATE_NULL); gst_object_unref(p->play); }
    if (p->sample != NULL) gst_sample_unref(p->sample);
    if (p->turn != NULL) gst_video_converter_free(p->turn);
    g_mutex_clear(&p->lock);
    g_free(p);
}

int32_t pv_media_open(const uint8_t *path, uint64_t path_len, uint64_t *handle) {
    *handle = 0;
    if (!gst_init_check(NULL, NULL, NULL)) return PV_MEDIA_UNSUPPORTED;
    int at = 0;
    while (at < MOST && all[at] != NULL) at++;
    if (at == MOST) return E_MANY;
    g_autofree char *file = g_strndup((const char *)path, path_len);
    g_autofree char *uri = gst_filename_to_uri(file, NULL);
    GstElement *play = gst_element_factory_make("playbin", NULL), *sink = gst_element_factory_make("appsink", NULL);
    if (uri == NULL || play == NULL || sink == NULL) {
        if (play != NULL) gst_object_unref(gst_object_ref_sink(play));
        if (sink != NULL) gst_object_unref(gst_object_ref_sink(sink));
        return PV_MEDIA_UNSUPPORTED;
    }
    Player *p = g_new0(Player, 1);
    g_mutex_init(&p->lock);
    p->play = gst_object_ref_sink(play);
    p->sink = GST_APP_SINK(sink);
    p->rate = 1.0;
    p->want = -1.0;
    g_autoptr(GstCaps) caps = gst_caps_new_empty_simple("video/x-raw");
    g_object_set(sink, "caps", caps, "max-buffers", 1u, "drop", TRUE, NULL);
    GstAppSinkCallbacks calls = { .new_preroll = on_first, .new_sample = on_next };
    gst_app_sink_set_callbacks(p->sink, &calls, p, NULL);
    // 1 video, 2 sound, 16 its own volume, 512 no stripes from old recordings.
    g_object_set(play, "uri", uri, "video-sink", sink, "flags", 1 | 2 | 16 | 512, NULL);
    // Phones record sideways and say so. Without the second one, faster is also higher.
    GstElement *upright = gst_element_factory_make("videoflip", NULL), *tempo = gst_element_factory_make("scaletempo", NULL);
    if (upright != NULL) { gst_util_set_object_arg(G_OBJECT(upright), "video-direction", "auto"); g_object_set(play, "video-filter", upright, NULL); }
    if (tempo != NULL) g_object_set(play, "audio-filter", tempo, NULL);
    p->busy = true;
    gst_element_set_state(play, GST_STATE_PAUSED);
    all[at] = p;
    *handle = (uint64_t)at + 1u;
    return 0;
}

int32_t pv_media_close(uint64_t handle) {
    Player *p = of(handle);
    if (p == NULL) return E_HANDLE;
    all[handle - 1] = NULL;
    drop(p);
    return 0;
}

int32_t pv_media_command(uint64_t handle, uint32_t command, double value) {
    Player *p = of(handle);
    if (p == NULL) return E_HANDLE;
    listen(p);
    switch (command) {
        case PV_PLAY:
        case PV_PAUSE:
            p->playing = command == PV_PLAY;
            gst_element_set_state(p->play, p->playing ? GST_STATE_PLAYING : GST_STATE_PAUSED);
            break;
        case PV_SEEK: p->want = value > 0.0 ? value : 0.0; p->ended = false; go(p); break;
        case PV_RATE: if (fabs(p->rate - value) > 0.001) { p->rate = value; go(p); } break;
        case PV_VOLUME: g_object_set(p->play, "volume", value, NULL); break;
        case PV_MUTED: g_object_set(p->play, "mute", value != 0.0, NULL); break;
        default: return (int32_t)0x80070057;
    }
    return 0;
}

int32_t pv_media_state(uint64_t handle, double *out, uint64_t count) {
    Player *p = of(handle);
    if (p == NULL) return E_HANDLE;
    if (count < PV_STATE_COUNT) return (int32_t)0x80070057;
    listen(p);
    memset(out, 0, sizeof(double) * PV_STATE_COUNT);
    gint64 length = 0;
    gint pictures = 0;
    if (p->ready && gst_element_query_duration(p->play, GST_FORMAT_TIME, &length)) out[PV_DURATION] = (double)length / 1e9;
    g_object_get(p->play, "n-video", &pictures, NULL);
    g_mutex_lock(&p->lock);
    if (p->sample != NULL) {
        GstVideoInfo v;
        if (gst_video_info_from_caps(&v, gst_sample_get_caps(p->sample))) {
            p->w = (uint32_t)v.width; p->h = (uint32_t)v.height;
            p->shape = (double)v.width * v.par_n / ((double)v.height * v.par_d);
        }
    }
    g_mutex_unlock(&p->lock);
    out[PV_READY_STATE] = p->ready ? 1.0 : 0.0;
    out[PV_POSITION] = p->ended ? out[PV_DURATION] : where(p);
    out[PV_PAUSED] = p->playing ? 0.0 : 1.0;
    out[PV_ENDED] = p->ended ? 1.0 : 0.0;
    out[PV_HAS_VIDEO] = pictures > 0 && (p->w > 0u || !p->ready) ? 1.0 : 0.0;
    out[PV_NATIVE_WIDTH] = p->w; out[PV_NATIVE_HEIGHT] = p->h;
    out[PV_ASPECT_X] = p->w > 0u ? p->shape * 10000.0 : 0.0; out[PV_ASPECT_Y] = p->w > 0u ? 10000.0 : 0.0;
    out[PV_BUFFERED] = out[PV_DURATION];
    out[PV_ERROR] = p->error != 0u ? 1.0 : 0.0; out[PV_ERROR_DETAIL] = p->error;
    out[PV_FRAME_WIDTH] = p->drawn_w; out[PV_FRAME_HEIGHT] = p->drawn_h;
    return 0;
}

int32_t pv_media_tick(uint64_t handle) {
    Player *p = of(handle);
    if (p == NULL) return E_HANDLE;
    g_mutex_lock(&p->lock);
    bool fresh = p->fresh;
    g_mutex_unlock(&p->lock);
    return fresh ? 0 : 1;
}

int32_t pv_media_draw(uint64_t handle, uint32_t width, uint32_t height, uint8_t *out, uint64_t out_len) {
    Player *p = of(handle);
    if (p == NULL) return E_HANDLE;
    if (width == 0u || height == 0u || out_len < (uint64_t)width * height * 4u) return (int32_t)0x80070057;
    g_mutex_lock(&p->lock);
    GstSample *s = p->sample != NULL ? gst_sample_ref(p->sample) : NULL;
    p->fresh = false;
    g_mutex_unlock(&p->lock);
    if (s == NULL) return 1;
    int32_t did = (int32_t)0x80004005;
    GstVideoInfo from, to;
    GstVideoFrame in, made;
    if (gst_video_info_from_caps(&from, gst_sample_get_caps(s)) && gst_video_info_set_format(&to, GST_VIDEO_FORMAT_BGRA, width, height)) {
        // The converter wants these the same on both sides.
        to.fps_n = from.fps_n; to.fps_d = from.fps_d; to.interlace_mode = from.interlace_mode;
        if (p->turn == NULL || p->turn_w != width || p->turn_h != height || !gst_video_info_is_equal(&p->turn_from, &from)) {
            if (p->turn != NULL) gst_video_converter_free(p->turn);
            p->turn = gst_video_converter_new(&from, &to, gst_structure_new("how", GST_VIDEO_CONVERTER_OPT_THREADS, G_TYPE_UINT, 4u, GST_VIDEO_CONVERTER_OPT_RESAMPLER_METHOD, GST_TYPE_VIDEO_RESAMPLER_METHOD, GST_VIDEO_RESAMPLER_METHOD_LINEAR, NULL));
            p->turn_from = from; p->turn_w = width; p->turn_h = height;
        }
        GstBuffer *b = gst_buffer_new_wrapped_full(0, out, out_len, 0, (gsize)width * height * 4u, NULL, NULL);
        if (p->turn != NULL && gst_video_frame_map(&in, &from, gst_sample_get_buffer(s), GST_MAP_READ)) {
            if (gst_video_frame_map(&made, &to, b, GST_MAP_WRITE)) {
                gst_video_converter_frame(p->turn, &in, &made);
                gst_video_frame_unmap(&made);
                p->drawn_w = width; p->drawn_h = height;
                did = 0;
            }
            gst_video_frame_unmap(&in);
        }
        gst_buffer_unref(b);
    }
    gst_sample_unref(s);
    return did;
}
