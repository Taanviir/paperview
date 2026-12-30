// Splits a line for the toolkit, which draws a whole one in one direction and with one font to fall back on:
// into stretches of one direction and one font, in the order they're seen.
#include <stdbool.h>
#include <stdint.h>
#include <string.h>

#if __has_include(<fribidi/fribidi.h>) && __has_include(<fontconfig/fontconfig.h>)
#include <fontconfig/fontconfig.h>
#include <fribidi/fribidi.h>
#include <pthread.h>
#include <stdio.h>

#define NEEDS(lib) __asm__(".section .deplibs,\"MS\",%0x6fff4c04,1\n.asciz \"" lib "\"\n.previous")
NEEDS("fribidi"); NEEDS("fontconfig");

typedef struct { uint32_t from, len; uint16_t font; bool rtl; } PvRun;

enum { FONTS = 48, BLOCKS = 256, LETTERS = 1024 };
static struct { char path[1024]; int index; FcCharSet *has; } g_font[FONTS];
static struct { uint32_t block; uint16_t font; } g_block[BLOCKS];
// Letters no font has.
static uint32_t g_missing[BLOCKS];
static uint16_t g_fonts = 1;
static pthread_mutex_t g_mu = PTHREAD_MUTEX_INITIALIZER;

// Font numbers start at 1; 0 is the one the line is set in.
bool pv_lx_font(uint16_t k, const char **path, int *index) {
    if (k == 0 || k >= g_fonts) return false;
    *path = g_font[k].path; *index = g_font[k].index;
    return true;
}

static uint16_t find_font(uint32_t cp) {
    FcPattern *want = FcPatternCreate();
    FcCharSet *set = FcCharSetCreate();
    FcCharSetAddChar(set, cp);
    FcPatternAddCharSet(want, FC_CHARSET, set);
    FcPatternAddString(want, FC_FAMILY, (const FcChar8 *)"sans-serif");
    FcPatternAddBool(want, FC_SCALABLE, FcTrue);
    FcPatternAddBool(want, FC_COLOR, FcFalse);
    FcConfigSubstitute(NULL, want, FcMatchPattern);
    FcDefaultSubstitute(want);
    FcResult r;
    FcPattern *got = FcFontMatch(NULL, want, &r);
    FcCharSetDestroy(set);
    FcPatternDestroy(want);
    uint16_t k = 0;
    FcChar8 *file = NULL;
    FcCharSet *has = NULL;
    FcBool colour = FcFalse;
    int index = 0;
    if (got != NULL && FcPatternGetString(got, FC_FILE, 0, &file) == FcResultMatch && FcPatternGetCharSet(got, FC_CHARSET, 0, &has) == FcResultMatch && FcCharSetHasChar(has, cp)
        && (FcPatternGetBool(got, FC_COLOR, 0, &colour) != FcResultMatch || !colour) && strlen((const char *)file) < sizeof g_font[0].path) {
        (void)FcPatternGetInteger(got, FC_INDEX, 0, &index);
        for (uint16_t i = 1; i < g_fonts && k == 0; i++) if (g_font[i].index == index && strcmp(g_font[i].path, (const char *)file) == 0) k = i;
        if (k == 0 && g_fonts < FONTS) {
            k = g_fonts;
            snprintf(g_font[k].path, sizeof g_font[k].path, "%s", (const char *)file);
            g_font[k].index = index;
            g_font[k].has = FcCharSetCopy(has);
            g_fonts++;
        }
    }
    if (got != NULL) FcPatternDestroy(got);
    return k;
}

static uint16_t font_for(uint32_t cp, uint16_t near) {
    if (near != 0 && FcCharSetHasChar(g_font[near].has, cp)) return near;
    uint32_t block = (cp >> 7) + 1u, at = block % BLOCKS;
    if (g_block[at].block == block && g_block[at].font != 0 && FcCharSetHasChar(g_font[g_block[at].font].has, cp)) return g_block[at].font;
    if (g_missing[cp % BLOCKS] == cp) return 0;
    uint16_t k = find_font(cp);
    if (k == 0) g_missing[cp % BLOCKS] = cp;
    else { g_block[at].block = block; g_block[at].font = k; }
    return k;
}

static bool joins(uint32_t c) { return (c >= 0x300 && c < 0x370) || (c >= 0x64b && c <= 0x65f) || c == 0x200c || c == 0x200d || (c >= 0xfe00 && c <= 0xfe0f); }

// `has` says whether the line's own font has a letter. 0 when there's nothing to split, or too much.
uint32_t pv_lx_runs(const uint8_t *s, uint32_t n, bool (*has)(void *, uint32_t), void *face, PvRun *out, uint32_t cap) {
    uint32_t i = 0;
    while (i < n && s[i] < 0x80) i++;
    if (i == n) return 0;
    FriBidiChar cp[LETTERS];
    uint32_t at[LETTERS + 1];
    uint16_t font[LETTERS];
    int count = 0;
    bool turned = false;
    for (i = 0; i < n;) {
        if (count == LETTERS) return 0;
        FcChar32 c = 0;
        int took = FcUtf8ToUcs4(s + i, &c, (int)(n - i));
        if (took <= 0) return 0;
        cp[count] = c; at[count] = i;
        turned = turned || (c >= 0x590 && c < 0x900) || (c >= 0xfb1d && c < 0xfe00) || (c >= 0xfe70 && c < 0xff00) || (c >= 0x10800 && c < 0x11000) || (c >= 0x1e800 && c < 0x1f000);
        count++;
        i += (uint32_t)took;
    }
    at[count] = n;
    pthread_mutex_lock(&g_mu);
    for (int k = 0; k < count; k++) font[k] = k > 0 && joins(cp[k]) ? font[k - 1] : has(face, cp[k]) ? 0 : font_for(cp[k], k > 0 ? font[k - 1] : 0);
    pthread_mutex_unlock(&g_mu);
    FriBidiLevel level[LETTERS];
    memset(level, 0, (size_t)count);
    if (turned) {
        FriBidiCharType type[LETTERS];
        FriBidiBracketType pair[LETTERS];
        FriBidiParType base = FRIBIDI_PAR_LTR;
        fribidi_get_bidi_types(cp, count, type);
        fribidi_get_bracket_types(cp, count, type, pair);
        if (fribidi_get_par_embedding_levels_ex(type, pair, count, &base, level) == 0) memset(level, 0, (size_t)count);
    }
    uint32_t runs = 0;
    FriBidiLevel deep[256], most = 0;
    if (cap > 256u) cap = 256u;
    for (int k = 0; k < count;) {
        int e = k + 1;
        while (e < count && level[e] == level[k] && font[e] == font[k]) e++;
        if (runs == cap) return 0;
        out[runs] = (PvRun){ at[k], at[e] - at[k], font[k], (level[k] & 1) != 0 };
        deep[runs++] = level[k];
        if (level[k] > most) most = level[k];
        k = e;
    }
    for (FriBidiLevel l = most; l > 0; l--) for (uint32_t a = 0; a < runs;) {
        if (deep[a] < l) { a++; continue; }
        uint32_t b = a;
        while (b < runs && deep[b] >= l) b++;
        for (uint32_t x = a, y = b - 1; x < y; x++, y--) {
            PvRun r = out[x]; out[x] = out[y]; out[y] = r;
            FriBidiLevel d = deep[x]; deep[x] = deep[y]; deep[y] = d;
        }
        a = b;
    }
    return runs;
}
#endif
