import { View } from "obsidian";
import { Condition } from "../api/spec";

export function shouldInject(condition: Condition, view: View) {
    try {
        return condition(view);
    } catch (e) {
        console.error(e);
    }
    return false;
}