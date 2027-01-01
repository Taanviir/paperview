// The C side of `Host.Desktop`, for Linux. Text is UTF-8 with its length; a list of answers is one text after
// another, each with a NUL. Calls return 0, a number of errno's, or -1 where there's no desktop to ask.
#ifndef PV_DESK_ABI_H
#define PV_DESK_ABI_H

#include <stddef.h>
#include <stdint.h>

uint64_t pv_lx_answer(uint8_t *out, size_t cap);

// Dialogs run beside the window. pv_lx_asked: 0 nothing asked, 1 open, 2 answered, 3 cancelled, 4 there's none to show.
int32_t pv_lx_ask(uint32_t what, const uint8_t *title, size_t title_n, const uint8_t *folder, size_t folder_n, const uint8_t *name, size_t name_n, uint32_t many);
int32_t pv_lx_asked(void);

int32_t pv_lx_open(const uint8_t *uri, size_t n, uint32_t is_path);
int32_t pv_lx_reveal(const uint8_t *path, size_t n);
int32_t pv_lx_start(const uint8_t *all, size_t n);
int32_t pv_lx_trash(const uint8_t *path, size_t n);
int32_t pv_lx_erase(const uint8_t *path, size_t n);
int32_t pv_lx_share_file(const uint8_t *from, size_t from_n, const uint8_t *to, size_t to_n);
int32_t pv_lx_make_folder(const uint8_t *path, size_t n);
// Never replaces anything. A file can go to another disk, a folder can't.
int32_t pv_lx_move(const uint8_t *from, size_t from_n, const uint8_t *to, size_t to_n);
int32_t pv_lx_folder(uint32_t which);
int32_t pv_lx_fonts(void);
int32_t pv_lx_dark(void);
int32_t pv_lx_program(void);
int32_t pv_lx_recent(const uint8_t *path, size_t n);

int32_t pv_lx_clip_read(void);
int32_t pv_lx_clip_text(const uint8_t *text, size_t n);
int32_t pv_lx_clip_data(const uint8_t *kind, size_t kind_n, const uint8_t *data, size_t n);

// `host` is the toolkit's number for the window. Its clipboard is used from here on.
int32_t pv_lx_drops(uint64_t host);
int32_t pv_lx_take_drops(void);
uint32_t pv_lx_presses(int32_t *out, size_t n);
int32_t pv_lx_drag(const uint8_t *paths, size_t n);
int32_t pv_lx_place_get(int32_t *out, size_t n);
int32_t pv_lx_place_set(const int32_t *in, size_t n);
int32_t pv_lx_bar(const int32_t *bar, size_t n);
int32_t pv_lx_frame(int32_t *out, size_t n);
void pv_lx_arrows(uint32_t on);
void pv_lx_drift_pointer(uint32_t way);
void pv_lx_hide(void);
int32_t pv_lx_icon(const uint8_t *rgba, size_t n, uint32_t side);

int32_t pv_lx_single(const uint8_t *name, size_t name_n, const uint8_t *args, size_t args_n, uint32_t *first);
int32_t pv_lx_messages(void);
int32_t pv_lx_fetch(const uint8_t *url, size_t url_n, const uint8_t *path, size_t path_n);
int32_t pv_lx_fetched(void);

int32_t pv_lx_run(const uint8_t *args, size_t n, const uint8_t *input, size_t input_n, uint32_t wait_ms, uint32_t *status);
int32_t pv_lx_picture_size(const uint8_t *path, size_t n, uint32_t *w, uint32_t *h);
int32_t pv_lx_picture(const uint8_t *path, size_t n, uint32_t across, uint32_t *w, uint32_t *h);

void pv_lx_guard(const uint8_t *log, size_t log_n, const uint8_t *name, size_t name_n, uint32_t before);
void pv_lx_guard_open(const uint8_t *path, size_t n);
void pv_lx_guard_on(const uint8_t *path, size_t n);
void pv_lx_wait_end(uint32_t pid);

#endif
