import assert from "node:assert/strict";
import { lstat, readFile, readdir } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const json = async (path, base = root) =>
	JSON.parse(await readFile(new URL(path, base), "utf8"));

test("both marketplaces resolve the same plugin with an unreferenced Claude directory icon", async () => {
	const claude = await json(".claude-plugin/marketplace.json");
	assert.ok(claude.metadata.description.trim());
	const agents = await json(".agents/plugins/marketplace.json");
	const entry = (market) => market.plugins.find((p) => p.name === "investboard");
	const plugin = new URL(`${entry(claude).source}/`, root);
	assert.equal(new URL(`${entry(agents).source.path}/`, root).href, plugin.href);

	const iconPath = ".claude-plugin/icon.png";
	const icon = new URL(iconPath, plugin);
	assert.ok((await lstat(icon)).isFile());
	const png = await readFile(icon);
	assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
	assert.equal(png.readUInt32BE(16), png.readUInt32BE(20));
	// Claude discovers the icon by convention. A reference anywhere in the
	// submitted directory, including the portable manifest, disqualifies it.
	const media = /\.(?:png|jpe?g|gif|webp|svgz?|avif|ico|bmp|tiff?|woff2?|otf|ttf|eot)\b/i;
	for (const path of await readdir(plugin, { recursive: true })) {
		if (path === iconPath) continue;
		const file = new URL(path, plugin);
		if ((await lstat(file)).isDirectory()) continue;
		assert.doesNotMatch(path, media);
		const content = await readFile(file, "utf8");
		assert.doesNotMatch(content, media, path);
		assert.doesNotMatch(content, /data:(?:image|font)\//i, path);
	}
	const portable = await json("plugin.json", plugin);
	const directory = await json(".claude-plugin/plugin.json", plugin);
	const gemini = await json("gemini-extension.json");
	assert.equal(directory.version, portable.version);
	assert.equal(gemini.version, portable.version);
});

test("setup commands stay in the repository guide outside the directory package", async () => {
	const market = await json(".claude-plugin/marketplace.json");
	const entry = market.plugins.find((item) => item.name === "investboard");
	const plugin = new URL(`${entry.source}/`, root);
	const instructions = /\b(?:install|download|npm|npx|wget|curl|sudo|SessionStart|CLAUDE\.md)\b|^\x60{3}(?:sh|bash|zsh|shell)\b|^\s*\/?(?:claude |codex )?plugin marketplace add\b/im;
	for (const path of await readdir(plugin, { recursive: true })) {
		const file = new URL(path, plugin);
		if ((await lstat(file)).isDirectory() || path.endsWith(".png")) continue;
		const text = await readFile(file, "utf8");
		assert.doesNotMatch(text, instructions, path);
		assert.doesNotMatch(text, /\$[A-Z_]{2,}\b/, path);
	}
	const guide = await readFile(new URL("README.md", root), "utf8");
	assert.match(guide, /\/plugin install investboard@investboard/);
});
