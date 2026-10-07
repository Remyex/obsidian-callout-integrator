# Callout Integrator for Obsidian

Callout Integrator is an Obsidian plugin for managing Markdown blockquotes and callouts. It allows you to quickly add or remove quote markers (`>`) and indent entire text blocks—including the markers themselves—while leaving your hidden metadata untouched.

## 1. Core Features

- **Smart Wrapping (Integration):** Easily wrap single lines or multi-line selections in blockquotes (`> `). The plugin intelligently manages blank lines within your selection to maintain a unified visual hierarchy, preventing callouts from splitting in half.
- **Absolute Indentation:** Overcomes Obsidian's native `Tab` limitation. Instead of just indenting the text *after* the quote marker, this plugin shifts the entire block—including the `>` characters and their surrounding whitespace—left or right. This is essential for properly aligning nested callouts and complex mathematical blocks.
- **Metadata Protection:** Automatically detects and preserves internal system tags to prevent structural corruption of your notes. It strictly ignores and protects your custom `Md5` information boundaries (`<!--START Md5:` and `<!--END Md5:`) used by plugins like [Source Mode Decorator](https://github.com/Remyanscar/obsidian-src-mode-decorator), flexible source links wrapped in comments (e.g., `%% [Source](URI) %%`), and Anki synchronization markers designed for workflows like [Obsidian to Anki](https://github.com/Remyanscar/obsidian-to-anki). The Anki prefixes can be fully customized in the plugin settings to perfectly match your setup.
- **Precision Cursor Tracking:** Accurately recalculates character shifts on the fly. Whether you are adding or removing quotes, your exact cursor position, selection boundaries, and highlighting direction are flawlessly restored.

## 2. Available Commands

For the best experience, it is highly recommended to assign these commands to hotkeys in Obsidian:

- **Integrate (add callout/quote):** Adds exactly one layer of blockquote nesting (`> `) to the current line or selection.
- **Un-integrate (remove callout/quote):** Strips exactly one layer of blockquote nesting from the current line or selection.
- **Indent block (absolute):** Shifts the entire selected block one tab level to the right, inserting the indentation at the absolute beginning of the line (index 0).
- **Unindent block (absolute):** Shifts the entire selected block to the left by removing a leading tab (or up to 4 leading spaces) from the absolute beginning of the line.

## 3. Configuration & Installation

Navigate to **Settings > Callout Integrator** to configure your metadata boundaries. To maintain full ecosystem consistency, ensure these match the settings in your other formatting plugins:
- **Anki ID prefix:** Define the prefix used to identify Anki ID lines. (Default: `<!--ID:`).
- **Anki tags prefix:** Define the prefix used to identify Anki tags. (Default: `<!--Tags:`).
- **Anki delete marker:** Define the text used to identify Anki deletion lines. (Default: `DELETE`).

### Manual Installation

Copy over `main.js` and `manifest.json` to your vault `VaultFolder/.obsidian/plugins/obsidian-callout-integrator/`.
