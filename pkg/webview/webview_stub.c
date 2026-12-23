#include "webview_abi.h"


uint32_t pv_web_available(void) { return PV_WEB_UNSUPPORTED; }
uint32_t pv_web_open(uint64_t window, const uint16_t *file, size_t file_n, const uint16_t *url, size_t url_n, pv_web_rule rule, uint64_t *handle) {
    (void)window; (void)file; (void)file_n; (void)url; (void)url_n; (void)rule; (void)handle;
    return PV_WEB_UNSUPPORTED;
}
uint32_t pv_web_start(uint64_t handle, uint32_t allowed, const uint16_t *args, size_t args_n, const uint16_t *script, size_t script_n) {
    (void)handle; (void)allowed; (void)args; (void)args_n; (void)script; (void)script_n;
    return PV_WEB_UNSUPPORTED;
}
uint32_t pv_web_close(uint64_t handle) { (void)handle; return PV_WEB_UNSUPPORTED; }
void pv_web_end(void) {}
uint32_t pv_web_holes(uint64_t handle, const int32_t *at, size_t n) { (void)handle; (void)at; (void)n; return 0u; }

void pv_web_begin(uint64_t handle) { (void)handle; }
uint32_t pv_web_place(uint64_t handle, int32_t x, int32_t y, uint32_t w, uint32_t h, uint32_t visible) {
    (void)handle; (void)x; (void)y; (void)w; (void)h; (void)visible;
    return PV_WEB_UNSUPPORTED;
}
uint32_t pv_web_do(uint64_t handle, uint32_t what, double value) { (void)handle; (void)what; (void)value; return PV_WEB_UNSUPPORTED; }
uint32_t pv_web_draft(uint64_t handle, const uint8_t *text, size_t n) { (void)handle; (void)text; (void)n; return PV_WEB_UNSUPPORTED; }
uint32_t pv_web_find(uint64_t handle, const uint16_t *text, size_t text_n, uint32_t forward) {
    (void)handle; (void)text; (void)text_n; (void)forward;
    return PV_WEB_UNSUPPORTED;
}
uint32_t pv_web_answer(uint64_t handle, uint32_t accept, const uint16_t *text, size_t text_n) {
    (void)handle; (void)accept; (void)text; (void)text_n;
    return PV_WEB_UNSUPPORTED;
}
uint32_t pv_web_pdf(uint64_t handle, const uint16_t *path, size_t path_n) { (void)handle; (void)path; (void)path_n; return PV_WEB_UNSUPPORTED; }
uint32_t pv_web_state(uint64_t handle, double *out, size_t out_n) { (void)handle; (void)out; (void)out_n; return PV_WEB_UNSUPPORTED; }
uint64_t pv_web_text_len(uint64_t handle, uint32_t which) { (void)handle; (void)which; return 0u; }
uint64_t pv_web_text(uint64_t handle, uint32_t which, uint16_t *out, size_t out_n) { (void)handle; (void)which; (void)out; (void)out_n; return 0u; }
