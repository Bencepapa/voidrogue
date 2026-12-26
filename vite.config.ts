import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";

const root = import.meta.dirname, engine = path.join(root, "engine"), media = path.join(engine, "public");
// the 3D view uses the engine's sci-fi half only
process.env.VITE_WORLD ??= "scifi";

/** The signs on walls and floors: the engine's list of them, and this game's own (public/decals, made by tools/decals.py). */
const decalList = () => JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(media, "decals/index.json"), "utf8")), ...Object.fromEntries(fs.readdirSync(path.join(root, "public/decals")).map(name => [name, { normal: false }])) });

/** The engine's pictures: served from the submodule while developing; a build gets only those in engine-files.txt. */
function engineFiles(): Plugin {
	const types: Record<string, string> = { ".png": "image/png", ".webp": "image/webp", ".json": "application/json", ".jpg": "image/jpeg" };
	return {
		name: "engine-files",
		configureServer(server) {
			server.middlewares.use((req, res, next) => {
				const file = path.join(media, decodeURIComponent((req.url ?? "/").split("?")[0]));
				const type = types[path.extname(file)];
				if (file === path.join(media, "decals/index.json")) { res.setHeader("Content-Type", "application/json"); res.end(decalList()); return; }
				if (!type || !file.startsWith(media + path.sep) || !fs.existsSync(file)) return next();
				res.setHeader("Content-Type", type);
				fs.createReadStream(file).pipe(res);
			});
		},
		generateBundle() {
			for (const name of fs.readFileSync(path.join(root, "engine-files.txt"), "utf8").split("\n").map(s => s.trim()).filter(s => s && !s.startsWith("#")))
				// (a line may be a folder: all that is in it)
				for (const file of fs.statSync(path.join(media, name)).isDirectory() ? fs.readdirSync(path.join(media, name)).map(f => `${name}/${f}`) : [name])
					this.emitFile({ type: "asset", fileName: file, source: file === "decals/index.json" ? decalList() : fs.readFileSync(path.join(media, file)) });
		},
	};
}

/**
 * The shared texture library of voidcrew holds a picture of a stone wall as "wall4", published over the metal panel of that
 * name. Until it is put right there, this game takes the panel that came with the engine.
 */
function ownWall4(): Plugin {
	return {
		name: "own-wall4", enforce: "pre",
		transform(code, id) {
			if (!id.split("?")[0].endsWith("/game/sharedBuiltins.json")) return;
			const all = JSON.parse(code) as { textures?: Record<string, unknown> }, drop = (o: unknown): void => { if (!o || typeof o !== "object") return; for (const [k, v] of Object.entries(o)) if (k === "wall4") delete (o as Record<string, unknown>)[k]; else drop(v); };
			drop(all);
			return { code: JSON.stringify(all), map: null };
		},
	};
}

// relative paths: the same build works on GitHub Pages, from a sub-folder or in an app shell
export default defineConfig({
	base: "./",
	plugins: [ownWall4(), engineFiles()],
	define: { __VERSION__: JSON.stringify(`${JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version}${process.env.GITHUB_SHA ? ` ${process.env.GITHUB_SHA.slice(0, 7)}` : ""}`) },
	esbuild: { jsx: "automatic" },
	resolve: { alias: { "@engine": path.join(engine, "src") }, dedupe: ["react", "react-dom", "three"] },
	worker: { format: "es" },
	// known ahead: found only when the 3D view opens, they would make the dev server reload the page
	optimizeDeps: { include: ["react", "react/jsx-dev-runtime", "react-dom/client", "three", "three-mesh-bvh", "howler", "three/examples/jsm/geometries/DecalGeometry.js", ...["EffectComposer", "OutputPass", "Pass", "RenderPass", "ShaderPass"].map(n => `three/addons/postprocessing/${n}.js`)] },
	server: { watch: { ignored: ["**/engine/concept/**", "**/engine/public/**"] } },
});
