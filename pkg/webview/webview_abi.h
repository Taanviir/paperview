// The C side of `webview.Web`. Text is UTF-16 and its last unit is NUL; a list is one text after
// another, each with its NUL. Calls return 0, a Win32 error code, a failing HRESULT, or
// PV_WEB_UNSUPPORTED. All of them, and the calls to the rule, happen on the window's thread.
#ifndef PV_WEB_ABI_H
#define PV_WEB_ABI_H

#include <stddef.h>
#include <stdint.h>

#define PV_WEB_UNSUPPORTED 0xFFFFFFFFu

// Every decision about what a page may do is `webview.rule`'s. `url` is what it's about, `page` the
// file shown. The answer is one of PV_ANSWER, and `out` may hold a text for it.
typedef uint32_t (*pv_web_rule)(uint32_t about, uint32_t flags, const uint16_t *url, size_t url_n,
    const uint16_t *page, size_t page_n, uint16_t *out, size_t out_n);

enum {
    PV_ASK_REQUEST = 0, // flags: 1 allowed the internet
    PV_ASK_LEAVE = 1,   // flags: 1 a frame, 2 the user did it
    PV_ASK_LINK = 2,    // flags: 2 the user did it
    PV_ASK_FILE = 3,    // flags: 1 the page itself. url: where the file really is, page: its folder
    PV_ASK_KEY = 4,     // flags: the key, and Ctrl, Shift, Alt and Windows from bit 16
};
enum { PV_STOP = 0, PV_PASS = 1, PV_WANTS_WEB = 2, PV_PAGE = 3, PV_FILE = 4, PV_LINK = 5 };

enum { PV_RELOAD = 0, PV_ZOOM = 1, PV_STOP_FIND = 2, PV_BLUR = 3, PV_MEASURE = 4 };

// What pv_web_state fills in.
enum {
    PV_FAIL, PV_FAIL_CODE, PV_MATCHES, PV_MATCH_AT, PV_PDF, PV_PDF_CODE, PV_DIALOG, PV_CHANGED, PV_TALL, PV_STATE_COUNT
};
enum { PV_FAIL_NONE, PV_FAIL_START, PV_FAIL_FILE, PV_FAIL_LOAD, PV_FAIL_GONE };
enum { PV_PDF_NONE, PV_PDF_WRITING, PV_PDF_DONE, PV_PDF_FAILED };

// Texts pv_web_text hands over. LINKS, FILES and KEYS are emptied by it. KEYS holds two units for
// each key: its number, then the flags of PV_ASK_KEY with 16 for a repeat.
// ANSWER is what the last script asked for with pv_web_run said, on Windows inside what DevTools wraps it in.
enum { PV_SITES, PV_LINKS, PV_FILES, PV_KEYS, PV_MESSAGE, PV_PROMPT, PV_ANSWER, PV_TEXT_COUNT };

uint32_t pv_web_available(void);
uint32_t pv_web_open(uint64_t window, const uint16_t *file, size_t file_n, const uint16_t *url, size_t url_n, pv_web_rule rule, uint64_t *handle);
// Starts a browser for the page, in place of the one it has.
uint32_t pv_web_start(uint64_t handle, uint32_t allowed, const uint16_t *args, size_t args_n, const uint16_t *script, size_t script_n);
uint32_t pv_web_close(uint64_t handle);
// Closes every page and waits a moment for their folders to be deleted.
void pv_web_end(void);
void pv_web_begin(uint64_t handle);
uint32_t pv_web_place(uint64_t handle, int32_t x, int32_t y, uint32_t w, uint32_t h, uint32_t visible);
// Leaves part of the page out, so what the window draws there shows. Nothing when w is 0.
uint32_t pv_web_holes(uint64_t handle, const int32_t *at, size_t n);
uint32_t pv_web_do(uint64_t handle, uint32_t what, double value);
uint32_t pv_web_draft(uint64_t handle, const uint8_t *text, size_t n);
uint32_t pv_web_find(uint64_t handle, const uint16_t *text, size_t text_n, uint32_t forward);
// Runs a script of Paperview's own in the page. On Windows it comes as the parameters of Runtime.evaluate.
uint32_t pv_web_run(uint64_t handle, const uint16_t *script, size_t script_n, uint32_t keep);
uint32_t pv_web_answer(uint64_t handle, uint32_t accept, const uint16_t *text, size_t text_n);
uint32_t pv_web_pdf(uint64_t handle, const uint16_t *path, size_t path_n);
uint32_t pv_web_state(uint64_t handle, double *out, size_t out_n);
uint64_t pv_web_text_len(uint64_t handle, uint32_t which);
uint64_t pv_web_text(uint64_t handle, uint32_t which, uint16_t *out, size_t out_n);

#endif
