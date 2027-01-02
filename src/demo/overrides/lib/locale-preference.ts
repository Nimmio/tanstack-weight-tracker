import { switchDemoLocale } from "#/demo/demo-session";
import type * as real from "#/lib/locale-preference";

/** Switches the language without a page reload, so uploaded photos stay. */
export const chooseLocale: typeof real.chooseLocale = switchDemoLocale;
