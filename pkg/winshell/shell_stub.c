#include "shell_abi.h"

uint64_t pv_shell_answer_len(void) { return 0u; }
uint64_t pv_shell_answer(uint16_t *out, size_t cap) { (void)out; (void)cap; return 0u; }
uint32_t pv_shell_window(uint64_t wanted, uint64_t *window) { (void)wanted; (void)window; return PV_UNSUPPORTED; }
uint32_t pv_shell_open_dialog(uint64_t owner, const uint16_t *title, size_t title_n, const uint16_t *folder, size_t folder_n, uint32_t pick_folders, uint32_t many) { (void)owner; (void)title; (void)title_n; (void)folder; (void)folder_n; (void)pick_folders; (void)many; return PV_UNSUPPORTED; }
uint32_t pv_shell_save_dialog(uint64_t owner, const uint16_t *title, size_t title_n, const uint16_t *folder, size_t folder_n, const uint16_t *name, size_t name_n, const uint16_t *filter, size_t filter_n, const uint16_t *ext, size_t ext_n) { (void)owner; (void)title; (void)title_n; (void)folder; (void)folder_n; (void)name; (void)name_n; (void)filter; (void)filter_n; (void)ext; (void)ext_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_open(const uint16_t *target, size_t target_n) { (void)target; (void)target_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_open_with(uint64_t owner, const uint16_t *path, size_t path_n) { (void)owner; (void)path; (void)path_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_reveal(const uint16_t *path, size_t path_n) { (void)path; (void)path_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_runs(const uint16_t *path, size_t path_n) { (void)path; (void)path_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_reg_value(const uint16_t *key, size_t key_n, const uint16_t *name, size_t name_n, uint32_t *number) { (void)key; (void)key_n; (void)name; (void)name_n; (void)number; return PV_UNSUPPORTED; }
uint32_t pv_shell_reg_keys(const uint16_t *key, size_t key_n) { (void)key; (void)key_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_drives(void) { return PV_UNSUPPORTED; }
uint32_t pv_shell_folder(uint32_t which) { (void)which; return PV_UNSUPPORTED; }
uint32_t pv_shell_names(const uint16_t *pattern, size_t pattern_n) { (void)pattern; (void)pattern_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_make_folder(const uint16_t *path, size_t path_n) { (void)path; (void)path_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_drop_folder(const uint16_t *path, size_t path_n) { (void)path; (void)path_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_move(const uint16_t *from, size_t from_n, const uint16_t *to, size_t to_n, uint32_t copy_files) { (void)from; (void)from_n; (void)to; (void)to_n; (void)copy_files; return PV_UNSUPPORTED; }
uint32_t pv_shell_copy_into(const uint16_t *from, size_t from_n, const uint16_t *folder, size_t folder_n) { (void)from; (void)from_n; (void)folder; (void)folder_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_erase(const uint16_t *path, size_t path_n) { (void)path; (void)path_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_recycle(const uint16_t *paths, size_t paths_n) { (void)paths; (void)paths_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_volume(const uint16_t *path, size_t path_n, uint32_t *kind) { (void)path; (void)path_n; (void)kind; return PV_UNSUPPORTED; }
uint32_t pv_shell_measure(const uint16_t *path, size_t path_n, uint64_t *bytes, uint64_t *items) { (void)path; (void)path_n; (void)bytes; (void)items; return PV_UNSUPPORTED; }
uint32_t pv_shell_is_folder(const uint16_t *path, size_t path_n, uint32_t *folder) { (void)path; (void)path_n; (void)folder; return PV_UNSUPPORTED; }
uint32_t pv_shell_clip_text(void) { return PV_UNSUPPORTED; }
uint32_t pv_shell_clip_set(uint32_t format, const uint8_t *data, size_t n) { (void)format; (void)data; (void)n; return PV_UNSUPPORTED; }
uint32_t pv_shell_print_start(uint64_t owner, const uint16_t *title, size_t title_n, uint32_t pages, uint32_t *ranges, size_t cap, uint32_t *used) { (void)owner; (void)title; (void)title_n; (void)pages; (void)ranges; (void)cap; (void)used; return PV_UNSUPPORTED; }
uint32_t pv_shell_print_sheet(uint32_t landscape, int32_t *paper, size_t cap) { (void)landscape; (void)paper; (void)cap; return PV_UNSUPPORTED; }
uint32_t pv_shell_print_picture(const uint8_t *bgrx, size_t n, uint32_t w, uint32_t h, int32_t x, int32_t y, int32_t dw, int32_t dh) { (void)bgrx; (void)n; (void)w; (void)h; (void)x; (void)y; (void)dw; (void)dh; return PV_UNSUPPORTED; }
uint32_t pv_shell_print_end(uint32_t keep) { (void)keep; return PV_UNSUPPORTED; }
uint32_t pv_shell_accept_drops(uint64_t window) { (void)window; return PV_UNSUPPORTED; }
uint32_t pv_shell_start(const uint16_t *program, size_t program_n, const uint16_t *args, size_t args_n) { (void)program; (void)program_n; (void)args; (void)args_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_program(void) { return PV_UNSUPPORTED; }
uint32_t pv_shell_note_recent(const uint16_t *path, size_t path_n) { (void)path; (void)path_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_picture_size(const uint16_t *path, size_t path_n, uint32_t *w, uint32_t *h) { (void)path; (void)path_n; (void)w; (void)h; return PV_UNSUPPORTED; }
uint32_t pv_shell_picture_open(const uint16_t *path, size_t path_n, uint32_t wide, uint32_t *w, uint32_t *h) { (void)path; (void)path_n; (void)wide; (void)w; (void)h; return PV_UNSUPPORTED; }
uint32_t pv_shell_picture_take(uint8_t *out, size_t n) { (void)out; (void)n; return PV_UNSUPPORTED; }
uint32_t pv_shell_place_get(int32_t *out, size_t n) { (void)out; (void)n; return PV_UNSUPPORTED; }
uint32_t pv_shell_place_set(const int32_t *in, size_t n) { (void)in; (void)n; return PV_UNSUPPORTED; }
void pv_shell_warm_up(void) {}
void pv_shell_hide(void) {}
void pv_shell_turn_arrows(uint32_t on) { (void)on; }
uint32_t pv_shell_guard(const uint16_t *log, size_t log_n, const uint16_t *name, size_t name_n, uint32_t before) { (void)log; (void)log_n; (void)name; (void)name_n; (void)before; return PV_UNSUPPORTED; }
void pv_shell_guard_open(const uint16_t *path, size_t path_n) { (void)path; (void)path_n; }
void pv_shell_guard_on(const uint16_t *path, size_t path_n) { (void)path; (void)path_n; }
void pv_shell_wait_end(uint32_t pid) { (void)pid; }
uint32_t pv_shell_ask_again(const uint16_t *text, size_t text_n) { (void)text; (void)text_n; return 0u; }
uint32_t pv_shell_reader(void) { return 0u; }
uint32_t pv_shell_frame_set(const int32_t *bar, size_t n) { (void)bar; (void)n; return PV_UNSUPPORTED; }
uint32_t pv_shell_frame_get(int32_t *out, size_t n) { (void)out; (void)n; return PV_UNSUPPORTED; }
uint32_t pv_shell_take_drops(void) { return PV_UNSUPPORTED; }
uint32_t pv_shell_take_presses(int32_t *out, size_t n) { (void)out; (void)n; return 0u; }
uint32_t pv_shell_drag_out(uint64_t window, const uint16_t *paths, size_t paths_n, uint32_t *taken) { (void)window; (void)paths; (void)paths_n; (void)taken; return PV_UNSUPPORTED; }
uint32_t pv_shell_single(const uint16_t *name, size_t name_n, const uint16_t *args, size_t args_n, uint32_t *first) { (void)name; (void)name_n; (void)args; (void)args_n; (void)first; return PV_UNSUPPORTED; }
uint32_t pv_shell_take_messages(void) { return PV_UNSUPPORTED; }
uint32_t pv_shell_icon_px(uint64_t window, uint32_t big) { (void)window; (void)big; return PV_UNSUPPORTED; }
uint32_t pv_shell_set_icon(uint64_t window, uint32_t big, uint32_t px, const uint8_t *image, size_t n) { (void)window; (void)big; (void)px; (void)image; (void)n; return PV_UNSUPPORTED; }
uint32_t pv_shell_fetch(const uint16_t *url, size_t url_n, const uint16_t *path, size_t path_n) { (void)url; (void)url_n; (void)path; (void)path_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_fetched(void) { return PV_UNSUPPORTED; }
uint32_t pv_shell_run(const uint16_t *exe, size_t exe_n, const uint16_t *line, size_t line_n, const uint8_t *input, size_t input_n, uint32_t wait_ms, uint32_t *status, uint64_t *output_n) { (void)exe; (void)exe_n; (void)line; (void)line_n; (void)input; (void)input_n; (void)wait_ms; (void)status; (void)output_n; return PV_UNSUPPORTED; }
uint64_t pv_shell_letters(const uint8_t *in, size_t in_n, uint32_t page, uint16_t *out, size_t out_n) { (void)in; (void)in_n; (void)page; (void)out; (void)out_n; return 0u; }
uint32_t pv_shell_output(uint8_t *out, size_t n) { (void)out; (void)n; return PV_UNSUPPORTED; }

uint32_t pv_shell_look_watch(const uint16_t *exe, size_t exe_n) { (void)exe; (void)exe_n; return PV_UNSUPPORTED; }
uint32_t pv_shell_look_switch(const uint16_t *exe, size_t exe_n, uint32_t on) { (void)exe; (void)exe_n; (void)on; return PV_UNSUPPORTED; }
void pv_shell_look_end(void) {}
void pv_shell_look_closed(void) {}
uint32_t pv_shell_look_place(uint64_t window, int32_t w, int32_t h, int32_t more_w, int32_t more_h) { (void)window; (void)w; (void)h; (void)more_w; (void)more_h; return PV_UNSUPPORTED; }
