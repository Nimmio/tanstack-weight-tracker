import type { z } from "zod";

/** Any callable, including server functions with their extra properties. */
type AnyCallable = (...args: never[]) => Promise<unknown>;

/** Arguments and result of a server function, without its HTTP properties. */
export type DemoFn<F extends AnyCallable> = F extends (
	...args: infer Args
) => infer Result
	? (...args: Args) => Result
	: never;

type Result<F extends AnyCallable> = Awaited<ReturnType<F>>;

type InputOf<F extends AnyCallable> =
	Parameters<F> extends [infer Options]
		? Options extends { data: infer Data }
			? Data
			: never
		: never;

/**
 * Replaces a server function without input.
 *
 * @param run - Produces the same result as the real server function.
 * @returns A function that is called like the real one.
 */
export function demoFn<F extends AnyCallable>(
	run: () => Result<F> | Promise<Result<F>>,
): DemoFn<F> {
	return (async () => run()) as unknown as DemoFn<F>;
}

/**
 * Replaces a server function with input. The input runs through the schema of
 * the real function, so limits and defaults are the same.
 *
 * @returns A builder that takes the schema and the implementation.
 */
export function demoFnWithInput<F extends AnyCallable>() {
	return <S extends z.ZodType<unknown, InputOf<F>>>(
		schema: S,
		run: (data: z.output<S>) => Result<F> | Promise<Result<F>>,
	): DemoFn<F> =>
		(async (options: { data: unknown }) =>
			run(schema.parse(options.data))) as unknown as DemoFn<F>;
}

/**
 * Stands in for a server function whose controls are hidden in the demo.
 *
 * @returns A function that always rejects.
 */
export function unavailableFn<F extends AnyCallable>(): DemoFn<F> {
	return (async () => {
		throw new Error("Not available in the demo");
	}) as unknown as DemoFn<F>;
}
