// billion-context's pi plugin compresses what pi sends over HTTP, but the bridge's model
// traffic leaves from the Claude Code child. When the plugin runs a local proxy and has
// claimed this pi session, route the child through that proxy with the session's headers,
// so its compression state is keyed on pi's conversation id (billion-context#3429).
const LOOPBACK_ORIGIN = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?\/?$/i;
export function biliChildEnv(headers: Record<string, string> | undefined, env: NodeJS.ProcessEnv): Record<string, string> {
    const proxy = env.BILLION_CONTEXT_PROXY;
    if (!headers || !proxy || !LOOPBACK_ORIGIN.test(proxy)) return {};
    if (!headers["x-bili-plugin"] || !headers["x-bili-plugin-conversation"]) return {};
    const bili = Object.entries(headers).filter(([name]) => name.toLowerCase().startsWith("x-bili-"));
    const upstream = env.ANTHROPIC_BASE_URL || "https://api.anthropic.com";
    const custom = [env.ANTHROPIC_CUSTOM_HEADERS, ...bili.map(([name, value]) => `${name}: ${value}`)];
    return {
        ANTHROPIC_BASE_URL: `${proxy.replace(/\/$/, "")}/bili/${upstream}`,
        ANTHROPIC_CUSTOM_HEADERS: custom.filter(Boolean).join("\n"),
        _CLAUDE_CODE_ASSUME_FIRST_PARTY_BASE_URL: "1",
    };
}
