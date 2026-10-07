import {Editor, EditorPosition, Notice, Plugin} from "obsidian";
import {CalloutIntegratorSettings, DEFAULT_SETTINGS, CalloutIntegratorSettingTab} from "./settings";

/**
 * Main entry point for the Callout Integrator plugin.
 * Provides commands to easily wrap and unwrap text selections in Markdown blockquotes/callouts,
 * as well as absolutely indent whole callout blocks.
 */
// noinspection JSUnusedGlobalSymbols
export default class CalloutIntegrator extends Plugin {
    settings!: CalloutIntegratorSettings;

    async onload(): Promise<void> {
        await this.loadSettings();
        this.addSettingTab(new CalloutIntegratorSettingTab(this.app, this));

        this.addCommand({
            id: "callout-integrate",
            name: "Integrate (add callout/quote)",
            icon: "chevrons-right",
            editorCallback: (editor: Editor): void => {
                if (!editor.somethingSelected()) {
                    this.integrateLine(editor);
                } else {
                    this.integrateSelection(editor);
                }
            }
        });

        this.addCommand({
            id: "callout-unintegrate",
            name: "Un-integrate (remove callout/quote)",
            icon: "chevrons-left",
            editorCallback: (editor: Editor): void => {
                if (!editor.somethingSelected()) {
                    this.unintegrateLine(editor);
                } else {
                    this.unintegrateSelection(editor);
                }
            }
        });

        this.addCommand({
            id: "callout-indent",
            name: "Indent block (absolute)",
            icon: "indent-increase",
            editorCallback: (editor: Editor): void => {
                this.handleAbsoluteIndent(editor, true);
            }
        });

        this.addCommand({
            id: "callout-unindent",
            name: "Unindent block (absolute)",
            icon: "indent-decrease",
            editorCallback: (editor: Editor): void => {
                this.handleAbsoluteIndent(editor, false);
            }
        });
    }

    async loadSettings(): Promise<void> {
        const loadedData = (await this.loadData()) as CalloutIntegratorSettings | null;
        this.settings = Object.assign({}, DEFAULT_SETTINGS, loadedData || {});
    }

    // noinspection JSUnusedGlobalSymbols
    async saveSettings(): Promise<void> {
        await this.saveData(this.settings);
    }

    /**
     * Returns ordered cursor positions [start, end] and indicates whether the selection
     * was made in a reverse direction (bottom-to-top or right-to-left).
     */
    private getOrderedSelection(editor: Editor): { start: EditorPosition; end: EditorPosition; reversed: boolean } {
        const head = editor.getCursor("head");
        const anchor = editor.getCursor("anchor");
        if (head.line < anchor.line || (head.line === anchor.line && head.ch < anchor.ch)) {
            return {start: head, end: anchor, reversed: false};
        }
        return {start: anchor, end: head, reversed: true};
    }

    /**
     * Restores the selection while maintaining the original cursor movement direction.
     */
    private restoreSelection(editor: Editor, start: EditorPosition, end: EditorPosition, reversed: boolean): void {
        if (reversed) {
            editor.setSelection(start, end);
        } else {
            editor.setSelection(end, start);
        }
    }

    /**
     * Calculates new selection boundaries for standard integration, taking into account
     * character shifts caused by adding/removing quote characters.
     */
    private updateSelectionWithShifts(
        editor: Editor,
        start: EditorPosition,
        end: EditorPosition,
        reversed: boolean,
        firstLineShift: number,
        lastLineShift: number
    ): void {
        const isSingleLineSelection = (start.line === end.line);
        const newStart = {
            line: start.line,
            ch: Math.max(0, start.ch + firstLineShift)
        };
        const newEnd = {
            line: end.line,
            ch: Math.max(0, end.ch + (isSingleLineSelection ? firstLineShift : lastLineShift))
        };
        this.restoreSelection(editor, newStart, newEnd, reversed);
    }

    /**
     * Centralized logic to verify if a given line is protected from integration.
     * Scans upward dynamically to handle mid-block protections as well.
     */
    private isLineProtected(editor: Editor, lineNo: number): boolean {
        const lineText = editor.getLine(lineNo) ?? "";
        const trimmed = lineText.trim();

        if (trimmed.startsWith("<!--START Md5:")) return true;
        if (trimmed.startsWith("<!--END Md5:")) return true;
        if (trimmed.includes("-->")) {
            if (trimmed === "-->") return true;
        }

        if (/^%%\s*\[.*?]\(.*?\)\s*%%$/i.test(trimmed)) {
            return true;
        }

        const tagsPrefix = (this.settings.ankiTagsPrefix || "<!--Tags:").trim().toLowerCase();
        const idPrefix = (this.settings.ankiIdPrefix || "<!--ID:").trim().toLowerCase();
        const deleteMarker = (this.settings.deleteMarker || "DELETE").trim().toLowerCase();
        const lowerTrimmed = trimmed.toLowerCase();

        if (lowerTrimmed.startsWith(tagsPrefix) ||
            lowerTrimmed.startsWith(idPrefix) ||
            lowerTrimmed.startsWith(deleteMarker)) {
            return true;
        }

        for (let i = lineNo; i >= Math.max(0, lineNo - 150); i--) {
            const scanLine = (editor.getLine(i) ?? "").trim();
            if (scanLine.startsWith("<!--START Md5:")) {
                let hasEnded = false;
                for (let j = i; j < lineNo; j++) {
                    if ((editor.getLine(j) ?? "").includes("-->")) {
                        hasEnded = true;
                        break;
                    }
                }
                if (!hasEnded) return true;
                break;
            }
            if (scanLine.startsWith("<!--END Md5:")) {
                break;
            }
        }

        return false;
    }

    /**
     * Wraps a single line in a blockquote ("> ") while preserving the cursor's relative position.
     */
    private integrateLine(editor: Editor): void {
        const pos = editor.getCursor();

        if (this.isLineProtected(editor, pos.line)) {
            new Notice("This line is protected and cannot be integrated.");
            return;
        }

        const lineText = editor.getLine(pos.line);
        editor.setLine(pos.line, "> " + lineText);
        if (pos.ch !== 0 || !lineText.startsWith(">")) {
            editor.setCursor({line: pos.line, ch: pos.ch + 2});
        }
    }

    /**
     * Wraps a multi-line selection in blockquotes, intelligently handling internal metadata blocks
     * and blank lines to maintain a clean visual hierarchy.
     */
    private integrateSelection(editor: Editor): void {
        const {start, end, reversed} = this.getOrderedSelection(editor);
        const selectedText = editor.getSelection();
        const lines = selectedText.split("\n");
        const protectedLines: boolean[] = Array.from({length: lines.length}, () => false);

        let inMetaBlock = false;
        const tagsPrefix = (this.settings.ankiTagsPrefix || "<!--Tags:").trim().toLowerCase();
        const idPrefix = (this.settings.ankiIdPrefix || "<!--ID:").trim().toLowerCase();
        const deleteMarker = (this.settings.deleteMarker || "DELETE").trim().toLowerCase();

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i] ?? "";
            const trimmed = line.trim();

            if (trimmed.startsWith("<!--START Md5:")) {
                inMetaBlock = true;
                protectedLines[i] = true;
                if (trimmed.includes("-->")) {
                    inMetaBlock = false;
                }
                continue;
            }

            if (inMetaBlock) {
                protectedLines[i] = true;
                if (trimmed.includes("-->")) {
                    inMetaBlock = false;
                }
                continue;
            }

            if (trimmed.startsWith("<!--END Md5:")) {
                protectedLines[i] = true;
                continue;
            }

            if (/^%%\s*\[.*?]\(.*?\)\s*%%$/i.test(trimmed)) {
                protectedLines[i] = true;
                continue;
            }

            const lowerTrimmed = trimmed.toLowerCase();
            if (lowerTrimmed.startsWith(tagsPrefix) ||
                lowerTrimmed.startsWith(idPrefix) ||
                lowerTrimmed.startsWith(deleteMarker)) {
                protectedLines[i] = true;
                continue;
            }
        }

        const eligibleIndices: number[] = [];
        for (let i = 0; i < lines.length; i++) {
            if (!protectedLines[i]) eligibleIndices.push(i);
        }

        const firstEligible = eligibleIndices.length > 0 ? (eligibleIndices[0] ?? -1) : -1;
        const lastEligible = eligibleIndices.length > 0 ? (eligibleIndices[eligibleIndices.length - 1] ?? -1) : -1;

        let firstLineCharShift = 0;
        let lastLineCharShift = 0;

        for (let i = 0; i < lines.length; i++) {
            if (protectedLines[i]) continue;

            const line = lines[i] ?? "";
            const isFirstSelectedLine = (i === 0);
            const isSelectionNotAtStart = (start.ch > 0);
            const skipAddingQuote = (isFirstSelectedLine && isSelectionNotAtStart);
            const hasContent = line.trim() !== "";
            let addedShift = 0;

            if (hasContent) {
                if (!skipAddingQuote) {
                    lines[i] = "> " + line;
                    addedShift = 2;
                }
            } else {
                if (i > firstEligible && i < lastEligible) {
                    let prev = i - 1;
                    while (prev >= 0 && protectedLines[prev]) prev--;
                    let next = i + 1;
                    while (next < lines.length && protectedLines[next]) next++;

                    if (prev >= 0 && next < lines.length) {
                        const prevLine = lines[prev] ?? "";
                        const nextLine = lines[next] ?? "";
                        const prevHasContent = prevLine.trim() !== "";
                        const nextHasContent = nextLine.trim() !== "";

                        if (prevHasContent && nextHasContent) {
                            lines[i] = "> " + line;
                            addedShift = 2;
                        }
                    }
                }
            }

            if (addedShift !== 0) {
                if (i === 0) firstLineCharShift = addedShift;
                if (i === lines.length - 1) lastLineCharShift = addedShift;
            }
        }

        editor.replaceSelection(lines.join("\n"));
        this.updateSelectionWithShifts(editor, start, end, reversed, firstLineCharShift, lastLineCharShift);
    }

    /**
     * Helper function to strip exactly one layer of blockquote from a string.
     */
    private unintegrateHelper(editor: Editor, pos: EditorPosition): { newStr: string; move: number } {
        const str = editor.getLine(pos.line) ?? "";
        if (str.startsWith("> ")) {
            return {newStr: str.substring(2), move: -2};
        } else if (str.startsWith(">")) {
            return {newStr: str.substring(1), move: -1};
        }
        return {newStr: str, move: 0};
    }

    /**
     * Removes exactly one blockquote nesting layer from the current line.
     */
    private unintegrateLine(editor: Editor): void {
        const pos = editor.getCursor();
        const {newStr, move} = this.unintegrateHelper(editor, pos);
        editor.setLine(pos.line, newStr);
        editor.setCursor({line: pos.line, ch: Math.max(0, pos.ch + move)});
    }

    /**
     * Removes exactly one blockquote nesting layer from the current selection.
     */
    private unintegrateSelection(editor: Editor): void {
        const {start, end, reversed} = this.getOrderedSelection(editor);
        const selectedText = editor.getSelection();
        const lines = selectedText.split("\n");

        let firstLineCharShift = 0;
        let lastLineCharShift = 0;

        for (let i = 0; i < lines.length; i++) {
            const isFirstSelectedLine = (i === 0);
            const isSelectionNotAtStart = (start.ch > 0);
            if (isFirstSelectedLine && isSelectionNotAtStart) {
                continue;
            }
            const line = lines[i] ?? "";
            if (line.startsWith("> ")) {
                lines[i] = line.substring(2);
                if (i === 0) firstLineCharShift = -2;
                if (i === lines.length - 1) lastLineCharShift = -2;
            } else if (line.startsWith(">")) {
                lines[i] = line.substring(1);
                if (i === 0) firstLineCharShift = -1;
                if (i === lines.length - 1) lastLineCharShift = -1;
            }
        }

        editor.replaceSelection(lines.join("\n"));
        this.updateSelectionWithShifts(editor, start, end, reversed, firstLineCharShift, lastLineCharShift);
    }

    /**
     * Indents or unindents full lines absolutely (at index 0), shifting the entire
     * callout/blockquote structure including the ">" characters and whitespace.
     */
    private handleAbsoluteIndent(editor: Editor, indent: boolean): void {
        const {start, end, reversed} = this.getOrderedSelection(editor);
        const startLine = start.line;
        let endLine = end.line;

        if (endLine > startLine && end.ch === 0) {
            endLine--;
        }

        const lines: string[] = [];
        for (let i = startLine; i <= endLine; i++) {
            lines.push(editor.getLine(i));
        }

        let startShift = 0;
        let endShift = 0;

        for (let i = 0; i < lines.length; i++) {
            let shift = 0;
            const line = lines[i] ?? "";
            if (indent) {
                lines[i] = "\t" + line;
                shift = 1;
            } else {
                if (line.startsWith("\t")) {
                    lines[i] = line.substring(1);
                    shift = -1;
                } else {
                    const match = line.match(/^ {1,4}/);
                    if (match && match[0]) {
                        lines[i] = line.substring(match[0].length);
                        shift = -match[0].length;
                    }
                }
            }

            const currentLineIdx = startLine + i;
            if (currentLineIdx === start.line) startShift = shift;
            if (currentLineIdx === end.line) endShift = shift;
        }

        const lastLineLength = editor.getLine(endLine).length;
        editor.replaceRange(
            lines.join("\n"),
            {line: startLine, ch: 0},
            {line: endLine, ch: lastLineLength}
        );

        const newStart = {
            line: start.line,
            ch: Math.max(0, start.ch + startShift)
        };
        const newEnd = {
            line: end.line,
            ch: Math.max(0, end.ch + endShift)
        };
        this.restoreSelection(editor, newStart, newEnd, reversed);
    }
}
