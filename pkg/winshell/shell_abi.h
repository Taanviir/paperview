// The C side of `winshell.Shell`. Text is UTF-16 and its last unit is NUL; a list is one text after
// another, each with its NUL. Calls return 0, a Win32 error code or a failing HRESULT.
// Text answers wait on the calling thread for pv_shell_answer.
#ifndef PV_SHELL_ABI_H
#define PV_SHELL_ABI_H

#include <stddef.h>
#include <stdint.h>

uint64_t pv_shell_answer_len(void);
uint64_t pv_shell_answer(uint16_t *out, size_t cap);

uint32_t pv_shell_window(uint64_t *window);
uint32_t pv_shell_open_dialog(uint64_t owner, const uint16_t *title, size_t title_n, const uint16_t *folder, size_t folder_n, uint32_t pick_folders, uint32_t many);
uint32_t pv_shell_open(const uint16_t *target, size_t target_n);
uint32_t pv_shell_reveal(const uint16_t *path, size_t path_n);
uint32_t pv_shell_runs(const uint16_t *path, size_t path_n);

uint32_t pv_shell_reg_value(const uint16_t *key, size_t key_n, const uint16_t *name, size_t name_n, uint32_t *number);
uint32_t pv_shell_reg_keys(const uint16_t *key, size_t key_n);
uint32_t pv_shell_drives(void);
uint32_t pv_shell_folder(uint32_t which);
uint32_t pv_shell_names(const uint16_t *pattern, size_t pattern_n);

uint32_t pv_shell_share_file(const uint16_t *from, size_t from_n, const uint16_t *to, size_t to_n);
uint32_t pv_shell_make_folder(const uint16_t *path, size_t path_n);
uint32_t pv_shell_drop_folder(const uint16_t *path, size_t path_n);
uint32_t pv_shell_move(const uint16_t *from, size_t from_n, const uint16_t *to, size_t to_n, uint32_t copy_files);
uint32_t pv_shell_copy_into(const uint16_t *from, size_t from_n, const uint16_t *folder, size_t folder_n);
uint32_t pv_shell_erase(const uint16_t *path, size_t path_n);
// Runs a program out of sight and waits for it, on any thread. Take what it printed next.
uint32_t pv_shell_run(const uint16_t *exe, size_t exe_n, const uint16_t *line, size_t line_n, const uint8_t *input, size_t input_n, uint32_t wait_ms, uint32_t *status, uint64_t *output_n);
uint32_t pv_shell_output(uint8_t *out, size_t n);
// How many units text in a code page takes, and the text itself when there's room for it. 0 when Windows doesn't know it.
uint32_t pv_shell_recycle(const uint16_t *paths, size_t paths_n);
uint32_t pv_shell_volume(const uint16_t *path, size_t path_n, uint32_t *kind);
uint32_t pv_shell_measure(const uint16_t *path, size_t path_n, uint64_t *bytes, uint64_t *items);
uint32_t pv_shell_is_folder(const uint16_t *path, size_t path_n, uint32_t *folder);

uint32_t pv_shell_clip_text(void);
uint32_t pv_shell_clip_set(uint32_t format, const uint8_t *data, size_t n);

uint32_t pv_shell_print_start(uint64_t owner, const uint16_t *title, size_t title_n, uint32_t pages, uint32_t *ranges, size_t cap, uint32_t *used);
uint32_t pv_shell_print_sheet(uint32_t landscape, int32_t *paper, size_t cap);
uint32_t pv_shell_print_picture(const uint8_t *bgrx, size_t n, uint32_t w, uint32_t h, int32_t x, int32_t y, int32_t dw, int32_t dh);
uint32_t pv_shell_print_end(uint32_t keep);

uint32_t pv_shell_start(const uint16_t *program, size_t program_n, const uint16_t *args, size_t args_n);
uint32_t pv_shell_program(void);
uint32_t pv_shell_note_recent(const uint16_t *path, size_t path_n);
uint32_t pv_shell_accept_drops(uint64_t window);
// Any thread may read pictures: each has its own.
uint32_t pv_shell_picture_size(const uint16_t *path, size_t path_n, uint32_t *w, uint32_t *h);
// Decodes a picture with what Windows has, `wide` pixels wide, or as large as it is for 0. Take its RGBA rows next.
uint32_t pv_shell_picture_open(const uint16_t *path, size_t path_n, uint32_t wide, uint32_t *w, uint32_t *h);
uint32_t pv_shell_picture_take(uint8_t *out, size_t n);
// x, y, width, height and whether it's maximized.
uint32_t pv_shell_place_get(int32_t *out, size_t n);
uint32_t pv_shell_place_set(const int32_t *in, size_t n);
void pv_shell_warm_up(void);
void pv_shell_hide(void);
// Swaps the left and right arrow keys, for text that reads from the right.
void pv_shell_turn_arrows(uint32_t on);
void pv_shell_drift_pointer(uint32_t way);
// Where the word at letter `at` starts and ends, for scripts that put no spaces between words.
uint32_t pv_shell_word(const uint16_t *text, size_t text_n, int32_t at, int32_t *out, size_t n);
void pv_shell_type_at(int32_t x, int32_t y, int32_t h);
// 1 when the user asked Windows for fewer animations.
uint32_t pv_shell_still(void);
// A crash from here on goes to the log and starts the program again.
uint32_t pv_shell_guard(const uint16_t *log, size_t log_n, const uint16_t *name, size_t name_n, uint32_t before);
void pv_shell_guard_open(const uint16_t *path, size_t path_n);
void pv_shell_guard_on(const uint16_t *path, size_t path_n);
void pv_shell_wait_end(uint32_t pid);
uint32_t pv_shell_ask_again(const uint16_t *text, size_t text_n);
uint32_t pv_shell_reader(void);
uint32_t pv_shell_frame_set(const int32_t *bar, size_t n);
uint32_t pv_shell_frame_get(int32_t *out, size_t n);
uint32_t pv_shell_take_drops(void);
// Three numbers each: 1 right, 2 back, 3 forward, 4 the menu key, 5 a drop, 6 F11, then x and y in pixels.
uint32_t pv_shell_take_presses(int32_t *out, size_t n);
uint32_t pv_shell_drag_out(uint64_t window, const uint16_t *paths, size_t paths_n);
uint32_t pv_shell_single(const uint16_t *name, size_t name_n, const uint16_t *args, size_t args_n, uint32_t *first);
uint32_t pv_shell_take_messages(void);
// Downloads on a thread of its own. pv_shell_fetched: 0 nothing asked, 1 busy, 2 done, 3 failed.
uint32_t pv_shell_fetch(const uint16_t *url, size_t url_n, const uint16_t *path, size_t path_n);
uint32_t pv_shell_fetched(void);

// Agents, in win/agents_win.c. Lines are UTF-8, and end with a newline on their way in. A line that was taken or heard
// waits on the calling thread for pv_shell_agents_line.
uint32_t pv_shell_agents_listen(const uint16_t *pipe, size_t pipe_n, const uint8_t *key, size_t key_n);
void pv_shell_agents_stop(void);
uint32_t pv_shell_agents_take(uint64_t *client, uint64_t *n);
uint32_t pv_shell_agents_line(uint8_t *out, size_t n);
uint32_t pv_shell_agents_say(uint64_t client, const uint8_t *line, size_t n);
uint32_t pv_shell_door_open(const uint16_t *pipe, size_t pipe_n, uint32_t pid);
uint32_t pv_shell_door_say(const uint8_t *line, size_t n);
uint32_t pv_shell_door_hear(uint32_t wait_ms, uint64_t *n);
void pv_shell_door_close(void);
uint32_t pv_shell_door_start(const uint16_t *exe, size_t exe_n);
uint32_t pv_shell_door_end(const uint16_t *name, size_t name_n, uint32_t all);
uint32_t pv_shell_random(uint8_t *out, size_t n);
uint32_t pv_shell_attention(uint32_t rgb, const uint16_t *what, size_t what_n, uint32_t flash);
void pv_shell_calm(void);

uint32_t pv_shell_icon_px(uint64_t window, uint32_t big);
void pv_shell_leave_folder(void);

// Quick look, in win/look_win.c.
uint32_t pv_shell_look_watch(const uint16_t *exe, size_t exe_n);
uint32_t pv_shell_look_switch(const uint16_t *exe, size_t exe_n, uint32_t on);
void pv_shell_look_end(void);
void pv_shell_look_closed(void);
void pv_shell_look_paged(uint32_t on);
uint32_t pv_shell_look_behind(uint64_t window, uint32_t on);
uint32_t pv_shell_look_rival(void);
uint32_t pv_shell_look_minimize(uint64_t window);
uint32_t pv_shell_look_take_keys(uint64_t window);
uint32_t pv_shell_look_place(uint64_t window, int32_t w, int32_t h, int32_t more_w, int32_t more_h);

uint32_t pv_shell_set_icon(uint64_t window, uint32_t big, uint32_t px, const uint8_t *image, size_t n);

#endif
