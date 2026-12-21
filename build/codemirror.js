// What the editor page uses of CodeMirror, bundled into src/editor/codemirror.js by
// `pnpm build:editor`: its packages import each other by name, which a page can't.
export { EditorState, EditorSelection, Compartment, Transaction } from '@codemirror/state';
export { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, drawSelection, dropCursor, rectangularSelection, crosshairCursor } from '@codemirror/view';
export { defaultKeymap, history, historyKeymap, indentWithTab, undo, redo } from '@codemirror/commands';
export { search, searchKeymap, highlightSelectionMatches, openSearchPanel, setSearchQuery, SearchQuery } from '@codemirror/search';
export { foldGutter, foldKeymap, indentOnInput, indentUnit, bracketMatching, syntaxHighlighting, LanguageDescription } from '@codemirror/language';
export { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
export { unifiedMergeView } from '@codemirror/merge';
export { languages } from '@codemirror/language-data';
export { classHighlighter } from '@lezer/highlight';
