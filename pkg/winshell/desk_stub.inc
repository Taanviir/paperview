// Where there's no Linux desktop to ask.
#define NONE { return -1; }
uint64_t pv_lx_answer(uint8_t *o, size_t c) { (void)o; (void)c; return 0u; }
int32_t pv_lx_ask(uint32_t w, const uint8_t *a, size_t an, const uint8_t *b, size_t bn, const uint8_t *c, size_t cn, uint32_t m) { (void)w; (void)a; (void)an; (void)b; (void)bn; (void)c; (void)cn; (void)m; return -1; }
int32_t pv_lx_asked(void) { return 0; }
int32_t pv_lx_open(const uint8_t *s, size_t n, uint32_t p) { (void)s; (void)n; (void)p; return -1; }
int32_t pv_lx_start(const uint8_t *s, size_t n) { (void)s; (void)n; return -1; }
int32_t pv_lx_reveal(const uint8_t *s, size_t n) { (void)s; (void)n; return -1; }
int32_t pv_lx_trash(const uint8_t *s, size_t n) { (void)s; (void)n; return -1; }
int32_t pv_lx_erase(const uint8_t *s, size_t n) { (void)s; (void)n; return -1; }
int32_t pv_lx_share_file(const uint8_t *a, size_t n, const uint8_t *b, size_t m) { (void)a; (void)n; (void)b; (void)m; return -1; }
int32_t pv_lx_make_folder(const uint8_t *s, size_t n) { (void)s; (void)n; return -1; }
int32_t pv_lx_move(const uint8_t *a, size_t an, const uint8_t *b, size_t bn) { (void)a; (void)an; (void)b; (void)bn; return -1; }
int32_t pv_lx_folder(uint32_t w) { (void)w; return -1; }
int32_t pv_lx_fonts(void) NONE
int32_t pv_lx_dark(void) NONE
int32_t pv_lx_program(void) NONE
int32_t pv_lx_recent(const uint8_t *s, size_t n) { (void)s; (void)n; return -1; }
int32_t pv_lx_clip_read(void) NONE
int32_t pv_lx_clip_text(const uint8_t *s, size_t n) { (void)s; (void)n; return -1; }
int32_t pv_lx_clip_data(const uint8_t *k, size_t kn, const uint8_t *s, size_t n) { (void)k; (void)kn; (void)s; (void)n; return -1; }
int32_t pv_lx_drops(uint64_t host) { (void)host; return -1; }
int32_t pv_lx_take_drops(void) NONE
uint32_t pv_lx_presses(int32_t *o, size_t n) { (void)o; (void)n; return 0u; }
int32_t pv_lx_drag(const uint8_t *s, size_t n) { (void)s; (void)n; return -1; }
int32_t pv_lx_place_get(int32_t *o, size_t n) { (void)o; (void)n; return -1; }
int32_t pv_lx_place_set(const int32_t *o, size_t n) { (void)o; (void)n; return -1; }
int32_t pv_lx_bar(const int32_t *o, size_t n) { (void)o; (void)n; return -1; }
int32_t pv_lx_frame(int32_t *o, size_t n) { (void)o; (void)n; return -1; }
void pv_lx_arrows(uint32_t on) { (void)on; }
void pv_lx_drift_pointer(uint32_t way) { (void)way; }
void pv_lx_hide(void) {}
int32_t pv_lx_icon(const uint8_t *s, size_t n, uint32_t side) { (void)s; (void)n; (void)side; return -1; }
int32_t pv_lx_single(const uint8_t *a, size_t an, const uint8_t *b, size_t bn, uint32_t *f) { (void)a; (void)an; (void)b; (void)bn; (void)f; return -1; }
int32_t pv_lx_messages(void) NONE
int32_t pv_lx_fetch(const uint8_t *a, size_t an, const uint8_t *b, size_t bn) { (void)a; (void)an; (void)b; (void)bn; return -1; }
int32_t pv_lx_fetched(void) NONE
int32_t pv_lx_run(const uint8_t *a, size_t an, const uint8_t *b, size_t bn, uint32_t ms, uint32_t *st) { (void)a; (void)an; (void)b; (void)bn; (void)ms; (void)st; return -1; }
int32_t pv_lx_picture_size(const uint8_t *s, size_t n, uint32_t *w, uint32_t *h) { (void)s; (void)n; (void)w; (void)h; return -1; }
int32_t pv_lx_picture(const uint8_t *s, size_t n, uint32_t a, uint32_t *w, uint32_t *h) { (void)s; (void)n; (void)a; (void)w; (void)h; return -1; }
void pv_lx_guard(const uint8_t *a, size_t an, const uint8_t *b, size_t bn, uint32_t t) { (void)a; (void)an; (void)b; (void)bn; (void)t; }
void pv_lx_guard_open(const uint8_t *s, size_t n) { (void)s; (void)n; }
void pv_lx_guard_on(const uint8_t *s, size_t n) { (void)s; (void)n; }
void pv_lx_wait_end(uint32_t p) { (void)p; }
