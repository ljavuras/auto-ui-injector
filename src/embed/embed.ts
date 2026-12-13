import { Component, editorInfoField, FileView, MarkdownPreviewRenderer, MarkdownView, View } from "obsidian";
import { AnchorType, BodyPosition, compareZone, UISpec, Zone } from "../api/spec";
import { shouldInject } from "./condition";
import { renderContent } from "./render";
import { CLASS_BODY, CLASS_HEADER_FOOTER, CLASS_TOP_BOTTOM_BAR, setElAttr } from "../element";
import type { Tree } from "@lezer/common";
import { EditorState } from "@codemirror/state";
import { locateOffset, locateSection } from "./locate";
import { EditorView } from "@codemirror/view";

export class Embed extends Component {
    private instances = new Set<WeakRef<HTMLElement>>();
    private recycler = new WeakMap<object, [HTMLElement, string | undefined]>();

    get zone() { return this.spec.position.zone; }
    get order() { return this.spec.position.order; }
    get target() {
        return (this.spec.position.zone !== Zone.Body
            || this.spec.position.anchor.type !== AnchorType.Section)
            ? undefined
            : this.spec.position.anchor.target ?? "heading"
    }

    constructor(
        private spec: UISpec,
    ) {
        super();
    }

    shouldInject(view: View): boolean {
        return shouldInject(this.spec.condition, view);
    }

    locateOffset(tree: Tree, state: EditorState): number | undefined {
        const { zone, order, anchor } = (this.spec.position as BodyPosition);
        if (zone !== Zone.Body) return undefined;
        return locateOffset(order >= 0, anchor, tree, state);
    }

    locateSection(renderer: MarkdownPreviewRenderer): number | undefined {
        const { zone, anchor } = (this.spec.position as BodyPosition);
        if (zone !== Zone.Body) return undefined;
        return locateSection(anchor, renderer);
    }

    render(v: View | EditorView): HTMLElement {
        const view = v instanceof View
            ? v
            : v.state?.field(editorInfoField) as MarkdownView;
        if (!(view instanceof View)) return createDiv();
        const currentPath = view instanceof FileView ? view.file?.path : undefined;
        let cls;
        let [el, path] = this.recycler.get(v) || [];
        if (el && path === currentPath) return el;
        el?.remove();
        switch (this.zone) {
            case Zone.RunningHead:
            case Zone.Eyebrow:
            case Zone.RunningFoot:
                cls = CLASS_TOP_BOTTOM_BAR;
                break;
            case Zone.Kicker:
            case Zone.Byline:
            case Zone.Preface:
            case Zone.Postscript:
            case Zone.EndMatter:
                cls = CLASS_HEADER_FOOTER;
                break;
            case Zone.Body:
            case Zone.Afterword:
                cls = CLASS_BODY;
                break;
        }
        el = createDiv(cls);
        setElAttr(el, this);
        renderContent(el, view, this.spec.content);
        this.instances.add(new WeakRef(el));
        this.recycler.set(v, [el, currentPath]);
        return el;
    }

    removeFromView(view: View) {
        this.recycler.get(view)?.[0].remove();
    }

    removeAll() {
        this.instances.forEach((ref: WeakRef<HTMLElement>) => {
            ref.deref()?.remove();
        });
    }

    destory() {
        this.removeAll();
        this.instances.clear();
        this.unload();
    }

    compare(b: Embed) {
        return this.zone === b.zone
            ? this.order - b.order
            : compareZone(this.zone, b.zone);
    }
}