import assert from "node:assert/strict";
import { lstat, readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const json = async (path, base = root) =>
	JSON.parse(await readFile(new URL(path, base), "utf8"));

test("both marketplaces resolve the same plugin and directory icon", async () => {
	const claude = await json(".claude-plugin/marketplace.json");
	assert.ok(claude.metadata.description.trim());
	const agents = await json(".agents/plugins/marketplace.json");
	const entry = (market) => market.plugins.find((p) => p.name === "investboard");
	const plugin = new URL(`${entry(claude).source}/`, root);
	assert.equal(new URL(`${entry(agents).source.path}/`, root).href, plugin.href);

	const icon = new URL(".claude-plugin/icon.png", plugin);
	assert.ok((await lstat(icon)).isFile());
	const png = await readFile(icon);
	assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
	assert.equal(png.readUInt32BE(16), png.readUInt32BE(20));
	await assert.rejects(lstat(new URL("assets/icon.png", plugin)), {
		code: "ENOENT",
	});

	const portable = await json("plugin.json", plugin);
	const { logo, composerIcon } = portable.extensions["com.openai"].interface;
	for (const path of [logo, composerIcon]) {
		assert.ok(path.startsWith("./"));
		assert.equal(new URL(path, plugin).href, icon.href);
	}
	const directory = await json(".claude-plugin/plugin.json", plugin);
	const gemini = await json("gemini-extension.json");
	assert.equal(directory.version, portable.version);
	assert.equal(gemini.version, portable.version);
});
