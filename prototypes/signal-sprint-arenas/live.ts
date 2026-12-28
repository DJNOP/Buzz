// Lokal prøve med spillets egen server og den uændrede controller fra apps/controller.
//   node --import tsx prototypes/signal-sprint-arenas/live.ts [--port=4180] [--lan=192.168.x.x]
// Uden --lan kan kun denne computer være med. Med --lan lyttes der på netop den adresse og ingen andre.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildControllerJoinUrl, isRoomCode } from "@party-game/shared";
import { QRCodeSVG } from "qrcode.react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "vite";
import { createRealtimeServer } from "../../apps/server/src/create-server.js";
import { discoverLocalNetworkAddresses } from "../../apps/server/src/network-address.js";

const option = (name: string) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const stop = (message: string): never => { console.error(message); process.exit(1); };
const port = Number(option("port") ?? 4180), lan = option("lan");
if (!Number.isInteger(port) || port < 1024 || port > 65535) stop("--port skal være et tal mellem 1024 og 65535.");
const mine = discoverLocalNetworkAddresses().filter((entry) => entry.isPrivate).map((entry) => entry.address);
if (lan !== undefined && !mine.includes(lan)) stop(`--lan skal være en af computerens private adresser: ${mine.join(", ") || "ingen fundet"}.`);
const address = lan ?? "127.0.0.1", origin = `http://${address}:${port}`;

// Controlleren bygges i hukommelsen fra sin egen kilde; kun adressen på serveren gives med.
process.env.VITE_SERVER_URL = origin;
const built = await build({ root: fileURLToPath(new URL("../../apps/controller", import.meta.url)), logLevel: "error", build: { write: false } });
const files = new Map<string, { type: string; body: () => Promise<string | Uint8Array> | string | Uint8Array }>();
const TYPE: Record<string, string> = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml" };
const typeOf = (name: string) => `${TYPE[name.split(".").at(-1)!] ?? "application/octet-stream"}; charset=utf-8`;
for (const part of "output" in built ? built.output : []) files.set(part.fileName === "index.html" ? "/" : `/${part.fileName}`, { type: typeOf(part.fileName), body: () => (part.type === "chunk" ? part.code : part.source) });

// Fast liste til fjernsynssiden: intet andet på disken kan hentes.
const TV = "/signal-sprint-arenas/", file = (path: string, source: string | URL) => files.set(path, { type: typeOf(path.endsWith("/") ? "index.html" : path), body: () => readFile(source) });
file(TV, new URL("./index.html", import.meta.url));
for (const name of ["tape.js", "arena.js", "scene.js"]) file(TV + name, new URL(`./${name}`, import.meta.url));
for (const name of ["motion.js", "render.js", "scene.js"]) file(`/robot-motion/${name}`, new URL(`../robot-motion/${name}`, import.meta.url));
file(`${TV}socket.io-client.js`, join(dirname(createRequire(import.meta.url).resolve("socket.io-client/package.json")), "dist/socket.io.min.js"));

export const httpServer = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  if (url.pathname === `${TV}join`) {
    const code = url.searchParams.get("room") ?? "";
    if (!isRoomCode(code)) { response.writeHead(400).end(); return; }
    const value = buildControllerJoinUrl(address, code, port), qr = renderToStaticMarkup(createElement(QRCodeSVG, { value, size: 320, level: "M", marginSize: 4, bgColor: "#ffffff", fgColor: "#111426" }));
    response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify({ url: value, qr, local: !lan }));
    return;
  }
  const found = files.get(url.pathname);
  if (!found) { response.writeHead(404).end(); return; }
  response.writeHead(200, { "content-type": found.type, "cache-control": "no-store" }).end(await found.body());
});
createRealtimeServer(httpServer, { getNetworkAddresses: () => (lan ? [{ address: lan, isPrivate: true }] : []) });
httpServer.on("error", (error) => stop(`Kunne ikke starte: ${error.message}`));
httpServer.listen(port, address, () => console.log(`Fjernsyn: ${origin}${TV}\nTelefoner: ${lan ? "scan koden på skærmen (samme netværk)" : "kun denne computer. Brug --lan=<adresse> til rigtige telefoner"}\nCtrl+C stopper.`));
