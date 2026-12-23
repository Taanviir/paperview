#include <windows.h>
#include <d3d11.h>
#include <d3d10.h>
#include <mfapi.h>
#include <mferror.h>
#include <mfmediaengine.h>
#include <limits.h>
#include <math.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>

#include "../media_abi.h"

#define SLOTS 32u
#define MAX_PATH_BYTES 32768u
#define MAX_SIDE 16384u

#define RELEASE(p) do { if (p) { IUnknown_Release((IUnknown *)(p)); (p) = NULL; } } while (0)

typedef struct {
    uint32_t gen;
    bool used;
    IMFMediaEngine *engine;
    IMFMediaEngineEx *ex;
    ID3D11Device *device;
    ID3D11DeviceContext *context;
    IMFDXGIDeviceManager *manager;
    ID3D11Texture2D *target;
    ID3D11Texture2D *staging;
    uint32_t width, height;
} player_t;

static SRWLOCK g_lock = SRWLOCK_INIT;
static player_t g_players[SLOTS];
static bool g_started;

/* The engine insists on a listener. State is polled, so this one does nothing. */
static HRESULT STDMETHODCALLTYPE notify_query(IMFMediaEngineNotify *self, REFIID iid, void **out) {
    if (IsEqualIID(iid, &IID_IUnknown) || IsEqualIID(iid, &IID_IMFMediaEngineNotify)) {
        *out = self;
        return S_OK;
    }
    *out = NULL;
    return E_NOINTERFACE;
}
static ULONG STDMETHODCALLTYPE notify_ref(IMFMediaEngineNotify *self) { (void)self; return 1; }
static HRESULT STDMETHODCALLTYPE notify_event(IMFMediaEngineNotify *self, DWORD event, DWORD_PTR a, DWORD b) {
    (void)self; (void)event; (void)a; (void)b;
    return S_OK;
}
static IMFMediaEngineNotifyVtbl g_notify_vtbl = { notify_query, notify_ref, notify_ref, notify_event };
static IMFMediaEngineNotify g_notify = { &g_notify_vtbl };

static player_t *find(uint64_t handle) {
    uint32_t slot = (uint32_t)handle;
    player_t *p = slot < SLOTS ? &g_players[slot] : NULL;
    return p && p->used && p->gen == (uint32_t)(handle >> 32) ? p : NULL;
}

static void destroy(player_t *p) {
    if (p->engine) IMFMediaEngine_Shutdown(p->engine);
    RELEASE(p->staging);
    RELEASE(p->target);
    RELEASE(p->ex);
    RELEASE(p->engine);
    RELEASE(p->manager);
    RELEASE(p->context);
    RELEASE(p->device);
    p->used = false;
    p->width = p->height = 0;
}

/* Gives threads without an apartment the shared MTA and leaves the caller's own apartment alone. */
static HRESULT start(void) {
    if (g_started) return S_OK;
    CO_MTA_USAGE_COOKIE cookie;
    HRESULT hr = CoIncrementMTAUsage(&cookie);
    if (SUCCEEDED(hr)) hr = MFStartup(MF_VERSION, MFSTARTUP_FULL);
    g_started = SUCCEEDED(hr);
    return hr;
}

static HRESULT make_device(player_t *p) {
    UINT flags = D3D11_CREATE_DEVICE_BGRA_SUPPORT | D3D11_CREATE_DEVICE_VIDEO_SUPPORT;
    HRESULT hr = D3D11CreateDevice(NULL, D3D_DRIVER_TYPE_HARDWARE, NULL, flags, NULL, 0,
        D3D11_SDK_VERSION, &p->device, NULL, &p->context);
    if (FAILED(hr)) {
        hr = D3D11CreateDevice(NULL, D3D_DRIVER_TYPE_WARP, NULL, flags, NULL, 0,
            D3D11_SDK_VERSION, &p->device, NULL, &p->context);
    }
    if (FAILED(hr)) return hr;
    ID3D10Multithread *threads = NULL;
    hr = ID3D11Device_QueryInterface(p->device, &IID_ID3D10Multithread, (void **)&threads);
    if (FAILED(hr)) return hr;
    ID3D10Multithread_SetMultithreadProtected(threads, TRUE);
    RELEASE(threads);
    UINT token = 0;
    hr = MFCreateDXGIDeviceManager(&token, &p->manager);
    if (SUCCEEDED(hr)) hr = IMFDXGIDeviceManager_ResetDevice(p->manager, (IUnknown *)p->device, token);
    return hr;
}

static HRESULT make_engine(player_t *p) {
    IMFMediaEngineClassFactory *factory = NULL;
    IMFAttributes *attrs = NULL;
    HRESULT hr = CoCreateInstance(&CLSID_MFMediaEngineClassFactory, NULL, CLSCTX_INPROC_SERVER,
        &IID_IMFMediaEngineClassFactory, (void **)&factory);
    if (SUCCEEDED(hr)) hr = MFCreateAttributes(&attrs, 3);
    if (SUCCEEDED(hr)) hr = IMFAttributes_SetUnknown(attrs, &MF_MEDIA_ENGINE_CALLBACK, (IUnknown *)&g_notify);
    if (SUCCEEDED(hr)) hr = IMFAttributes_SetUnknown(attrs, &MF_MEDIA_ENGINE_DXGI_MANAGER, (IUnknown *)p->manager);
    if (SUCCEEDED(hr)) hr = IMFAttributes_SetUINT32(attrs, &MF_MEDIA_ENGINE_VIDEO_OUTPUT_FORMAT, DXGI_FORMAT_B8G8R8A8_UNORM);
    if (SUCCEEDED(hr)) hr = IMFMediaEngineClassFactory_CreateInstance(factory, 0, attrs, &p->engine);
    if (SUCCEEDED(hr)) hr = IMFMediaEngine_QueryInterface(p->engine, &IID_IMFMediaEngineEx, (void **)&p->ex);
    RELEASE(attrs);
    RELEASE(factory);
    return hr;
}

/* A byte stream, not SetSource: a path is never taken for a network address, and '#' or '%' in a
 * file name stays literal. */
static HRESULT load(player_t *p, wchar_t *path) {
    IMFByteStream *stream = NULL;
    HRESULT hr = MFCreateFile(MF_ACCESSMODE_READ, MF_OPENMODE_FAIL_IF_NOT_EXIST, MF_FILEFLAGS_NONE, path, &stream);
    BSTR url = SUCCEEDED(hr) ? SysAllocString(path) : NULL;
    if (SUCCEEDED(hr) && !url) hr = E_OUTOFMEMORY;
    if (SUCCEEDED(hr)) hr = IMFMediaEngine_SetPreload(p->engine, MF_MEDIA_ENGINE_PRELOAD_AUTOMATIC);
    if (SUCCEEDED(hr)) hr = IMFMediaEngineEx_SetSourceFromByteStream(p->ex, stream, url);
    SysFreeString(url);
    RELEASE(stream);
    return hr;
}

int32_t pv_media_open(const uint8_t *path, uint64_t path_len, uint64_t *handle) {
    *handle = 0;
    if (!path || path_len == 0 || path_len > MAX_PATH_BYTES) return E_INVALIDARG;
    wchar_t *wide = calloc((size_t)path_len + 1, sizeof(wchar_t));
    if (!wide) return E_OUTOFMEMORY;
    if (!MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, (const char *)path, (int)path_len, wide, (int)path_len)) {
        free(wide);
        return E_INVALIDARG;
    }
    AcquireSRWLockExclusive(&g_lock);
    uint32_t slot = 0;
    while (slot < SLOTS && g_players[slot].used) slot++;
    HRESULT hr = slot < SLOTS ? start() : HRESULT_FROM_WIN32(ERROR_TOO_MANY_OPEN_FILES);
    if (SUCCEEDED(hr)) {
        player_t *p = &g_players[slot];
        p->used = true;
        if (++p->gen == 0) p->gen = 1;
        hr = make_device(p);
        if (SUCCEEDED(hr)) hr = make_engine(p);
        if (SUCCEEDED(hr)) hr = load(p, wide);
        if (SUCCEEDED(hr)) *handle = ((uint64_t)p->gen << 32) | slot;
        else destroy(p);
    }
    ReleaseSRWLockExclusive(&g_lock);
    free(wide);
    return hr;
}

int32_t pv_media_close(uint64_t handle) {
    AcquireSRWLockExclusive(&g_lock);
    player_t *p = find(handle);
    if (p) destroy(p);
    ReleaseSRWLockExclusive(&g_lock);
    return p ? S_OK : E_HANDLE;
}

static HRESULT command(player_t *p, uint32_t what, double value) {
    switch (what) {
    case PV_PLAY: return IMFMediaEngine_Play(p->engine);
    case PV_PAUSE: return IMFMediaEngine_Pause(p->engine);
    case PV_SEEK: return IMFMediaEngine_SetCurrentTime(p->engine, value);
    case PV_RATE:
        IMFMediaEngine_SetDefaultPlaybackRate(p->engine, value);
        return IMFMediaEngine_SetPlaybackRate(p->engine, value);
    case PV_VOLUME: return IMFMediaEngine_SetVolume(p->engine, value);
    case PV_MUTED: return IMFMediaEngine_SetMuted(p->engine, value != 0.0);
    default: return E_INVALIDARG;
    }
}

int32_t pv_media_command(uint64_t handle, uint32_t what, double value) {
    AcquireSRWLockExclusive(&g_lock);
    player_t *p = find(handle);
    HRESULT hr = p ? command(p, what, value) : E_HANDLE;
    ReleaseSRWLockExclusive(&g_lock);
    return hr;
}

static double buffered_end(IMFMediaEngine *engine) {
    IMFMediaTimeRange *ranges = NULL;
    double end = 0.0;
    if (SUCCEEDED(IMFMediaEngine_GetBuffered(engine, &ranges)) && ranges) {
        DWORD n = IMFMediaTimeRange_GetLength(ranges);
        if (n > 0) IMFMediaTimeRange_GetEnd(ranges, n - 1, &end);
    }
    RELEASE(ranges);
    return end;
}

static void read_state(player_t *p, double *out) {
    IMFMediaEngine *e = p->engine;
    DWORD w = 0, h = 0, ax = 0, ay = 0;
    IMFMediaError *error = NULL;
    out[PV_READY_STATE] = IMFMediaEngine_GetReadyState(e);
    out[PV_DURATION] = IMFMediaEngine_GetDuration(e);
    out[PV_POSITION] = IMFMediaEngine_GetCurrentTime(e);
    out[PV_PAUSED] = IMFMediaEngine_IsPaused(e);
    out[PV_ENDED] = IMFMediaEngine_IsEnded(e);
    out[PV_HAS_VIDEO] = IMFMediaEngine_HasVideo(e);
    if (IMFMediaEngine_HasVideo(e)) {
        IMFMediaEngine_GetNativeVideoSize(e, &w, &h);
        IMFMediaEngine_GetVideoAspectRatio(e, &ax, &ay);
    }
    out[PV_NATIVE_WIDTH] = w;
    out[PV_NATIVE_HEIGHT] = h;
    out[PV_ASPECT_X] = ax;
    out[PV_ASPECT_Y] = ay;
    out[PV_BUFFERED] = buffered_end(e);
    if (SUCCEEDED(IMFMediaEngine_GetError(e, &error)) && error) {
        out[PV_ERROR] = IMFMediaError_GetErrorCode(error);
        out[PV_ERROR_DETAIL] = (uint32_t)IMFMediaError_GetExtendedErrorCode(error);
    }
    RELEASE(error);
    out[PV_FRAME_WIDTH] = p->width;
    out[PV_FRAME_HEIGHT] = p->height;
}

int32_t pv_media_state(uint64_t handle, double *out, uint64_t count) {
    if (!out || count != PV_STATE_COUNT) return E_INVALIDARG;
    memset(out, 0, sizeof(double) * PV_STATE_COUNT);
    AcquireSRWLockExclusive(&g_lock);
    player_t *p = find(handle);
    if (p) read_state(p, out);
    ReleaseSRWLockExclusive(&g_lock);
    return p ? S_OK : E_HANDLE;
}

int32_t pv_media_tick(uint64_t handle) {
    AcquireSRWLockExclusive(&g_lock);
    player_t *p = find(handle);
    LONGLONG time = 0;
    HRESULT hr = p ? IMFMediaEngine_OnVideoStreamTick(p->engine, &time) : E_HANDLE;
    ReleaseSRWLockExclusive(&g_lock);
    return hr;
}

static HRESULT size_textures(player_t *p, uint32_t w, uint32_t h) {
    if (p->width == w && p->height == h) return S_OK;
    RELEASE(p->target);
    RELEASE(p->staging);
    p->width = p->height = 0;
    D3D11_TEXTURE2D_DESC desc = {
        .Width = w, .Height = h, .MipLevels = 1, .ArraySize = 1,
        .Format = DXGI_FORMAT_B8G8R8A8_UNORM, .SampleDesc = { .Count = 1 },
        .Usage = D3D11_USAGE_DEFAULT, .BindFlags = D3D11_BIND_RENDER_TARGET | D3D11_BIND_SHADER_RESOURCE,
    };
    HRESULT hr = ID3D11Device_CreateTexture2D(p->device, &desc, NULL, &p->target);
    desc.Usage = D3D11_USAGE_STAGING;
    desc.BindFlags = 0;
    desc.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    if (SUCCEEDED(hr)) hr = ID3D11Device_CreateTexture2D(p->device, &desc, NULL, &p->staging);
    if (SUCCEEDED(hr)) {
        p->width = w;
        p->height = h;
    }
    return hr;
}

static HRESULT draw(player_t *p, uint32_t w, uint32_t h, uint8_t *out) {
    HRESULT hr = size_textures(p, w, h);
    if (FAILED(hr)) return hr;
    RECT whole = { 0, 0, (LONG)w, (LONG)h };
    MFARGB black = { .rgbAlpha = 255 };
    hr = IMFMediaEngine_TransferVideoFrame(p->engine, (IUnknown *)p->target, NULL, &whole, &black);
    if (FAILED(hr)) return hr;
    ID3D11DeviceContext_CopyResource(p->context, (ID3D11Resource *)p->staging, (ID3D11Resource *)p->target);
    D3D11_MAPPED_SUBRESOURCE map;
    hr = ID3D11DeviceContext_Map(p->context, (ID3D11Resource *)p->staging, 0, D3D11_MAP_READ, 0, &map);
    if (FAILED(hr)) return hr;
    size_t row = (size_t)w * 4;
    for (uint32_t y = 0; y < h; y++) {
        memcpy(out + y * row, (const uint8_t *)map.pData + (size_t)y * map.RowPitch, row);
    }
    ID3D11DeviceContext_Unmap(p->context, (ID3D11Resource *)p->staging, 0);
    return S_OK;
}

int32_t pv_media_draw(uint64_t handle, uint32_t width, uint32_t height, uint8_t *out, uint64_t out_len) {
    if (!out || !width || !height || width > MAX_SIDE || height > MAX_SIDE) return E_INVALIDARG;
    if (out_len != (uint64_t)width * height * 4) return E_INVALIDARG;
    AcquireSRWLockExclusive(&g_lock);
    player_t *p = find(handle);
    HRESULT hr = p ? draw(p, width, height, out) : E_HANDLE;
    ReleaseSRWLockExclusive(&g_lock);
    return hr;
}
