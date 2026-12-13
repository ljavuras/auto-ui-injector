import { Tree } from "@lezer/common";
import { AnchorSpec, AnchorType } from "../api/spec";
import { EditorState } from "@codemirror/state";
import { MarkdownPreviewRenderer } from "obsidian";
import { MarkdownPreviewSection } from "../types/obsidian-internal";

function isString(s: unknown) {
    return typeof s === "string" || s instanceof String;
}

export function locateOffset(
    isAfter: boolean,
    anchor: AnchorSpec,
    tree: Tree,
    state: EditorState
): number | undefined {
    if (anchor.type === AnchorType.Raw) {
        let offset;
        try {
            offset = anchor.locateSourceOffset(tree, state);
        } catch (e) {
            console.error(e);
            return undefined;
        }
        return Number.isFinite(offset)? offset : undefined;
    }
    if (anchor.type === AnchorType.Section) {
        let offset, matchedLevel: number;
        let occurrence = ((
            Number.isInteger(anchor.occurrence) && anchor.occurrence! > 0
        )? anchor.occurrence : 1) as number;
        const targetHeading = !anchor.target || anchor.target === "heading";
        let offsetFound = false;
        tree.iterate({
            enter(node) {
                if (offsetFound) return false;
                if (!/HyperMD-header-\d$/.test(node.name)) return true;

                const { from, to } = node;
                const level = Number(node.name.at(-1));
                const text = state.doc.sliceString(from + level + 1, to);
                const match = anchor.match;

                if (occurrence === 0 && !targetHeading) {
                    if (anchor.target === "immediate"
                        ? true
                        : level <= matchedLevel
                    ) {
                        offset = from - 1;
                        offsetFound = true;
                    }
                    return true;
                }

                if (isString(match.text) && text !== match.text) return true;
                if (isString(match.startsWith)
                    && !text.startsWith(match.startsWith)) return true;
                if (isString(match.endsWith)
                    && !text.endsWith(match.endsWith)) return true;
                if (isString(match.includes)
                    && !text.includes(match.includes)) return true;
                if (match.regex instanceof RegExp
                    && !match.regex.test(text)) return true;
                if (Number.isInteger(match.level)
                    && match.level! > 0 && match.level! < 7
                    && match.level !== level) return true;

                occurrence--;
                if (occurrence === 0) {
                    if (targetHeading) {
                        offset = isAfter? to : from - 1;
                        offsetFound = true;
                    } else {
                        matchedLevel = level;
                    }
                }
                return true;
            }
        });
        if (occurrence !== 0) return undefined;  // Match not found

        // Section extends to end of file
        if (occurrence === 0 && !targetHeading && !offsetFound) {
            return state.doc.length;
        }
        return offset;
    }
    return undefined;
}

export function locateSection(
    anchor: AnchorSpec,
    renderer: MarkdownPreviewRenderer
): number | undefined {
    if (anchor.type === AnchorType.Raw)
        try {
            return anchor.locatePreviewRendererSection(renderer);
        } catch (e) {
            console.error(e);
            return undefined;
        }
    if (anchor.type === AnchorType.Section) {
        let occurrence = ((
            Number.isInteger(anchor.occurrence) && anchor.occurrence! > 0
        )? anchor.occurrence : 1) as number;
        const match = anchor.match;
        const level = (Number.isInteger(match.level)
            && match.level! > 0 && match.level! < 7) ? match.level : undefined;

        const matchedIndex = (renderer.sections)
            .map((s, index) => ({
                start: s.start.offset,
                end: s.end.offset,
                level: s.level,
                index,
            }))
            .filter(s => s.level > 0 && s.level < 7)  // Non headers are at level 7
            .map((s) => {
                return ({
                    ...s,
                    text: renderer.text.slice(s.start + 1 + s.level, s.end),
                });
            })
            .filter(s => {
                const { text, startsWith, endsWith, includes, regex } = match;
                if (isString(text) && s.text !== text) return false;
                if (isString(startsWith) && !s.text.startsWith(startsWith)) return false;
                if (isString(endsWith) && !s.text.endsWith(endsWith)) return false;
                if (isString(includes) && !s.text.includes(includes)) return false;
                if (regex instanceof RegExp && !regex.test(s.text)) return false;
                if (level && s.level !== level) return false;
                return true;
            })
            ?.[occurrence - 1]?.index;

        if (matchedIndex === undefined) return undefined;
        if (!anchor.target || anchor.target === "heading") return matchedIndex;
        return renderer.sections.findIndex((section, index, sections) => {
            if (index >= sections.length - 1) return true;
            if (index < matchedIndex) return false;
            section = sections[index + 1] as MarkdownPreviewSection;
            if (section.level === 0) return false
            return anchor.target === "immediate"
                ? section.level < 7
                : section.level <= (sections[matchedIndex] as MarkdownPreviewSection).level;
        })
    }
    return undefined;
}