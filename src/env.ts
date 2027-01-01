import { assertProductionEnv } from "./env.checks";
import { createAppEnv } from "./env.schema";

export {
	assertProductionEnv,
	distinctCharacters,
	isPrivateHostname,
	warnInsecureHttp,
} from "./env.checks";
export {
	type ClientEnv,
	createAppEnv,
	type ServerEnv,
} from "./env.schema";

export const env = createAppEnv();

if (typeof window === "undefined") {
	assertProductionEnv(env, process.env.NODE_ENV);
}
